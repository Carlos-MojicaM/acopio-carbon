-- =====================================================================
-- ACOPIO DE CARBÓN · Esquema de base de datos para Supabase
-- Versión 1 · 04-12-2026
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar todo → Run.
-- Se puede ejecutar una sola vez en un proyecto nuevo.
-- =====================================================================

-- ---------- 1. Perfiles de usuario y roles ----------
create table public.perfiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nombre text not null,
  rol text not null check (rol in ('admin','gerente','bascula','laboratorio','patio','contabilidad','proveedor')),
  proveedor_id uuid,            -- solo para usuarios con rol proveedor
  activo boolean not null default true,
  creado_en timestamptz not null default now()
);

-- Devuelve el rol del usuario conectado (se usa en los permisos)
create or replace function public.mi_rol() returns text
language sql stable security definer set search_path = public as $$
  select rol from public.perfiles where id = auth.uid() and activo
$$;

create or replace function public.mi_proveedor() returns uuid
language sql stable security definer set search_path = public as $$
  select proveedor_id from public.perfiles where id = auth.uid() and activo
$$;

-- ---------- 2. Fichas maestras ----------
create table public.tipos_carbon (
  id text primary key,                       -- BV, MV, AV, TE
  nombre text not null,
  precio_ton numeric(14,2) not null,         -- COP por tonelada
  humedad_max numeric(5,2) not null,
  cenizas_max numeric(5,2) not null,
  azufre_max numeric(5,2) not null,
  fsi_min numeric(4,1) not null default 0,
  volatiles_min numeric(5,2) not null,
  volatiles_max numeric(5,2) not null,
  activo boolean not null default true
);

create table public.proveedores (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  nit text not null unique,                  -- NIT o cédula
  rucom text not null,
  rucom_vence date not null,
  telefono text,
  email text,
  activo boolean not null default true,
  creado_en timestamptz not null default now()
);

alter table public.perfiles
  add constraint perfiles_proveedor_fk foreign key (proveedor_id) references public.proveedores(id);

create table public.minas (
  id uuid primary key default gen_random_uuid(),
  proveedor_id uuid not null references public.proveedores(id),
  nombre text not null,
  titulo text not null,                      -- número del título minero
  municipio text not null,
  departamento text,
  titulo_vence date not null,
  tipos text[] not null default '{}',        -- tipos que produce
  tipo_defecto text references public.tipos_carbon(id),
  activo boolean not null default true
);

create table public.vehiculos (
  placa text primary key check (placa ~ '^[A-Z0-9]{5,7}$'),
  proveedor_id uuid not null references public.proveedores(id),
  mina_id uuid references public.minas(id),  -- mina habitual
  clase text not null default 'Doble troque',
  tara_kg integer not null check (tara_kg > 1000),
  activo boolean not null default true
);

create table public.pilas (
  id text primary key,                       -- P1, P2...
  nombre text not null,
  tipo_id text references public.tipos_carbon(id),
  capacidad_t numeric(12,1) not null
);

create table public.configuracion (
  clave text primary key,
  valor jsonb not null
);

-- ---------- 3. Pesajes crudos que envía el agente de la báscula ----------
create table public.pesajes_bascula (
  id bigint generated always as identity primary key,
  origen text not null default 'simulado' check (origen in ('simulado','bascula','manual')),
  ticket_externo text,                       -- número del ticket en el software de la báscula
  placa text,
  tipo text not null check (tipo in ('entrada','salida')),
  peso_kg integer not null check (peso_kg >= 0),
  estable boolean not null default true,
  capturado_en timestamptz not null default now(),
  viaje_id text,
  datos jsonb                                -- registro original completo, para auditoría
);

-- ---------- 4. Viajes ----------
create table public.contador_viajes (
  fecha date primary key,
  ultimo integer not null default 0
);

create table public.viajes (
  id text primary key,                       -- V-AAAAMMDD-NNN (se genera solo)
  fecha date not null default (now() at time zone 'America/Bogota')::date,
  hora_entrada timestamptz not null default now(),
  placa text not null references public.vehiculos(placa),
  proveedor_id uuid not null references public.proveedores(id),
  mina_id uuid not null references public.minas(id),
  tipo_declarado text not null references public.tipos_carbon(id),
  peso_entrada_kg integer not null check (peso_entrada_kg > 0),
  peso_salida_kg integer check (peso_salida_kg > 0),
  hora_salida timestamptz,
  peso_neto_kg integer generated always as (peso_entrada_kg - peso_salida_kg) stored,
  certificado_origen text,
  pila_id text references public.pilas(id),
  foto_path text,                            -- ruta en el almacenamiento "evidencias"
  origen_pesaje text not null default 'simulado' check (origen_pesaje in ('simulado','bascula','manual')),
  creado_por uuid default auth.uid(),
  constraint salida_menor_entrada check (peso_salida_kg is null or peso_salida_kg < peso_entrada_kg)
);
create index viajes_fecha_idx on public.viajes(fecha);
create index viajes_proveedor_idx on public.viajes(proveedor_id, fecha);

