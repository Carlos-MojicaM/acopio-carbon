-- v2.15 · Plantilla Grafito (base grafito y carbón de la evaluación de diseño). Repetible. Va después de v2.14.
-- Decisión de Carlos (20-12-2026): "Grafito oscuro para todos": queda como plantilla por defecto y se aplica a todas las empresas.
-- Cada empresa puede volver a Oscura, Gris o Clara en Datos > Marca.
alter table public.empresas drop constraint if exists empresas_tema_check;
alter table public.empresas add constraint empresas_tema_check check (tema in ('grafito','oscura','gris','clara'));
alter table public.empresas alter column tema set default 'grafito';
update public.empresas set tema = 'grafito' where tema is distinct from 'grafito';

create or replace function public.actualizar_marca_empresa(emp uuid, p_logo text, p_tema text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (public.es_super()
          or (emp = public.mi_empresa() and public.mi_rol() = 'admin_empresa')
          or (emp = public.mi_empresa() and public.mi_rol() = 'admin' and (select count(*) from acopios where empresa_id = emp) = 1)) then
    raise exception 'Solo el administrador de la empresa puede cambiar el logo y el tema';
  end if;
  update empresas set logo = p_logo, tema = coalesce(p_tema, 'grafito') where id = emp;
end $$;
