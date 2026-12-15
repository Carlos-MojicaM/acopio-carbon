-- v2.11 · Acceso para dueños de mina e ingenieros (rol "minero"). Repetible. Va después de v2.10.
-- Decisiones de Carlos (15-12-2026):
--   * minas, proveedores y usuarios de mina los crea y cambia SOLO el administrador de la empresa (y el superadministrador);
--     los vehículos, además, Báscula (registra vehículo, peso y origen en el evento de entrada);
--     el administrador del acopio, gerente y contabilidad solo los consultan;
--   * el usuario queda amarrado a un PROVEEDOR del acopio; si además se le asigna una MINA, solo ve esa mina;
--   * ve sus viajes, los rechazos y castigos con el motivo y el %, y el valor liquidado por viaje y por liquidación;
--   * no ve el resto del análisis, las especificaciones internas, otros proveedores ni ninguna otra pantalla.
-- Cómo: el rol "minero" no aparece en ninguna regla de las tablas (no puede leer ni cambiar nada directo);
-- todo lo que ve sale de 3 funciones que filtran por su proveedor y su mina y devuelven solo esas columnas.

-- 0. Administrador de la empresa dueña del acopio (o superadministrador)
create or replace function public.es_admin_empresa_de(ac uuid) returns boolean language sql stable security definer set search_path = public as $$
  select public.es_super() or exists (
    select 1 from perfiles p join acopios a on a.id = ac join empresas e on e.id = a.empresa_id
    where p.id = auth.uid() and p.activo and p.rol = 'admin_empresa' and p.empresa_id = a.empresa_id and a.activo and e.activo)
$$;
revoke all on function public.es_admin_empresa_de(uuid) from public, anon;
grant execute on function public.es_admin_empresa_de(uuid) to authenticated;

-- Proveedores, minas y vehículos: todos los del acopio los ven (como antes); los crea o cambia el administrador de la empresa
-- (los vehículos también Báscula)
drop policy if exists proveedores_editar on public.proveedores;
drop policy if exists minas_editar on public.minas;
drop policy if exists vehiculos_editar on public.vehiculos;
drop policy if exists vehiculos_bascula on public.vehiculos;
create policy proveedores_editar on public.proveedores for all to authenticated using (public.es_admin_empresa_de(acopio_id)) with check (public.es_admin_empresa_de(acopio_id));
create policy minas_editar on public.minas for all to authenticated using (public.es_admin_empresa_de(acopio_id)) with check (public.es_admin_empresa_de(acopio_id));
create policy vehiculos_editar on public.vehiculos for all to authenticated using (public.es_admin_empresa_de(acopio_id) or public.puede(acopio_id, array['bascula'])) with check (public.es_admin_empresa_de(acopio_id) or public.puede(acopio_id, array['bascula']));

-- 1. Usuario minero: rol nuevo, proveedor obligatorio y mina opcional
alter table public.perfiles add column if not exists proveedor_id uuid references public.proveedores(id) on delete cascade;
alter table public.perfiles add column if not exists mina_id uuid references public.minas(id) on delete set null;
alter table public.perfiles drop constraint if exists perfiles_rol_check;
alter table public.perfiles drop constraint if exists perfiles_ambito;
alter table public.perfiles add constraint perfiles_rol_check check (rol in
  ('superadmin','admin_empresa','gerente_empresa','admin','gerente','bascula','laboratorio','patio','contabilidad','minero'));
alter table public.perfiles add constraint perfiles_ambito check (
  (rol = 'superadmin' and acopio_id is null and empresa_id is null) or
  (rol in ('admin_empresa','gerente_empresa') and empresa_id is not null and acopio_id is null) or
  (rol not in ('superadmin','admin_empresa','gerente_empresa') and acopio_id is not null and empresa_id is null));
alter table public.perfiles drop constraint if exists perfiles_minero;
alter table public.perfiles add constraint perfiles_minero check (
  (rol = 'minero' and proveedor_id is not null) or (rol <> 'minero' and proveedor_id is null and mina_id is null));

-- El proveedor debe ser del mismo acopio y la mina de ese proveedor
create or replace function public.perfil_minero_coherente() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and (new.rol = 'minero' or (tg_op = 'UPDATE' and old.rol = 'minero'))
     and not public.es_admin_empresa_de(new.acopio_id) then
    raise exception 'Solo el administrador de la empresa crea o cambia usuarios de mina';
  end if;
  if new.rol = 'minero' then
    if not exists (select 1 from proveedores where id = new.proveedor_id and acopio_id = new.acopio_id) then
      raise exception 'El proveedor no pertenece a este acopio';
    end if;
    if new.mina_id is not null and not exists (select 1 from minas where id = new.mina_id and proveedor_id = new.proveedor_id) then
      raise exception 'La mina no pertenece a ese proveedor';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists perfiles_minero on public.perfiles;
create trigger perfiles_minero before insert or update on public.perfiles for each row execute function public.perfil_minero_coherente();

-- 2. Quién soy (para la cabecera de la App)
create or replace function public.minero_info()
returns table (proveedor text, nit text, mina text, acopio text, empresa text)
language sql stable security definer set search_path = public as $$
  select pr.nombre, pr.nit, m.nombre, a.nombre, e.nombre
  from perfiles p join acopios a on a.id = p.acopio_id join empresas e on e.id = a.empresa_id
  join proveedores pr on pr.id = p.proveedor_id left join minas m on m.id = p.mina_id
  where p.id = auth.uid() and p.rol = 'minero' and p.activo and a.activo and e.activo
