-- =====================================================================
-- ACTUALIZACIÓN A v2.4 · Junta los 4 parches: código automático, empresas, marca,
-- precios congelados y liquidaciones. NO borra datos. Se puede ejecutar varias veces.
-- =====================================================================

-- >>>>>>>>>> parche_codigo_acopio.sql
-- =====================================================================
-- PARCHE · Código automático y único para cada acopio
-- 05-12-2026 · Ejecutar en Supabase → SQL Editor (después del script v2).
-- Regla: 3 primeras letras del municipio (sin tildes) + consecutivo de 2 cifras.
-- Ejemplos: Samacá → SAM01, SAM02 · Sogamoso → SOG01 · sin municipio: letras del nombre.
-- Se puede ejecutar más de una vez sin problema.
-- =====================================================================
create or replace function public.generar_codigo_acopio() returns trigger
language plpgsql security definer set search_path = public as $$
declare base text; n integer;
begin
  base := upper(translate(coalesce(nullif(trim(new.municipio), ''), new.nombre),
                          'áéíóúüñÁÉÍÓÚÜÑàèìòùÀÈÌÒÙ', 'aeiouunAEIOUUNaeiouAEIOU'));
  base := regexp_replace(base, '[^A-Z]', '', 'g');
  base := rpad(left(base, 3), 3, 'X');
  -- Evita que dos acopios creados al mismo tiempo reciban el mismo número
  perform pg_advisory_xact_lock(hashtext('codigo_acopio_' || base));
  select coalesce(max(substring(codigo from 4)::integer), 0) + 1 into n
    from acopios where codigo ~ ('^' || base || '[0-9]+$');
  new.codigo := base || lpad(n::text, 2, '0');
  return new;
end $$;

drop trigger if exists acopios_codigo on public.acopios;
create trigger acopios_codigo before insert on public.acopios
  for each row execute function public.generar_codigo_acopio();

-- El código ya no se puede cambiar después de creado (va en el número de cada viaje)
create or replace function public.codigo_acopio_fijo() returns trigger
language plpgsql as $$
begin
  if new.codigo <> old.codigo then raise exception 'El código del acopio no se puede cambiar'; end if;
  return new;
end $$;
drop trigger if exists acopios_codigo_fijo on public.acopios;
create trigger acopios_codigo_fijo before update on public.acopios
  for each row execute function public.codigo_acopio_fijo();


-- >>>>>>>>>> parche_empresas.sql
-- =====================================================================
-- PARCHE v2.2 · Empresas con varios acopios (enlazadas por NIT)
-- 05-12-2026 · Ejecutar en Supabase → SQL Editor, después de la v2.1
-- (o del parche de código automático). NO borra datos.
-- Se puede ejecutar más de una vez sin problema.
-- =====================================================================

-- ---------- 1. Empresas ----------
-- NIT normalizado: solo la parte antes del guion (sin dígito de verificación) y solo números.
create or replace function public.normalizar_nit(t text) returns text language sql immutable as $$
  select nullif(regexp_replace(split_part(coalesce(t, ''), '-', 1), '[^0-9]', '', 'g'), '')
$$;

create table if not exists public.empresas (
  id uuid primary key default gen_random_uuid(),
  nit text unique,                              -- normalizado (ej. 900123456)
  nombre text not null,                         -- razón social
  activo boolean not null default true,         -- false = toda la empresa suspendida
  creado_en timestamptz not null default now()
);

create or replace function public.antes_de_guardar_empresa() returns trigger language plpgsql as $$
begin
  new.nit := public.normalizar_nit(new.nit);
  if new.nit is not null and length(new.nit) < 5 then raise exception 'NIT no válido'; end if;
  return new;
end $$;
drop trigger if exists empresas_nit on public.empresas;
create trigger empresas_nit before insert or update on public.empresas for each row execute function public.antes_de_guardar_empresa();

-- ---------- 2. Cada acopio pertenece a una empresa ----------
alter table public.acopios add column if not exists empresa_id uuid references public.empresas(id);
-- Acopios ya creados sin empresa: se les crea una con su nombre y NIT
do $$ declare a record; e uuid; n text; begin
  for a in select * from public.acopios where empresa_id is null loop
    n := public.normalizar_nit(a.nit);
    select id into e from public.empresas where nit = n;
    if e is null then insert into public.empresas (nit, nombre) values (n, a.nombre) returning id into e; end if;
    update public.acopios set empresa_id = e where id = a.id;
  end loop;
