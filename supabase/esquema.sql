-- =====================================================================
-- ACOPIO DE CARBÓN · Base de datos MULTI-ACOPIO para Supabase
-- Versión 2.3 · 05-12-2026 (código automático, empresas con varios acopios, marca por empresa)
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar todo → Ejecutar.
-- ATENCIÓN: borra las tablas de la versión 1 (solo tenían datos de prueba)
-- y las crea de nuevo. Los usuarios "admin" de la versión 1 quedan como
-- SUPERADMINISTRADORES. Si se ejecuta sobre la versión 2, BORRA TODOS los
-- acopios y sus datos y solo conserva a los superadministradores.
-- =====================================================================

-- ---------- 0. Guardar los administradores actuales y limpiar la versión 1 ----------
create temp table if not exists _super (id uuid, nombre text, email text);
truncate _super;
do $$ begin
  if to_regclass('public.perfiles') is not null then
    if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'perfiles' and column_name = 'acopio_id') then
      -- Versión 2 o superior: solo se conservan los superadministradores
      insert into _super select p.id, p.nombre, u.email from public.perfiles p join auth.users u on u.id = p.id where p.rol = 'superadmin';
    else
      -- Versión 1: el "admin" pasa a ser superadministrador
      insert into _super select p.id, p.nombre, u.email from public.perfiles p join auth.users u on u.id = p.id where p.rol = 'admin';
    end if;
  end if;
end $$;

drop view if exists public.v_resumen_diario, public.v_viajes;
drop table if exists public.analisis_lab, public.viajes, public.contador_viajes, public.pesajes_bascula,
  public.vehiculos, public.minas, public.perfiles, public.proveedores, public.pilas,
  public.configuracion, public.especificaciones, public.tipos_carbon, public.acopios, public.empresas cascade;
drop function if exists public.actualizar_marca_empresa(uuid, text, text), public.mi_rol_en(uuid), public.mi_empresa(), public.normalizar_nit(text), public.antes_de_guardar_empresa(),
  public.generar_codigo_acopio(), public.codigo_acopio_fijo(), public.mi_rol(), public.mi_proveedor(), public.mi_acopio(), public.es_super(),
  public.puede(uuid, text[]), public.antes_de_crear_viaje(), public.evaluar_analisis(),
  public.al_crear_acopio(), public.antes_de_editar_viaje(), public.borrar_datos_acopio(uuid) cascade;
drop policy if exists evidencias_ver on storage.objects;
drop policy if exists evidencias_subir on storage.objects;

-- ---------- 1. Acopios (empresas) y usuarios ----------
create table public.acopios (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique check (codigo ~ '^[A-Z]{3}[0-9]{2,3}$'),  -- se genera solo (ej. SAM01); va en el número de cada viaje
  nombre text not null,
  nit text,
  municipio text,
  plan text not null default 'basico',
  activo boolean not null default true,                 -- false = acopio suspendido
  creado_en timestamptz not null default now()
);

create table public.perfiles (
  id uuid primary key references auth.users(id) on delete cascade,
  acopio_id uuid references public.acopios(id) on delete cascade,
  nombre text not null,
  email text,
  rol text not null check (rol in ('superadmin','admin','gerente','bascula','laboratorio','patio','contabilidad')),
  activo boolean not null default true,
  creado_en timestamptz not null default now(),
  constraint super_sin_acopio check ((rol = 'superadmin') = (acopio_id is null))
);

-- Funciones de permisos (security definer: leen perfiles sin pasar por sus propios permisos)
create function public.es_super() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from perfiles where id = auth.uid() and activo and rol = 'superadmin')
$$;
create function public.mi_acopio() returns uuid language sql stable security definer set search_path = public as $$
  select p.acopio_id from perfiles p join acopios a on a.id = p.acopio_id
  where p.id = auth.uid() and p.activo and a.activo
$$;
create function public.mi_rol() returns text language sql stable security definer set search_path = public as $$
  select p.rol from perfiles p left join acopios a on a.id = p.acopio_id
  where p.id = auth.uid() and p.activo and (p.rol = 'superadmin' or a.activo)
