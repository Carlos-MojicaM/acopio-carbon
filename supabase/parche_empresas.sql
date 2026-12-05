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

select 'Listo: empresas activadas. Empresas: ' || (select count(*) from public.empresas) || ' · Acopios: ' || (select count(*) from public.acopios) as resultado;