end $$;
alter table public.acopios alter column empresa_id set not null;
create index if not exists acopios_empresa_idx on public.acopios(empresa_id);

-- ---------- 3. Usuarios de empresa ----------
alter table public.perfiles add column if not exists empresa_id uuid references public.empresas(id) on delete cascade;
alter table public.perfiles drop constraint if exists super_sin_acopio;
alter table public.perfiles drop constraint if exists perfiles_rol_check;
alter table public.perfiles drop constraint if exists perfiles_ambito;
alter table public.perfiles add constraint perfiles_rol_check check (rol in
  ('superadmin','admin_empresa','gerente_empresa','admin','gerente','bascula','laboratorio','patio','contabilidad'));
alter table public.perfiles add constraint perfiles_ambito check (
  (rol = 'superadmin' and acopio_id is null and empresa_id is null) or
  (rol in ('admin_empresa','gerente_empresa') and empresa_id is not null and acopio_id is null) or
  (rol not in ('superadmin','admin_empresa','gerente_empresa') and acopio_id is not null and empresa_id is null));

-- ---------- 4. Funciones de permisos ----------
create or replace function public.mi_rol() returns text language sql stable security definer set search_path = public as $$
  select p.rol from perfiles p
    left join acopios a on a.id = p.acopio_id
    left join empresas ea on ea.id = a.empresa_id
    left join empresas e on e.id = p.empresa_id
  where p.id = auth.uid() and p.activo
    and (p.rol = 'superadmin' or (a.activo and ea.activo) or e.activo)
$$;
create or replace function public.mi_empresa() returns uuid language sql stable security definer set search_path = public as $$
  select coalesce(p.empresa_id, a.empresa_id) from perfiles p left join acopios a on a.id = p.acopio_id
  join empresas e on e.id = coalesce(p.empresa_id, a.empresa_id)
  where p.id = auth.uid() and p.activo and e.activo
$$;
create or replace function public.mi_acopio() returns uuid language sql stable security definer set search_path = public as $$
  select p.acopio_id from perfiles p join acopios a on a.id = p.acopio_id join empresas e on e.id = a.empresa_id
  where p.id = auth.uid() and p.activo and a.activo and e.activo
$$;
-- Rol con el que el usuario actúa en un acopio: el suyo si es del acopio;
-- si es de la empresa dueña del acopio, admin_empresa actúa como admin y gerente_empresa como gerente.
create or replace function public.mi_rol_en(ac uuid) returns text language sql stable security definer set search_path = public as $$
  select case
           when p.acopio_id = a.id then p.rol
           when p.empresa_id = a.empresa_id then case p.rol when 'admin_empresa' then 'admin' when 'gerente_empresa' then 'gerente' end
         end
  from perfiles p, acopios a join empresas e on e.id = a.empresa_id
  where p.id = auth.uid() and p.activo and a.id = ac and a.activo and e.activo
$$;
create or replace function public.puede(ac uuid, roles text[]) returns boolean language sql stable security definer set search_path = public as $$
  select public.es_super() or coalesce(public.mi_rol_en(ac) = any(roles), false)
$$;

-- ---------- 5. Permisos ----------
alter table public.empresas enable row level security;
drop policy if exists empresas_ver on public.empresas;
drop policy if exists empresas_super on public.empresas;
create policy empresas_ver on public.empresas for select to authenticated using (public.es_super() or id = public.mi_empresa());
create policy empresas_super on public.empresas for all to authenticated using (public.es_super()) with check (public.es_super());

drop policy if exists acopios_ver on public.acopios;
create policy acopios_ver on public.acopios for select to authenticated using (public.es_super() or public.mi_rol_en(id) is not null);

drop policy if exists perfiles_ver on public.perfiles;
drop policy if exists perfiles_crear on public.perfiles;
drop policy if exists perfiles_editar on public.perfiles;
create policy perfiles_ver on public.perfiles for select to authenticated using (
  id = auth.uid() or public.es_super() or public.puede(acopio_id, array['admin','gerente'])
  or (empresa_id is not null and empresa_id = public.mi_empresa() and public.mi_rol() in ('admin_empresa','gerente_empresa')));
create policy perfiles_crear on public.perfiles for insert to authenticated with check (
  public.es_super() or (rol <> 'superadmin' and (
    (acopio_id is not null and public.puede(acopio_id, array['admin'])) or
    (empresa_id is not null and empresa_id = public.mi_empresa() and public.mi_rol() = 'admin_empresa'))));