-- Genera el número del viaje y bloquea documentos vencidos
create or replace function public.antes_de_crear_viaje() returns trigger
language plpgsql security definer set search_path = public as $$
declare n integer; r date; t date;
begin
  select rucom_vence into r from proveedores where id = new.proveedor_id;
  select titulo_vence into t from minas where id = new.mina_id and proveedor_id = new.proveedor_id;
  if t is null then raise exception 'La mina no pertenece a ese proveedor'; end if;
  if r < new.fecha then raise exception 'Recepción bloqueada: RUCOM vencido desde %', r; end if;
  if t < new.fecha then raise exception 'Recepción bloqueada: título minero vencido desde %', t; end if;
  if new.id is null then
    insert into contador_viajes(fecha, ultimo) values (new.fecha, 1)
      on conflict (fecha) do update set ultimo = contador_viajes.ultimo + 1
      returning ultimo into n;
    new.id := 'V-' || to_char(new.fecha, 'YYYYMMDD') || '-' || lpad(n::text, 3, '0');
  end if;
  return new;
end $$;

create trigger viajes_antes_insertar before insert on public.viajes
  for each row execute function public.antes_de_crear_viaje();

-- ---------- 5. Laboratorio ----------
create table public.analisis_lab (
  viaje_id text primary key references public.viajes(id) on delete cascade,
  humedad numeric(5,2) not null,
  cenizas numeric(5,2) not null,
  volatiles numeric(5,2) not null,
  azufre numeric(5,2) not null,
  poder_calorifico integer,                  -- kcal/kg
  fsi numeric(4,1) not null,
  tipo_real text references public.tipos_carbon(id),   -- se calcula solo
  castigo_pct numeric(5,2),                  -- se calcula solo (100 = rechazo)
  semaforo text check (semaforo in ('V','A','R')),     -- se calcula solo
  analista uuid default auth.uid(),
  creado_en timestamptz not null default now()
);

-- Clasifica el carbón y calcula castigo y semáforo con las reglas de configuración
create or replace function public.evaluar_analisis() returns trigger
language plpgsql security definer set search_path = public as $$
declare s tipos_carbon; c numeric := 0; rg jsonb;
begin
  select valor into rg from configuracion where clave = 'reglas_calidad';
  new.tipo_real := case
    when new.fsi < 3 then 'TE'
    when new.volatiles < 22 then 'BV'
    when new.volatiles < 31 then 'MV'
    else 'AV' end;
  select * into s from tipos_carbon where id = new.tipo_real;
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

create trigger analisis_evaluar before insert or update on public.analisis_lab
  for each row execute function public.evaluar_analisis();

-- ---------- 6. Vistas para el dashboard y los pagos ----------
create view public.v_viajes with (security_invoker = true) as
select v.*, p.nombre as proveedor, p.nit, m.nombre as mina, m.titulo, m.municipio,
       a.humedad, a.cenizas, a.volatiles, a.azufre, a.poder_calorifico, a.fsi,
       a.tipo_real, a.castigo_pct, a.semaforo,
       case when a.viaje_id is not null and v.peso_salida_kg is not null
            then round(v.peso_neto_kg / 1000.0 * t.precio_ton, 0) end as valor_bruto,
       case when a.viaje_id is not null and v.peso_salida_kg is not null
            then round(v.peso_neto_kg / 1000.0 * t.precio_ton * (1 - a.castigo_pct / 100), 0) end as valor_a_pagar,
       case when a.semaforo = 'R' then 'Rechazado'
            when v.peso_salida_kg is null then 'Falta pesaje de salida'
            when a.viaje_id is null then 'Falta laboratorio'
            when v.pila_id is null then 'Falta asignar pila'
            else 'Completo' end as estado
from public.viajes v
join public.proveedores p on p.id = v.proveedor_id
join public.minas m on m.id = v.mina_id
left join public.analisis_lab a on a.viaje_id = v.id
left join public.tipos_carbon t on t.id = a.tipo_real;

create view public.v_resumen_diario with (security_invoker = true) as
select fecha,
       count(*) as viajes,
       round(coalesce(sum(peso_neto_kg) filter (where peso_salida_kg is not null), 0) / 1000.0, 1) as toneladas,
       count(*) filter (where semaforo = 'R') as rechazados,
       count(*) filter (where estado not in ('Completo','Rechazado')) as en_proceso
from public.v_viajes group by fecha;

-- ---------- 7. Permisos (seguridad por fila) ----------
alter table public.perfiles enable row level security;
alter table public.tipos_carbon enable row level security;
alter table public.proveedores enable row level security;
alter table public.minas enable row level security;
alter table public.vehiculos enable row level security;
alter table public.pilas enable row level security;
alter table public.configuracion enable row level security;
alter table public.pesajes_bascula enable row level security;
alter table public.contador_viajes enable row level security;
alter table public.viajes enable row level security;
alter table public.analisis_lab enable row level security;