$$;
-- ¿El usuario conectado puede actuar sobre este acopio con alguno de estos roles?
create function public.puede(ac uuid, roles text[]) returns boolean language sql stable security definer set search_path = public as $$
  select public.es_super() or (ac is not null and ac = public.mi_acopio() and public.mi_rol() = any(roles))
$$;

-- ---------- 2. Catálogo general y fichas de cada acopio ----------
create table public.tipos_carbon (               -- clasificación común a todos los acopios
  id text primary key,                           -- BV, MV, AV, TE
  nombre text not null,
  volatiles_min numeric(5,2) not null,
  volatiles_max numeric(5,2) not null
);
insert into public.tipos_carbon values
  ('BV','Coquizable bajo volátil',16,22), ('MV','Coquizable medio volátil',22,31),
  ('AV','Coquizable alto volátil',31,38), ('TE','Térmico (no coquizable)',30,45);

create table public.especificaciones (           -- precio y límites de compra, por acopio
  acopio_id uuid not null references public.acopios(id) on delete cascade,
  tipo_id text not null references public.tipos_carbon(id),
  precio_ton numeric(14,2) not null,
  humedad_max numeric(5,2) not null,
  cenizas_max numeric(5,2) not null,
  azufre_max numeric(5,2) not null,
  fsi_min numeric(4,1) not null default 0,
  primary key (acopio_id, tipo_id)
);

create table public.configuracion (
  acopio_id uuid not null references public.acopios(id) on delete cascade,
  clave text not null,
  valor jsonb not null,
  primary key (acopio_id, clave)
);

create table public.pilas (
  id uuid primary key default gen_random_uuid(),
  acopio_id uuid not null references public.acopios(id) on delete cascade,
  nombre text not null,
  tipo_id text references public.tipos_carbon(id),
  capacidad_t numeric(12,1) not null
);

create table public.proveedores (
  id uuid primary key default gen_random_uuid(),
  acopio_id uuid not null references public.acopios(id) on delete cascade,
  nombre text not null,
  nit text not null,
  rucom text not null,
  rucom_vence date not null,
  telefono text,
  email text,
  activo boolean not null default true,
  creado_en timestamptz not null default now(),
  unique (acopio_id, nit)
);

create table public.minas (
  id uuid primary key default gen_random_uuid(),
  acopio_id uuid not null references public.acopios(id) on delete cascade,
  proveedor_id uuid not null references public.proveedores(id) on delete cascade,
  nombre text not null,
  titulo text not null,
  municipio text not null,
  departamento text,
  titulo_vence date not null,
  tipos text[] not null default '{}',
  tipo_defecto text references public.tipos_carbon(id),
  activo boolean not null default true
);

create table public.vehiculos (
  acopio_id uuid not null references public.acopios(id) on delete cascade,
  placa text not null check (placa ~ '^[A-Z0-9]{5,7}$'),
  proveedor_id uuid not null references public.proveedores(id) on delete cascade,
  mina_id uuid references public.minas(id) on delete set null,
  clase text not null default 'Doble troque',
  tara_kg integer not null check (tara_kg > 1000),
  activo boolean not null default true,
  primary key (acopio_id, placa)
);

-- Al crear un acopio se le cargan especificaciones, pilas y configuración iniciales (editables)
create function public.al_crear_acopio() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into especificaciones (acopio_id, tipo_id, precio_ton, humedad_max, cenizas_max, azufre_max, fsi_min) values
    (new.id,'BV',720000,8,9,0.9,7), (new.id,'MV',650000,8,10,1.0,6),
    (new.id,'AV',560000,9,11,1.1,4), (new.id,'TE',330000,12,15,1.5,0);
  insert into pilas (acopio_id, nombre, tipo_id, capacidad_t) values
    (new.id,'Pila 1 · Bajo volátil','BV',6000), (new.id,'Pila 2 · Medio volátil','MV',9000),
    (new.id,'Pila 3 · Alto volátil','AV',7000), (new.id,'Pila 4 · Térmico y rechazos','TE',4000);
  insert into configuracion (acopio_id, clave, valor) values
    (new.id,'meta_diaria_t','1400'),
    (new.id,'reglas_calidad','{"castigo_humedad_por_punto":1,"castigo_cenizas_por_punto":2,"castigo_azufre_por_decima":2,"castigo_fsi_por_punto":3,"castigo_maximo":40,"rechazo_cenizas_sobre_max":5,"rechazo_azufre_sobre_max":0.6}');
  return new;