create policy perfiles_editar on public.perfiles for update to authenticated
  using (public.es_super() or (rol <> 'superadmin' and (
    (acopio_id is not null and public.puede(acopio_id, array['admin'])) or
    (empresa_id is not null and empresa_id = public.mi_empresa() and public.mi_rol() = 'admin_empresa'))))
  with check (public.es_super() or (rol <> 'superadmin' and (
    (acopio_id is not null and public.puede(acopio_id, array['admin'])) or
    (empresa_id is not null and empresa_id = public.mi_empresa() and public.mi_rol() = 'admin_empresa'))));

drop policy if exists evidencias_ver on storage.objects;
drop policy if exists evidencias_subir on storage.objects;
create policy evidencias_ver on storage.objects for select to authenticated
  using (bucket_id = 'evidencias' and (storage.foldername(name))[1] in (select id::text from public.acopios where public.puede(id, array['admin','gerente','bascula','laboratorio','patio','contabilidad'])));
create policy evidencias_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'evidencias' and (storage.foldername(name))[1] in (select id::text from public.acopios where public.puede(id, array['admin','bascula','laboratorio','patio'])));


-- >>>>>>>>>> parche_marca.sql
-- =====================================================================
-- PARCHE v2.3 · Marca de cada empresa: logo y tema (Oscura, Gris, Clara)
-- 05-12-2026 · Ejecutar en Supabase → SQL Editor después del parche de empresas.
-- NO borra datos. Se puede ejecutar más de una vez.
-- =====================================================================
alter table public.empresas add column if not exists logo text;      -- imagen en formato data:image/... (máx. ~350 KB)
alter table public.empresas add column if not exists tema text not null default 'clara';
alter table public.empresas drop constraint if exists empresas_logo_check;
alter table public.empresas drop constraint if exists empresas_tema_check;
alter table public.empresas add constraint empresas_logo_check check (logo is null or (logo like 'data:image/%' and length(logo) <= 400000));
alter table public.empresas add constraint empresas_tema_check check (tema in ('oscura','gris','clara'));

-- Cambia logo y tema. Pueden hacerlo: superadministrador, administrador de la empresa,
-- y el administrador del acopio solo si la empresa tiene un único acopio.
create or replace function public.actualizar_marca_empresa(emp uuid, p_logo text, p_tema text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (public.es_super()
          or (emp = public.mi_empresa() and public.mi_rol() = 'admin_empresa')
          or (emp = public.mi_empresa() and public.mi_rol() = 'admin' and (select count(*) from acopios where empresa_id = emp) = 1)) then
    raise exception 'Solo el administrador de la empresa puede cambiar el logo y el tema';
  end if;
  update empresas set logo = p_logo, tema = coalesce(p_tema, 'clara') where id = emp;
end $$;


-- >>>>>>>>>> parche_liquidaciones.sql
-- =====================================================================
-- PARCHE v2.4 · Precios congelados y liquidaciones cerradas
-- 05-12-2026 · Ejecutar después de la v2.3. NO borra datos. Repetible.
-- 1) Cada análisis guarda el precio por tonelada vigente en ese momento:
--    cambiar precios o reglas después NO cambia viajes ya analizados.
-- 2) Al cerrar una liquidación, sus viajes quedan bloqueados: no se pueden
--    cambiar pesos, proveedor, mina ni análisis, ni borrarlos.
-- =====================================================================

-- ---------- 1. Precio congelado en el análisis ----------
alter table public.analisis_lab add column if not exists precio_ton numeric(14,2);
update public.analisis_lab l set precio_ton = e.precio_ton
  from public.especificaciones e
  where l.precio_ton is null and e.acopio_id = l.acopio_id and e.tipo_id = l.tipo_real;

-- ---------- 2. Liquidaciones ----------
create table if not exists public.liquidaciones (
  id uuid primary key default gen_random_uuid(),
  acopio_id uuid not null references public.acopios(id) on delete cascade,
  proveedor_id uuid not null references public.proveedores(id) on delete cascade,
  numero text not null,                                   -- LIQ-CODIGO-0001
  desde date not null,
  hasta date not null,
  viajes integer not null,
  toneladas numeric(14,3) not null,
  valor_bruto numeric(16,2) not null,
  descuento numeric(16,2) not null,
  valor_neto numeric(16,2) not null,
  estado text not null default 'cerrada' check (estado in ('cerrada','pagada')),
  creado_por uuid default auth.uid(),
  creado_en timestamptz not null default now(),
  pagado_por uuid,
  pagado_en timestamptz,
  unique (acopio_id, numero)
);
alter table public.viajes add column if not exists liquidacion_id uuid references public.liquidaciones(id);
create index if not exists viajes_liquidacion_idx on public.viajes(liquidacion_id);

