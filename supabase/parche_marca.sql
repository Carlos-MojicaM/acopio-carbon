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

select 'Listo: marca de empresa activada' as resultado;