end $$;
create trigger acopios_al_crear after insert on public.acopios for each row execute function public.al_crear_acopio();

-- ---------- 3. Pesajes crudos del agente de la báscula ----------
create table public.pesajes_bascula (
  id bigint generated always as identity primary key,
  acopio_id uuid not null references public.acopios(id) on delete cascade,
  origen text not null default 'simulado' check (origen in ('simulado','bascula','manual')),
  ticket_externo text,
  placa text,
  tipo text not null check (tipo in ('entrada','salida')),
  peso_kg integer not null check (peso_kg >= 0),
  estable boolean not null default true,
  capturado_en timestamptz not null default now(),
  viaje_id text,
  datos jsonb
);

-- ---------- 4. Viajes ----------
create table public.contador_viajes (
  acopio_id uuid not null references public.acopios(id) on delete cascade,
  fecha date not null,
  ultimo integer not null default 0,
  primary key (acopio_id, fecha)
);

create table public.viajes (
  id text primary key,                         -- CODIGO-AAAAMMDD-NNN (se genera solo)
  acopio_id uuid not null references public.acopios(id) on delete cascade,
  fecha date not null default (now() at time zone 'America/Bogota')::date,
  hora_entrada timestamptz not null default now(),
  placa text not null,
  proveedor_id uuid not null references public.proveedores(id),
  mina_id uuid not null references public.minas(id),
  tipo_declarado text not null references public.tipos_carbon(id),
  peso_entrada_kg integer not null check (peso_entrada_kg > 0),
  peso_salida_kg integer check (peso_salida_kg > 0),
  hora_salida timestamptz,
  peso_neto_kg integer generated always as (peso_entrada_kg - peso_salida_kg) stored,
  certificado_origen text,
  pila_id uuid references public.pilas(id) on delete set null,
  foto_path text,
  origen_pesaje text not null default 'simulado' check (origen_pesaje in ('simulado','bascula','manual')),
  creado_por uuid default auth.uid(),
  foreign key (acopio_id, placa) references public.vehiculos(acopio_id, placa),
  constraint salida_menor_entrada check (peso_salida_kg is null or peso_salida_kg < peso_entrada_kg)
);
create index viajes_acopio_fecha_idx on public.viajes(acopio_id, fecha);

create function public.antes_de_crear_viaje() returns trigger language plpgsql security definer set search_path = public as $$
declare n integer; r date; t date; cod text;
begin
  select rucom_vence into r from proveedores where id = new.proveedor_id and acopio_id = new.acopio_id;
  if r is null then raise exception 'El proveedor no pertenece a este acopio'; end if;
  select titulo_vence into t from minas where id = new.mina_id and proveedor_id = new.proveedor_id;
  if t is null then raise exception 'La mina no pertenece a ese proveedor'; end if;
  if r < new.fecha then raise exception 'Recepción bloqueada: RUCOM vencido desde %', r; end if;
  if t < new.fecha then raise exception 'Recepción bloqueada: título minero vencido desde %', t; end if;
  if new.pila_id is not null and not exists (select 1 from pilas where id = new.pila_id and acopio_id = new.acopio_id) then
    raise exception 'La pila no pertenece a este acopio'; end if;
  select codigo into cod from acopios where id = new.acopio_id;
  insert into contador_viajes(acopio_id, fecha, ultimo) values (new.acopio_id, new.fecha, 1)
    on conflict (acopio_id, fecha) do update set ultimo = contador_viajes.ultimo + 1
    returning ultimo into n;
  new.id := cod || '-' || to_char(new.fecha, 'YYYYMMDD') || '-' || lpad(n::text, 3, '0');
  return new;
