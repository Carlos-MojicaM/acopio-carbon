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

select 'Listo: código automático activado' as resultado;
