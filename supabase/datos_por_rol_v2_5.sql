-- =====================================================================
-- Acopio de Carbón · v2.5 · Datos por rol
-- Cada rol puede llenar y corregir SOLO los datos que le corresponden.
-- No borra datos. Se puede correr más de una vez.
-- Requiere haber corrido antes actualizar_a_v2_4.sql.
--
--   Proveedores y minas ........ administrador, gerente, contabilidad
--   Vehículos .................. administrador, gerente, báscula
--   Límites de calidad ......... administrador, gerente, laboratorio
--   Precio por tonelada ........ administrador, gerente
--   Reglas de castigo .......... administrador, gerente, laboratorio
--   Pilas del patio ............ administrador, gerente, patio
--   Meta diaria ................ administrador, gerente
--   Todo el personal del acopio sigue pudiendo VER las fichas.
-- =====================================================================
begin;

-- 1. Quitar las reglas de edición anteriores (solo administrador y gerente)
drop policy if exists proveedores_editar      on public.proveedores;
drop policy if exists minas_editar            on public.minas;
drop policy if exists vehiculos_editar        on public.vehiculos;
drop policy if exists vehiculos_bascula       on public.vehiculos;
drop policy if exists pilas_editar            on public.pilas;
drop policy if exists especificaciones_editar on public.especificaciones;
drop policy if exists configuracion_editar    on public.configuracion;

-- 2. Reglas nuevas por rol
create policy proveedores_editar on public.proveedores for all to authenticated
  using      (public.puede(acopio_id, array['admin','gerente','contabilidad']))
  with check (public.puede(acopio_id, array['admin','gerente','contabilidad']));

create policy minas_editar on public.minas for all to authenticated
  using      (public.puede(acopio_id, array['admin','gerente','contabilidad']))
  with check (public.puede(acopio_id, array['admin','gerente','contabilidad']));

create policy vehiculos_editar on public.vehiculos for all to authenticated
  using      (public.puede(acopio_id, array['admin','gerente','bascula']))
  with check (public.puede(acopio_id, array['admin','gerente','bascula']));

create policy pilas_editar on public.pilas for all to authenticated
  using      (public.puede(acopio_id, array['admin','gerente','patio']))
  with check (public.puede(acopio_id, array['admin','gerente','patio']));

create policy especificaciones_editar on public.especificaciones for all to authenticated
  using      (public.puede(acopio_id, array['admin','gerente','laboratorio']))
  with check (public.puede(acopio_id, array['admin','gerente','laboratorio']));

create policy configuracion_editar on public.configuracion for all to authenticated
  using      (public.puede(acopio_id, array['admin','gerente'])
              or (clave = 'reglas_calidad' and public.puede(acopio_id, array['laboratorio'])))
  with check (public.puede(acopio_id, array['admin','gerente'])
              or (clave = 'reglas_calidad' and public.puede(acopio_id, array['laboratorio'])));

-- 3. El laboratorio cambia límites de calidad, pero NO el precio
create or replace function public.proteger_precio() returns trigger
language plpgsql set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;            -- scripts del dueño (SQL Editor)
  if (tg_op = 'INSERT' or new.precio_ton is distinct from old.precio_ton)
     and not public.puede(new.acopio_id, array['admin','gerente']) then
    raise exception 'Solo el administrador o el gerente pueden cambiar el precio por tonelada';
  end if;
  return new;
end $$;

drop trigger if exists proteger_precio on public.especificaciones;
create trigger proteger_precio before insert or update on public.especificaciones
  for each row execute function public.proteger_precio();

commit;

-- Comprobación: debe listar 6 reglas "_editar" y ninguna "vehiculos_bascula"
select tablename, policyname from pg_policies
 where schemaname = 'public' and policyname like '%_editar'
   and tablename in ('proveedores','minas','vehiculos','pilas','especificaciones','configuracion')
 order by tablename;
