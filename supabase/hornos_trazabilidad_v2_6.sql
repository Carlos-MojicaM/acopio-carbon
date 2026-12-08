-- =====================================================================
-- Acopio de Carbón · v2.6 · Salidas de pila con trazabilidad + módulo de hornos
-- Correr UNA vez en Supabase → SQL Editor (es repetible: no borra datos).
--
-- 1. Salidas de pila: cada salida (a horno o venta a un tercero) se reparte
--    en PROPORCIÓN a lo que hay en la pila en ese momento: si la pila tiene
--    40 % del proveedor A y 60 % del B, la salida lleva 40 % y 60 %.
--    Solo cuenta el carbón que entró antes de la hora de la salida.
-- 2. Módulo de hornos (oculto): se enciende por empresa (solo superadmin).
--    Registra cada cargue (horno, hora, carbón cargado desde las pilas) y su
--    deshorne (hora, coque producido y su calidad). Desde el coque se llega
--    a los viajes, minas y proveedores.
-- =====================================================================

-- ---------- 1. Interruptor del módulo, por empresa ----------
alter table public.empresas add column if not exists modulo_hornos boolean not null default false;

create or replace function public.hornos_activo(ac uuid) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select e.modulo_hornos from acopios a join empresas e on e.id = a.empresa_id where a.id = ac), false)
$$;

-- ---------- 2. Tablas ----------
create table if not exists public.hornos (
  id uuid primary key default gen_random_uuid(),
  acopio_id uuid not null references public.acopios(id) on delete cascade,
  nombre text not null,
  capacidad_t numeric(8,1) not null check (capacidad_t > 0),
  activo boolean not null default true,
  unique (acopio_id, nombre)
);

create table if not exists public.cargues_horno (
  id uuid primary key default gen_random_uuid(),
  acopio_id uuid not null references public.acopios(id) on delete cascade,
  horno_id uuid not null references public.hornos(id),
  numero text,                                   -- se genera solo
  inicio timestamptz not null default now(),     -- hora de cargue
  fin timestamptz,                               -- hora de deshorne (vacío = en el horno)
  carbon_kg integer not null default 0,          -- suma de las salidas de pila (se calcula sola)
  humedad_mezcla numeric(5,2),
  coque_kg integer check (coque_kg > 0),
  coque_cenizas numeric(5,2), coque_volatiles numeric(5,2), coque_azufre numeric(5,2),
  coque_humedad numeric(5,2), coque_csr numeric(5,1), coque_cri numeric(5,1),
  notas text,
  creado_por uuid default auth.uid(),
  creado_en timestamptz not null default now(),
  constraint fin_despues_de_inicio check (fin is null or fin > inicio),
  constraint coque_al_deshornar check (coque_kg is null or fin is not null)
);
create unique index if not exists cargues_un_abierto_por_horno on public.cargues_horno(horno_id) where fin is null;
create index if not exists cargues_acopio_inicio_idx on public.cargues_horno(acopio_id, inicio);

create table if not exists public.salidas_pila (
  id uuid primary key default gen_random_uuid(),
  acopio_id uuid not null references public.acopios(id) on delete cascade,
  pila_id uuid not null references public.pilas(id),
  fecha timestamptz not null default now(),
  kg integer not null check (kg > 0),
  destino text not null check (destino in ('horno','venta')),
  cargue_id uuid references public.cargues_horno(id) on delete cascade,
  cliente text, remision text, placa text, notas text,
  creado_por uuid default auth.uid(),
  creado_en timestamptz not null default now(),
  constraint destino_completo check (
    (destino = 'horno' and cargue_id is not null) or
    (destino = 'venta' and cargue_id is null and cliente is not null and length(trim(cliente)) > 0))
);
create index if not exists salidas_acopio_fecha_idx on public.salidas_pila(acopio_id, fecha);
create index if not exists salidas_pila_idx on public.salidas_pila(pila_id);
create index if not exists salidas_cargue_idx on public.salidas_pila(cargue_id);

create table if not exists public.salidas_origen (      -- trazabilidad: de qué viajes sale cada salida
  salida_id uuid not null references public.salidas_pila(id) on delete cascade,
  viaje_id text not null references public.viajes(id) on delete cascade,
  kg integer not null check (kg > 0),
  primary key (salida_id, viaje_id)
);
create index if not exists salidas_origen_viaje_idx on public.salidas_origen(viaje_id);

