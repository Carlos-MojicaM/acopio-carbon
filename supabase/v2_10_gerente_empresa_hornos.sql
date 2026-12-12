-- v2.10 (12-12-2026, decisión de Carlos): el GERENTE DE LA EMPRESA solo CONSULTA los hornos.
-- No puede crear cargues, agregar carbón, deshornar, corregir ni anular salidas a horno. Puede ver todo como antes.
-- Repetible. Correr en Supabase (SQL Editor) después de v2.9. No borra datos.
create or replace function public.hornos_solo_consulta_gerente_empresa() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.mi_rol() = 'gerente_empresa' then
    if tg_table_name = 'cargues_horno' then
      raise exception 'El gerente de la empresa solo puede consultar los hornos';
    elsif tg_op = 'DELETE' then
      if old.cargue_id is not null then raise exception 'El gerente de la empresa solo puede consultar los hornos'; end if;
    elsif new.cargue_id is not null or (tg_op = 'UPDATE' and old.cargue_id is not null) then
      raise exception 'El gerente de la empresa solo puede consultar los hornos';
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

drop trigger if exists hornos_gerente_empresa on public.cargues_horno;
create trigger hornos_gerente_empresa before insert or update or delete on public.cargues_horno
  for each row execute function public.hornos_solo_consulta_gerente_empresa();
drop trigger if exists hornos_gerente_empresa on public.salidas_pila;
create trigger hornos_gerente_empresa before insert or update or delete on public.salidas_pila
  for each row execute function public.hornos_solo_consulta_gerente_empresa();