-- Cada usuario ve su perfil; admin y gerente ven todos
create policy perfiles_ver on public.perfiles for select to authenticated
  using (id = auth.uid() or public.mi_rol() in ('admin','gerente'));
create policy perfiles_admin on public.perfiles for all to authenticated
  using (public.mi_rol() = 'admin') with check (public.mi_rol() = 'admin');

-- Fichas maestras: el personal las ve; admin y gerente las editan
do $$ declare t text; begin
  foreach t in array array['tipos_carbon','proveedores','minas','vehiculos','pilas','configuracion'] loop
    execute format('create policy %1$s_ver on public.%1$s for select to authenticated using (public.mi_rol() is not null and public.mi_rol() <> ''proveedor'')', t);
    execute format('create policy %1$s_editar on public.%1$s for all to authenticated using (public.mi_rol() in (''admin'',''gerente'')) with check (public.mi_rol() in (''admin'',''gerente''))', t);
  end loop;
end $$;
-- La báscula puede registrar vehículos nuevos
create policy vehiculos_bascula on public.vehiculos for insert to authenticated
  with check (public.mi_rol() = 'bascula');
-- El proveedor ve sus propios datos
create policy proveedores_propio on public.proveedores for select to authenticated using (id = public.mi_proveedor());
create policy minas_propio on public.minas for select to authenticated using (proveedor_id = public.mi_proveedor());
create policy vehiculos_propio on public.vehiculos for select to authenticated using (proveedor_id = public.mi_proveedor());

-- Viajes
create policy viajes_ver on public.viajes for select to authenticated
  using ((public.mi_rol() is not null and public.mi_rol() <> 'proveedor') or proveedor_id = public.mi_proveedor());
create policy viajes_crear on public.viajes for insert to authenticated
  with check (public.mi_rol() in ('admin','bascula'));
create policy viajes_actualizar on public.viajes for update to authenticated
  using (public.mi_rol() in ('admin','bascula','patio')) with check (public.mi_rol() in ('admin','bascula','patio'));

-- Laboratorio
create policy lab_ver on public.analisis_lab for select to authenticated
  using ((public.mi_rol() is not null and public.mi_rol() <> 'proveedor')
         or exists (select 1 from public.viajes v where v.id = viaje_id and v.proveedor_id = public.mi_proveedor()));
create policy lab_escribir on public.analisis_lab for all to authenticated
  using (public.mi_rol() in ('admin','laboratorio')) with check (public.mi_rol() in ('admin','laboratorio'));

-- Pesajes crudos: los escribe el agente con la clave secreta; el personal los consulta
create policy pesajes_ver on public.pesajes_bascula for select to authenticated
  using (public.mi_rol() in ('admin','gerente','bascula'));
create policy pesajes_manual on public.pesajes_bascula for insert to authenticated
  with check (public.mi_rol() in ('admin','bascula'));

-- ---------- 8. Tiempo real para el dashboard ----------
alter publication supabase_realtime add table public.viajes, public.analisis_lab, public.pesajes_bascula;

-- ---------- 9. Almacenamiento privado de fotos y documentos ----------
insert into storage.buckets (id, name, public) values ('evidencias', 'evidencias', false)
  on conflict (id) do nothing;
create policy evidencias_ver on storage.objects for select to authenticated
  using (bucket_id = 'evidencias' and public.mi_rol() is not null and public.mi_rol() <> 'proveedor');
create policy evidencias_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'evidencias' and public.mi_rol() in ('admin','bascula','laboratorio','patio'));

-- ---------- 10. Datos iniciales (valores de prueba: ajústalos) ----------
insert into public.tipos_carbon (id, nombre, precio_ton, humedad_max, cenizas_max, azufre_max, fsi_min, volatiles_min, volatiles_max) values
  ('BV','Coquizable bajo volátil', 720000, 8, 9, 0.9, 7, 16, 22),
  ('MV','Coquizable medio volátil', 650000, 8, 10, 1.0, 6, 22, 31),
  ('AV','Coquizable alto volátil', 560000, 9, 11, 1.1, 4, 31, 38),
  ('TE','Térmico (no coquizable)', 330000, 12, 15, 1.5, 0, 30, 45);

insert into public.pilas (id, nombre, tipo_id, capacidad_t) values
  ('P1','Pila 1 · Bajo volátil','BV',6000),
  ('P2','Pila 2 · Medio volátil','MV',9000),
  ('P3','Pila 3 · Alto volátil','AV',7000),
  ('P4','Pila 4 · Térmico y rechazos','TE',4000);

insert into public.configuracion (clave, valor) values
  ('meta_diaria_t', '1400'),
  ('reglas_calidad', '{"castigo_humedad_por_punto":1,"castigo_cenizas_por_punto":2,"castigo_azufre_por_decima":2,"castigo_fsi_por_punto":3,"castigo_maximo":40,"rechazo_cenizas_sobre_max":5,"rechazo_azufre_sobre_max":0.6}'),
  ('whatsapp_gerente', '""');

-- Fin del script