-- ---------- 3. Reglas automáticas ----------
-- Cargue: número automático (HORNO-AAAAMMDD-HHMM) y validaciones
create or replace function public.antes_de_cargue() returns trigger language plpgsql security definer set search_path = public as $$
declare h hornos;
begin
  select * into h from hornos where id = new.horno_id;
  if h.id is null or h.acopio_id <> new.acopio_id then raise exception 'El horno no pertenece a este acopio'; end if;
  if tg_op = 'INSERT' then
    if not public.hornos_activo(new.acopio_id) then raise exception 'El módulo de hornos no está activo para esta empresa'; end if;
    if not h.activo then raise exception 'El horno % está fuera de servicio', h.nombre; end if;
    new.numero := upper(regexp_replace(translate(h.nombre, 'áéíóúÁÉÍÓÚñÑ', 'aeiouAEIOUnN'), '[^A-Za-z0-9]', '', 'g')) || '-' || to_char(new.inicio at time zone 'America/Bogota', 'YYYYMMDD-HH24MI');
    new.carbon_kg := 0;
  else
    new.numero := old.numero; new.acopio_id := old.acopio_id; new.horno_id := old.horno_id;
    new.carbon_kg := (select coalesce(sum(kg), 0) from salidas_pila where cargue_id = new.id);
    if new.fin is not null and old.fin is null and new.carbon_kg = 0 then raise exception 'No se puede deshornar un cargue sin carbón'; end if;
  end if;
  return new;
end $$;
drop trigger if exists cargues_antes on public.cargues_horno;
create trigger cargues_antes before insert or update on public.cargues_horno for each row execute function public.antes_de_cargue();

-- Salida: validaciones antes de guardar
create or replace function public.antes_de_salida() returns trigger language plpgsql security definer set search_path = public as $$
declare c cargues_horno;
begin
  if not exists (select 1 from pilas where id = new.pila_id and acopio_id = new.acopio_id) then
    raise exception 'La pila no pertenece a este acopio'; end if;
  if new.destino = 'horno' then
    if not public.hornos_activo(new.acopio_id) then raise exception 'El módulo de hornos no está activo para esta empresa'; end if;
    select * into c from cargues_horno where id = new.cargue_id;
    if c.id is null or c.acopio_id <> new.acopio_id then raise exception 'El cargue no pertenece a este acopio'; end if;
    if c.fin is not null then raise exception 'Ese cargue ya fue deshornado'; end if;
    if new.fecha < c.inicio - interval '12 hours' then new.fecha := c.inicio; end if;
  end if;
  return new;
end $$;
drop trigger if exists salidas_antes on public.salidas_pila;
create trigger salidas_antes before insert on public.salidas_pila for each row execute function public.antes_de_salida();

-- Salida: reparto proporcional entre los viajes que están en la pila
create or replace function public.repartir_salida() returns trigger language plpgsql security definer set search_path = public as $$
declare tot bigint; asignado bigint := 0; r record; k integer; mayor text; mayor_resto bigint := -1;
begin
  select coalesce(sum(d.disp), 0) into tot from (
    select v.peso_neto_kg - coalesce((select sum(o.kg) from salidas_origen o where o.viaje_id = v.id), 0) as disp
    from viajes v where v.pila_id = new.pila_id and v.peso_neto_kg is not null and v.hora_entrada <= new.fecha) d
  where d.disp > 0;
  if tot < new.kg then
    raise exception 'La pila solo tiene % t disponibles a esa hora', round(tot / 1000.0, 1);
  end if;
  for r in
    select d.id, d.disp from (
      select v.id, v.peso_neto_kg - coalesce((select sum(o.kg) from salidas_origen o where o.viaje_id = v.id), 0) as disp
      from viajes v where v.pila_id = new.pila_id and v.peso_neto_kg is not null and v.hora_entrada <= new.fecha) d
    where d.disp > 0
  loop
    k := floor(new.kg::numeric * r.disp / tot);
    if k > 0 then insert into salidas_origen(salida_id, viaje_id, kg) values (new.id, r.id, k); asignado := asignado + k; end if;
    if r.disp - k > mayor_resto then mayor_resto := r.disp - k; mayor := r.id; end if;
  end loop;
  if new.kg - asignado > 0 then          -- los kilos que sobran del redondeo van al viaje con más saldo
    insert into salidas_origen(salida_id, viaje_id, kg) values (new.id, mayor, new.kg - asignado)
      on conflict (salida_id, viaje_id) do update set kg = salidas_origen.kg + excluded.kg;
  end if;
  if new.cargue_id is not null then
    update cargues_horno set carbon_kg = carbon_kg where id = new.cargue_id;   -- recalcula carbon_kg
  end if;
  return null;