end $$;
create trigger viajes_antes_insertar before insert on public.viajes for each row execute function public.antes_de_crear_viaje();

-- Evita mover un viaje a otro acopio o asignarle una pila ajena
create function public.antes_de_editar_viaje() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.acopio_id <> old.acopio_id or new.id <> old.id then raise exception 'No se puede cambiar el acopio ni el número del viaje'; end if;
  if new.pila_id is not null and not exists (select 1 from pilas where id = new.pila_id and acopio_id = new.acopio_id) then
    raise exception 'La pila no pertenece a este acopio'; end if;
  return new;
end $$;
create trigger viajes_antes_editar before update on public.viajes for each row execute function public.antes_de_editar_viaje();

-- ---------- 5. Laboratorio ----------
create table public.analisis_lab (
  viaje_id text primary key references public.viajes(id) on delete cascade,
  acopio_id uuid not null references public.acopios(id) on delete cascade,  -- se llena solo
  humedad numeric(5,2) not null,
  cenizas numeric(5,2) not null,
  volatiles numeric(5,2) not null,
  azufre numeric(5,2) not null,
  poder_calorifico integer,
  fsi numeric(4,1) not null,
  tipo_real text references public.tipos_carbon(id),
  castigo_pct numeric(5,2),
  semaforo text check (semaforo in ('V','A','R')),
  analista uuid default auth.uid(),
  creado_en timestamptz not null default now()
);

create function public.evaluar_analisis() returns trigger language plpgsql security definer set search_path = public as $$
declare s especificaciones; c numeric := 0; rg jsonb;
begin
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
  return new;
end $$;
create trigger analisis_evaluar before insert or update on public.analisis_lab for each row execute function public.evaluar_analisis();

