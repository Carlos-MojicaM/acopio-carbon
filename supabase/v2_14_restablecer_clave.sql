-- v2.14 · El administrador asigna una contraseña nueva a quien la olvidó. Repetible. Va después de v2.13.
-- Evaluación de diseño (20-12-2026): "Incorporar recuperación de contraseña". El enlace por correo depende del servicio de correo
-- de Supabase; esta función es el camino que siempre funciona: el administrador la asigna desde Usuarios y se la entrega a la persona.
-- Quién puede:  superadministrador → cualquiera menos otro superadministrador;
--               administrador de la empresa → usuarios de su empresa y de sus acopios (incluidos proveedores);
--               administrador del acopio → usuarios de su acopio, menos proveedores.
-- Nadie se cambia la suya por aquí (para eso está "Mi cuenta"). Mínimo 8 caracteres.

create extension if not exists pgcrypto with schema extensions;

create or replace function public.restablecer_clave(p_usuario uuid, p_clave text) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare yo perfiles; el perfiles; emp_el uuid;
begin
  select * into yo from perfiles where id = auth.uid() and activo;
  if yo.id is null then raise exception 'Sin permiso'; end if;
  if p_usuario = yo.id then raise exception 'Tu propia contraseña se cambia en "Mi cuenta"'; end if;
  if length(coalesce(p_clave, '')) < 8 then raise exception 'La contraseña debe tener al menos 8 caracteres'; end if;
  select * into el from perfiles where id = p_usuario;
  if el.id is null then raise exception 'Usuario no encontrado'; end if;
  if el.rol = 'superadmin' then raise exception 'La contraseña de un superadministrador no se cambia por aquí'; end if;
  emp_el := coalesce(el.empresa_id, (select empresa_id from acopios where id = el.acopio_id));
  if not (
       yo.rol = 'superadmin'
    or (yo.rol = 'admin_empresa' and emp_el = yo.empresa_id)
    or (yo.rol = 'admin' and el.acopio_id = yo.acopio_id and el.rol <> 'minero')
  ) then raise exception 'Sin permiso para cambiar la contraseña de este usuario'; end if;
  update auth.users set encrypted_password = extensions.crypt(p_clave, extensions.gen_salt('bf')), updated_at = now() where id = p_usuario;
  if not found then raise exception 'Usuario no encontrado en el sistema de acceso'; end if;
end $$;

revoke all on function public.restablecer_clave(uuid, text) from public, anon;
grant execute on function public.restablecer_clave(uuid, text) to authenticated;