alter table public.liquidaciones enable row level security;
drop policy if exists liquidaciones_ver on public.liquidaciones;
create policy liquidaciones_ver on public.liquidaciones for select to authenticated
  using (public.puede(acopio_id, array['admin','gerente','contabilidad']));
-- Sin políticas de escritura: solo se crean y se marcan pagadas con las funciones de abajo.

-- ---------- 3. Evaluación del análisis (con precio congelado y bloqueo) ----------
create or replace function public.evaluar_analisis() returns trigger language plpgsql security definer set search_path = public as $$
declare s especificaciones; c numeric := 0; rg jsonb;
begin
  if exists (select 1 from viajes where id = new.viaje_id and liquidacion_id is not null) then
    raise exception 'El viaje % ya está liquidado: su análisis no se puede cambiar', new.viaje_id;
  end if;
  select acopio_id into new.acopio_id from viajes where id = new.viaje_id;
  select valor into rg from configuracion where acopio_id = new.acopio_id and clave = 'reglas_calidad';
  new.tipo_real := case when new.fsi < 3 then 'TE' when new.volatiles < 22 then 'BV' when new.volatiles < 31 then 'MV' else 'AV' end;
  select * into s from especificaciones where acopio_id = new.acopio_id and tipo_id = new.tipo_real;
  if new.humedad > s.humedad_max then c := c + (new.humedad - s.humedad_max) * (rg->>'castigo_humedad_por_punto')::numeric; end if;
  if new.cenizas > s.cenizas_max then c := c + (new.cenizas - s.cenizas_max) * (rg->>'castigo_cenizas_por_punto')::numeric; end if;
  if new.azufre > s.azufre_max then c := c + (new.azufre - s.azufre_max) * 10 * (rg->>'castigo_azufre_por_decima')::numeric; end if;
  if s.fsi_min > 0 and new.fsi < s.fsi_min then c := c + (s.fsi_min - new.fsi) * (rg->>'castigo_fsi_por_punto')::numeric; end if;
  c := least(c, (rg->>'castigo_maximo')::numeric);
  if new.cenizas > s.cenizas_max + (rg->>'rechazo_cenizas_sobre_max')::numeric
     or new.azufre > s.azufre_max + (rg->>'rechazo_azufre_sobre_max')::numeric then
    new.castigo_pct := 100; new.semaforo := 'R';
  else
    new.castigo_pct := round(c, 2); new.semaforo := case when c > 0 then 'A' else 'V' end;
  end if;
  -- Precio: se fija al analizar. Si se corrige el análisis y el tipo no cambia, se conserva el precio original.
  if tg_op = 'UPDATE' and old.precio_ton is not null and new.tipo_real = old.tipo_real then
    new.precio_ton := old.precio_ton;
  else
    new.precio_ton := s.precio_ton;
  end if;
  return new;
end $$;

create or replace function public.proteger_analisis_liquidado() returns trigger language plpgsql as $$
begin
  if current_setting('acopio.borrando', true) = '1' then return old; end if;
  if exists (select 1 from viajes where id = old.viaje_id and liquidacion_id is not null) then
    raise exception 'El viaje % ya está liquidado: su análisis no se puede borrar', old.viaje_id;
  end if;
  return old;
end $$;
drop trigger if exists analisis_proteger on public.analisis_lab;
create trigger analisis_proteger before delete on public.analisis_lab for each row execute function public.proteger_analisis_liquidado();

-- ---------- 4. Bloqueo de viajes liquidados ----------
create or replace function public.proteger_viaje_liquidado() returns trigger language plpgsql as $$
begin
  if current_setting('acopio.borrando', true) = '1' then return coalesce(new, old); end if;
  if tg_op = 'DELETE' then
    if old.liquidacion_id is not null then raise exception 'El viaje % ya está liquidado: no se puede borrar', old.id; end if;
    return old;
  end if;
  if new.liquidacion_id is distinct from old.liquidacion_id and coalesce(current_setting('acopio.liquidando', true), '') <> '1' then
    raise exception 'La liquidación de un viaje solo se cambia al cerrar una liquidación';
  end if;
  if old.liquidacion_id is not null and (new.peso_entrada_kg, new.peso_salida_kg, new.proveedor_id, new.mina_id, new.placa, new.tipo_declarado, new.fecha)
       is distinct from (old.peso_entrada_kg, old.peso_salida_kg, old.proveedor_id, old.mina_id, old.placa, old.tipo_declarado, old.fecha) then
    raise exception 'El viaje % ya está liquidado: no se pueden cambiar sus pesos ni su origen', old.id;
  end if;
  return new;
