-- v2.13 · El acceso de proveedor queda fijo. Repetible. Va después de v2.12.
-- Decisión de Carlos (20-12-2026): un usuario creado como Proveedor no se puede cambiar a otro rol, y ningún usuario
-- del acopio o de la empresa se puede volver Proveedor cambiándole el rol: el proveedor se crea con su propio formulario.
-- Además se guarda el celular del proveedor (para el ingreso con código por WhatsApp o SMS).

alter table public.perfiles add column if not exists telefono text;
alter table public.perfiles drop constraint if exists perfiles_telefono;
alter table public.perfiles add constraint perfiles_telefono check (telefono is null or telefono ~ '^\+[0-9]{11,15}$');

create or replace function public.perfil_rol_proveedor_fijo() returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- Desde el editor SQL (sin sesión) el soporte sí puede corregir un usuario mal creado
  if auth.uid() is not null and (old.rol = 'minero') <> (new.rol = 'minero') then
    raise exception 'El rol Proveedor no se cambia: desactiva este usuario y crea el acceso correcto';
  end if;
  return new;
end $$;
drop trigger if exists perfiles_rol_proveedor_fijo on public.perfiles;
create trigger perfiles_rol_proveedor_fijo before update of rol on public.perfiles for each row execute function public.perfil_rol_proveedor_fijo();