$$;

-- Número en formato colombiano para los motivos (14,7 en vez de 14.70)
create or replace function public.num_es(x numeric) returns text language sql immutable set search_path = public as $$
  select replace(case when x = trunc(x) then trunc(x)::text else rtrim(x::text, '0') end, '.', ',')
$$;

-- 3. Mis viajes: estado, motivo del rechazo o castigo y valor si ya está liquidado
create or replace function public.minero_viajes(p_desde date)
returns table (id text, fecha date, hora_entrada timestamptz, placa text, mina text, tipo_declarado text, neto_kg integer,
               tipo_real text, semaforo text, castigo_pct numeric, motivo text, precio_ton numeric, valor numeric,
               liquidacion text, pagada boolean)
language sql stable security definer set search_path = public as $$
  with yo as (
    select p.acopio_id, p.proveedor_id, p.mina_id from perfiles p join acopios a on a.id = p.acopio_id join empresas e on e.id = a.empresa_id
    where p.id = auth.uid() and p.rol = 'minero' and p.activo and a.activo and e.activo)
  select v.id, v.fecha, v.hora_entrada, v.placa, m.nombre, v.tipo_declarado, v.peso_neto_kg,
         l.tipo_real, l.semaforo, l.castigo_pct,
         case when l.viaje_id is null then null else nullif(concat_ws('; ',
           case when l.cenizas > (s->>'cenizas_max')::numeric then 'cenizas ' || public.num_es(l.cenizas) || ' % (máx. ' || public.num_es((s->>'cenizas_max')::numeric) || ')' end,
           case when l.azufre > (s->>'azufre_max')::numeric then 'azufre ' || public.num_es(l.azufre) || ' % (máx. ' || public.num_es((s->>'azufre_max')::numeric) || ')' end,
           case when l.semaforo <> 'R' and l.humedad > (s->>'humedad_max')::numeric then 'humedad ' || public.num_es(l.humedad) || ' % (máx. ' || public.num_es((s->>'humedad_max')::numeric) || ')' end,
           case when l.semaforo <> 'R' and coalesce((s->>'fsi_min')::numeric, 0) > 0 and l.fsi < (s->>'fsi_min')::numeric then 'FSI ' || public.num_es(l.fsi) || ' (mín. ' || public.num_es((s->>'fsi_min')::numeric) || ')' end), '') end,
         case when v.liquidacion_id is not null then l.precio_ton end,
         case when v.liquidacion_id is not null then round(v.peso_neto_kg / 1000.0 * l.precio_ton * (1 - least(l.castigo_pct, 100) / 100), 2) end,
         q.numero, q.estado = 'pagada'
  from yo join viajes v on v.acopio_id = yo.acopio_id and v.proveedor_id = yo.proveedor_id and (yo.mina_id is null or v.mina_id = yo.mina_id)
  left join minas m on m.id = v.mina_id
  left join analisis_lab l on l.viaje_id = v.id
  left join lateral (select coalesce(l.specs_usadas, public.specs_del_acopio(v.acopio_id)) -> l.tipo_real as s) sp on true
  left join liquidaciones q on q.id = v.liquidacion_id
  where v.fecha >= p_desde
  order by v.hora_entrada desc
$$;

-- 4. Mis liquidaciones: con mina asignada, solo la parte de sus viajes
create or replace function public.minero_liquidaciones()
returns table (numero text, desde date, hasta date, creado_en timestamptz, estado text, pagado_en timestamptz,
               viajes bigint, toneladas numeric, valor numeric, total_liquidacion numeric)
language sql stable security definer set search_path = public as $$
  with yo as (
    select p.acopio_id, p.proveedor_id, p.mina_id from perfiles p join acopios a on a.id = p.acopio_id join empresas e on e.id = a.empresa_id
    where p.id = auth.uid() and p.rol = 'minero' and p.activo and a.activo and e.activo)
  select q.numero, q.desde, q.hasta, q.creado_en, q.estado, q.pagado_en, count(v.id), round(sum(v.peso_neto_kg) / 1000.0, 3),
         round(sum(v.peso_neto_kg / 1000.0 * l.precio_ton * (1 - least(l.castigo_pct, 100) / 100)), 2),
         case when yo.mina_id is null then q.valor_neto end
  from yo join liquidaciones q on q.acopio_id = yo.acopio_id and q.proveedor_id = yo.proveedor_id
  join viajes v on v.liquidacion_id = q.id and (yo.mina_id is null or v.mina_id = yo.mina_id)
  join analisis_lab l on l.viaje_id = v.id
  group by q.id, yo.mina_id
  order by q.creado_en desc
$$;

revoke all on function public.minero_info() from public, anon;
revoke all on function public.minero_viajes(date) from public, anon;
revoke all on function public.minero_liquidaciones() from public, anon;
grant execute on function public.minero_info() to authenticated;
grant execute on function public.minero_viajes(date) to authenticated;
grant execute on function public.minero_liquidaciones() to authenticated;