-- ---------- 6. Borrar los datos de un acopio (para limpiar pruebas) ----------
create function public.borrar_datos_acopio(ac uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.puede(ac, array['admin']) then raise exception 'Solo el administrador del acopio puede borrar sus datos'; end if;
  delete from viajes where acopio_id = ac;
  delete from pesajes_bascula where acopio_id = ac;
  delete from contador_viajes where acopio_id = ac;
  delete from vehiculos where acopio_id = ac;
  delete from minas where acopio_id = ac;
  delete from proveedores where acopio_id = ac;
end $$;

-- ---------- 7. Permisos (seguridad por fila) ----------
do $$ declare t text; begin
  foreach t in array array['acopios','perfiles','tipos_carbon','especificaciones','configuracion','pilas','proveedores',
                           'minas','vehiculos','pesajes_bascula','contador_viajes','viajes','analisis_lab'] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- Acopios: cada usuario ve el suyo; solo el superadministrador crea, edita o suspende
create policy acopios_ver on public.acopios for select to authenticated using (public.es_super() or id = public.mi_acopio());
create policy acopios_super on public.acopios for all to authenticated using (public.es_super()) with check (public.es_super());

-- Perfiles: el administrador del acopio maneja los usuarios de su acopio (nunca superadmin)
create policy perfiles_ver on public.perfiles for select to authenticated
  using (id = auth.uid() or public.puede(acopio_id, array['admin','gerente']));
create policy perfiles_crear on public.perfiles for insert to authenticated
  with check (public.es_super() or (rol <> 'superadmin' and public.puede(acopio_id, array['admin'])));
create policy perfiles_editar on public.perfiles for update to authenticated
  using (public.es_super() or (rol <> 'superadmin' and public.puede(acopio_id, array['admin'])))
  with check (public.es_super() or (rol <> 'superadmin' and public.puede(acopio_id, array['admin'])));
create policy perfiles_borrar on public.perfiles for delete to authenticated using (public.es_super());

-- Catálogo general
create policy tipos_ver on public.tipos_carbon for select to authenticated using (true);
create policy tipos_super on public.tipos_carbon for all to authenticated using (public.es_super()) with check (public.es_super());

-- Fichas: todo el personal del acopio las ve; administrador y gerente las editan
do $$ declare t text; begin
  foreach t in array array['especificaciones','configuracion','pilas','proveedores','minas','vehiculos'] loop
    execute format('create policy %1$s_ver on public.%1$I for select to authenticated using (public.puede(acopio_id, array[''admin'',''gerente'',''bascula'',''laboratorio'',''patio'',''contabilidad'']))', t);
    execute format('create policy %1$s_editar on public.%1$I for all to authenticated using (public.puede(acopio_id, array[''admin'',''gerente''])) with check (public.puede(acopio_id, array[''admin'',''gerente'']))', t);
  end loop;
end $$;
create policy vehiculos_bascula on public.vehiculos for insert to authenticated with check (public.puede(acopio_id, array['bascula']));

-- Viajes
create policy viajes_ver on public.viajes for select to authenticated
  using (public.puede(acopio_id, array['admin','gerente','bascula','laboratorio','patio','contabilidad']));
create policy viajes_crear on public.viajes for insert to authenticated with check (public.puede(acopio_id, array['admin','bascula']));
create policy viajes_editar on public.viajes for update to authenticated
  using (public.puede(acopio_id, array['admin','bascula','patio'])) with check (public.puede(acopio_id, array['admin','bascula','patio']));
create policy viajes_borrar on public.viajes for delete to authenticated using (public.puede(acopio_id, array['admin']));

-- Laboratorio (el acopio del análisis lo pone el servidor a partir del viaje)
create policy lab_ver on public.analisis_lab for select to authenticated
  using (public.puede(acopio_id, array['admin','gerente','bascula','laboratorio','patio','contabilidad']));
create policy lab_crear on public.analisis_lab for insert to authenticated
  with check (public.puede((select v.acopio_id from public.viajes v where v.id = viaje_id), array['admin','laboratorio']));
create policy lab_editar on public.analisis_lab for update to authenticated
  using (public.puede(acopio_id, array['admin','laboratorio'])) with check (public.puede(acopio_id, array['admin','laboratorio']));
create policy lab_borrar on public.analisis_lab for delete to authenticated using (public.puede(acopio_id, array['admin']));

-- Pesajes crudos
create policy pesajes_ver on public.pesajes_bascula for select to authenticated using (public.puede(acopio_id, array['admin','gerente','bascula']));
create policy pesajes_crear on public.pesajes_bascula for insert to authenticated with check (public.puede(acopio_id, array['admin','bascula']));

-- ---------- 8. Tiempo real ----------
alter publication supabase_realtime add table public.viajes, public.analisis_lab;

-- ---------- 9. Almacenamiento: cada acopio en su propia carpeta (acopio_id/archivo) ----------
insert into storage.buckets (id, name, public) values ('evidencias', 'evidencias', false) on conflict (id) do nothing;
create policy evidencias_ver on storage.objects for select to authenticated
  using (bucket_id = 'evidencias' and (public.es_super() or (storage.foldername(name))[1] = public.mi_acopio()::text));
create policy evidencias_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'evidencias' and (storage.foldername(name))[1] = public.mi_acopio()::text
              and public.mi_rol() in ('admin','bascula','laboratorio','patio'));

-- ---------- 9b. Código automático y único por acopio ----------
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


-- ========== 9c. EMPRESAS CON VARIOS ACOPIOS (v2.2) ==========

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


-- ========== 9d. MARCA DE LA EMPRESA (v2.3) ==========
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


-- ---------- 10. Restaurar superadministradores ----------
insert into public.perfiles (id, nombre, email, rol)
  select id, nombre, email, 'superadmin' from _super on conflict (id) do nothing;

select 'Listo. Superadministradores: ' || count(*) as resultado from public.perfiles where rol = 'superadmin';
