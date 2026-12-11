-- =====================================================================
-- Acopio de Carbón · v2.9 (PROPUESTA de las pruebas del día 3, 11-12-2026)
-- Correr UNA vez en Supabase → SQL Editor, después de v2.8. Es repetible.
--
-- Horas coherentes en los hornos:
-- 1. El carbón que entra a un cargue no puede tener una hora anterior a la
--    hora de cargue (antes se podía, y el origen se calculaba con la pila de
--    otra hora).
-- 2. Un cargue no se puede deshornar antes del último carbón que se le
--    agregó, y su hora de cargue no se puede mover después de ese carbón.
-- 3. Índice de viajes por pila (rapidez con muchos datos).
-- =====================================================================

create or replace function public.salida_despues_del_cargue() returns trigger language plpgsql security definer set search_path = public as $$
declare ini timestamptz;
begin
  if new.destino <> 'horno' or new.cargue_id is null then return new; end if;
  select inicio into ini from cargues_horno where id = new.cargue_id;
  if ini is not null and new.fecha < ini then
    raise exception 'La salida (%) no puede ser antes de la hora de cargue (%)',
      to_char(new.fecha at time zone 'America/Bogota', 'DD/MM HH24:MI'), to_char(ini at time zone 'America/Bogota', 'DD/MM HH24:MI');
  end if;
  return new;
end $$;
drop trigger if exists salidas_hora_cargue on public.salidas_pila;
create trigger salidas_hora_cargue before insert on public.salidas_pila for each row execute function public.salida_despues_del_cargue();

create or replace function public.cargue_horas_coherentes() returns trigger language plpgsql security definer set search_path = public as $$
declare primero timestamptz; ultimo timestamptz;
begin
  select min(fecha), max(fecha) into primero, ultimo from salidas_pila where cargue_id = new.id;
  if new.fin is not null and new.fin is distinct from old.fin and ultimo is not null and new.fin <= ultimo then
    raise exception 'El deshorne (%) debe ser después del último carbón agregado (%)',
      to_char(new.fin at time zone 'America/Bogota', 'DD/MM HH24:MI'), to_char(ultimo at time zone 'America/Bogota', 'DD/MM HH24:MI');
  end if;
  if new.inicio is distinct from old.inicio and primero is not null and new.inicio > primero then
    raise exception 'La hora de cargue no puede quedar después del primer carbón cargado (%)', to_char(primero at time zone 'America/Bogota', 'DD/MM HH24:MI');
  end if;
  return new;
end $$;
drop trigger if exists cargues_horas on public.cargues_horno;
create trigger cargues_horas before update on public.cargues_horno for each row execute function public.cargue_horas_coherentes();

-- ---------- 3. Índice para pilas grandes ----------
-- El saldo de cada pila y el reparto de cada salida buscan los viajes por pila; sin índice
-- la base recorre todos los viajes del acopio en cada salida.
create index if not exists viajes_pila_idx on public.viajes (pila_id);