end $$;
drop trigger if exists salidas_reparto on public.salidas_pila;
create trigger salidas_reparto after insert on public.salidas_pila for each row execute function public.repartir_salida();

-- Salida: no se borra si su cargue ya fue deshornado; al borrar se recalcula el cargue
create or replace function public.al_borrar_salida() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('acopio.borrando', true), '0') = '1' then return old; end if;
  if old.cargue_id is not null then
    if exists (select 1 from cargues_horno where id = old.cargue_id and fin is not null) then
      raise exception 'No se puede anular: el cargue ya fue deshornado'; end if;
  end if;
  return old;
end $$;
create or replace function public.despues_de_borrar_salida() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('acopio.borrando', true), '0') = '1' then return null; end if;
  if old.cargue_id is not null then update cargues_horno set carbon_kg = carbon_kg where id = old.cargue_id; end if;
  return null;
end $$;
drop trigger if exists salidas_borrar on public.salidas_pila;
create trigger salidas_borrar before delete on public.salidas_pila for each row execute function public.al_borrar_salida();
drop trigger if exists salidas_borrada on public.salidas_pila;
create trigger salidas_borrada after delete on public.salidas_pila for each row execute function public.despues_de_borrar_salida();

-- Un viaje que ya salió (total o parcialmente) de una pila no puede cambiar de pila
create or replace function public.pila_fija_si_salio() returns trigger language plpgsql as $$
begin
  if new.pila_id is distinct from old.pila_id and exists (select 1 from salidas_origen where viaje_id = old.id) then
    raise exception 'El viaje % ya tiene salidas desde su pila; no se puede cambiar de pila', old.id; end if;
  return new;
end $$;
drop trigger if exists viajes_pila_fija on public.viajes;
create trigger viajes_pila_fija before update of pila_id on public.viajes for each row execute function public.pila_fija_si_salio();