end $$;
drop trigger if exists viajes_proteger on public.viajes;
create trigger viajes_proteger before update or delete on public.viajes for each row execute function public.proteger_viaje_liquidado();

-- ---------- 5. Cerrar una liquidación (por proveedor y periodo) ----------
create or replace function public.cerrar_liquidacion(ac uuid, prov uuid, p_desde date, p_hasta date) returns uuid
language plpgsql security definer set search_path = public as $$
declare liq uuid; num text; n int; t numeric; vb numeric; ds numeric;
begin
  if not public.puede(ac, array['admin','contabilidad']) then
    raise exception 'Solo el administrador o contabilidad pueden cerrar liquidaciones';
  end if;
  perform pg_advisory_xact_lock(hashtext('liquidacion_' || ac::text));
  select count(*), sum(v.peso_neto_kg) / 1000.0,
         sum(v.peso_neto_kg / 1000.0 * l.precio_ton),
         sum(v.peso_neto_kg / 1000.0 * l.precio_ton * least(l.castigo_pct, 100) / 100)
    into n, t, vb, ds
    from viajes v join analisis_lab l on l.viaje_id = v.id
   where v.acopio_id = ac and v.proveedor_id = prov and v.fecha between p_desde and p_hasta
     and v.liquidacion_id is null and v.peso_salida_kg is not null;
  if coalesce(n, 0) = 0 then raise exception 'No hay viajes pendientes por liquidar para ese proveedor en ese periodo'; end if;
  select 'LIQ-' || a.codigo || '-' || lpad((count(q.id) + 1)::text, 4, '0') into num
    from acopios a left join liquidaciones q on q.acopio_id = a.id where a.id = ac group by a.codigo;
  insert into liquidaciones (acopio_id, proveedor_id, numero, desde, hasta, viajes, toneladas, valor_bruto, descuento, valor_neto)
    values (ac, prov, num, p_desde, p_hasta, n, round(t, 3), round(vb, 2), round(ds, 2), round(vb - ds, 2)) returning id into liq;
  perform set_config('acopio.liquidando', '1', true);
  update viajes v set liquidacion_id = liq
    from analisis_lab l
   where l.viaje_id = v.id and v.acopio_id = ac and v.proveedor_id = prov and v.fecha between p_desde and p_hasta
     and v.liquidacion_id is null and v.peso_salida_kg is not null;
  perform set_config('acopio.liquidando', '0', true);
  return liq;
end $$;

create or replace function public.marcar_liquidacion_pagada(liq uuid) returns void
language plpgsql security definer set search_path = public as $$
declare ac uuid;
begin
  select acopio_id into ac from liquidaciones where id = liq;
  if ac is null or not public.puede(ac, array['admin','contabilidad']) then
    raise exception 'Solo el administrador o contabilidad pueden marcar pagos';
  end if;
  update liquidaciones set estado = 'pagada', pagado_por = auth.uid(), pagado_en = now() where id = liq and estado = 'cerrada';
end $$;

-- ---------- 6. Borrar datos de prueba de un acopio (incluye liquidaciones) ----------
create or replace function public.borrar_datos_acopio(ac uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.puede(ac, array['admin']) then raise exception 'Solo el administrador del acopio puede borrar sus datos'; end if;
  perform set_config('acopio.borrando', '1', true);
  delete from viajes where acopio_id = ac;
  delete from liquidaciones where acopio_id = ac;
  delete from pesajes_bascula where acopio_id = ac;
  delete from contador_viajes where acopio_id = ac;
  delete from vehiculos where acopio_id = ac;
  delete from minas where acopio_id = ac;
  delete from proveedores where acopio_id = ac;
  perform set_config('acopio.borrando', '0', true);
end $$;


-- >>>>>>>>>> Verificación final (deben salir 1 en todas las columnas)
select
 (select count(*) from pg_trigger where tgname = 'acopios_codigo') as codigo_automatico,
 (select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'empresas') as empresas,
 (select count(*) from information_schema.columns where table_name = 'empresas' and column_name = 'tema') as marca,
 (select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'liquidaciones') as liquidaciones,
 (select count(*) from information_schema.columns where table_name = 'analisis_lab' and column_name = 'precio_ton') as precio_congelado;