-- "Borrar datos de este acopio" también borra salidas y cargues
create or replace function public.borrar_datos_acopio(ac uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.puede(ac, array['admin']) then raise exception 'Solo el administrador del acopio puede borrar sus datos'; end if;
  perform set_config('acopio.borrando', '1', true);
  delete from salidas_pila where acopio_id = ac;
  delete from cargues_horno where acopio_id = ac;
  delete from viajes where acopio_id = ac;
  delete from liquidaciones where acopio_id = ac;
  delete from pesajes_bascula where acopio_id = ac;
  delete from contador_viajes where acopio_id = ac;
  delete from vehiculos where acopio_id = ac;
  delete from minas where acopio_id = ac;
  delete from proveedores where acopio_id = ac;
  perform set_config('acopio.borrando', '0', true);
end $$;

-- ---------- 4. Saldo de cada pila y consultas de trazabilidad ----------
create or replace view public.pilas_saldo with (security_invoker = true) as
  select p.id as pila_id, p.acopio_id,
    coalesce((select sum(v.peso_neto_kg) from viajes v where v.pila_id = p.id and v.peso_neto_kg is not null), 0)::bigint as entradas_kg,
    coalesce((select sum(s.kg) from salidas_pila s where s.pila_id = p.id), 0)::bigint as salidas_kg
  from pilas p;

-- Lo que queda hoy en una pila, viaje por viaje
create or replace function public.composicion_pila(p uuid)
returns table(viaje_id text, fecha date, proveedor_id uuid, mina_id uuid, tipo text, kg bigint, cenizas numeric, volatiles numeric, azufre numeric, fsi numeric)
language sql stable security invoker set search_path = public as $$
  select v.id, v.fecha, v.proveedor_id, v.mina_id, coalesce(a.tipo_real, v.tipo_declarado),
         (v.peso_neto_kg - coalesce((select sum(o.kg) from salidas_origen o where o.viaje_id = v.id), 0))::bigint,
         a.cenizas, a.volatiles, a.azufre, a.fsi
  from viajes v left join analisis_lab a on a.viaje_id = v.id
  where v.pila_id = p and v.peso_neto_kg is not null
    and v.peso_neto_kg - coalesce((select sum(o.kg) from salidas_origen o where o.viaje_id = v.id), 0) > 0
$$;

-- De qué viajes salió un cargue de horno (p_cargue) o una venta (p_salida)
create or replace function public.trazabilidad(p_cargue uuid default null, p_salida uuid default null)
returns table(viaje_id text, fecha date, proveedor_id uuid, mina_id uuid, tipo text, kg bigint, cenizas numeric, volatiles numeric, azufre numeric, fsi numeric)
language sql stable security invoker set search_path = public as $$
  select v.id, v.fecha, v.proveedor_id, v.mina_id, coalesce(a.tipo_real, v.tipo_declarado), sum(o.kg)::bigint,
         a.cenizas, a.volatiles, a.azufre, a.fsi
  from salidas_pila s join salidas_origen o on o.salida_id = s.id join viajes v on v.id = o.viaje_id
  left join analisis_lab a on a.viaje_id = v.id
  where (p_cargue is not null and s.cargue_id = p_cargue) or (p_salida is not null and s.id = p_salida)
  group by v.id, v.fecha, v.proveedor_id, v.mina_id, a.tipo_real, v.tipo_declarado, a.cenizas, a.volatiles, a.azufre, a.fsi
$$;

-- ---------- 5. Permisos ----------
alter table public.hornos enable row level security;
alter table public.cargues_horno enable row level security;
alter table public.salidas_pila enable row level security;
alter table public.salidas_origen enable row level security;

drop policy if exists hornos_ver on public.hornos;
drop policy if exists hornos_editar on public.hornos;
create policy hornos_ver on public.hornos for select to authenticated
  using (public.hornos_activo(acopio_id) and public.puede(acopio_id, array['admin','gerente','patio','contabilidad']));
create policy hornos_editar on public.hornos for all to authenticated
  using (public.hornos_activo(acopio_id) and public.puede(acopio_id, array['admin','gerente','patio']))
  with check (public.hornos_activo(acopio_id) and public.puede(acopio_id, array['admin','gerente','patio']));

drop policy if exists cargues_ver on public.cargues_horno;
drop policy if exists cargues_crear on public.cargues_horno;
drop policy if exists cargues_editar on public.cargues_horno;
drop policy if exists cargues_borrar on public.cargues_horno;
create policy cargues_ver on public.cargues_horno for select to authenticated
  using (public.hornos_activo(acopio_id) and public.puede(acopio_id, array['admin','gerente','patio','contabilidad']));
create policy cargues_crear on public.cargues_horno for insert to authenticated
  with check (public.hornos_activo(acopio_id) and public.puede(acopio_id, array['admin','gerente','patio']));
create policy cargues_editar on public.cargues_horno for update to authenticated
  using (public.hornos_activo(acopio_id) and public.puede(acopio_id, array['admin','gerente','patio']))
  with check (public.hornos_activo(acopio_id) and public.puede(acopio_id, array['admin','gerente','patio']));
create policy cargues_borrar on public.cargues_horno for delete to authenticated
  using (fin is null and public.puede(acopio_id, array['admin','gerente']));

drop policy if exists salidas_ver on public.salidas_pila;
drop policy if exists salidas_crear on public.salidas_pila;
drop policy if exists salidas_borrar on public.salidas_pila;
create policy salidas_ver on public.salidas_pila for select to authenticated
  using (public.puede(acopio_id, array['admin','gerente','patio','contabilidad']));
create policy salidas_crear on public.salidas_pila for insert to authenticated
  with check (public.puede(acopio_id, array['admin','gerente','patio']));
create policy salidas_borrar on public.salidas_pila for delete to authenticated
  using (public.puede(acopio_id, array['admin','gerente']));

drop policy if exists origen_ver on public.salidas_origen;
create policy origen_ver on public.salidas_origen for select to authenticated
  using (exists (select 1 from public.salidas_pila s where s.id = salida_id and public.puede(s.acopio_id, array['admin','gerente','patio','contabilidad'])));
-- salidas_origen no se escribe desde la App: la llena la regla automática.

grant select, insert, update, delete on public.hornos, public.cargues_horno, public.salidas_pila to authenticated;
grant select on public.salidas_origen, public.pilas_saldo to authenticated;
grant execute on function public.composicion_pila(uuid), public.trazabilidad(uuid, uuid), public.hornos_activo(uuid) to authenticated;

-- ---------- 6. Tiempo real ----------
do $$ begin
  begin alter publication supabase_realtime add table public.salidas_pila; exception when others then null; end;
  begin alter publication supabase_realtime add table public.cargues_horno; exception when others then null; end;
end $$;

-- ---------- 7. Empresa demo: módulo encendido y 8 baterías por acopio ----------
update public.empresas set modulo_hornos = true where nit = '999999999';
insert into public.hornos (acopio_id, nombre, capacidad_t)
  select a.id, 'Batería ' || n, 120
  from public.acopios a join public.empresas e on e.id = a.empresa_id, generate_series(1, 8) n
  where e.nit = '999999999'
on conflict (acopio_id, nombre) do nothing;

select 'Listo: salidas de pila con trazabilidad y módulo de hornos (v2.6)' as resultado;
