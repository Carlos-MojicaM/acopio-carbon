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
-- 4. Trazabilidad "primero en entrar, primero en salir" (decisión de Carlos,
--    11-12-2026): cada salida nueva toma el carbón de los viajes más viejos
--    que quedan en la pila a esa hora. Antes era proporcional (un poquito de
--    cada viaje), lo que guardaba cientos de filas por salida y hacía crecer
--    mucho la base. Las salidas ya registradas no cambian.
-- 5. Un horno no se carga dos veces a la misma hora (evita cargues duplicados,
--    p. ej. dos personas registrando el mismo cargue a la vez).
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

-- ---------- 4. Primero en entrar, primero en salir ----------
create or replace function public.repartir_salida() returns trigger language plpgsql security definer set search_path = public as $$
declare tot bigint; falta bigint := new.kg; r record; k bigint;
begin
  -- Carbón disponible en la pila a la hora de la salida: viajes descargados hasta esa hora, menos lo que ya salió de cada uno
  select coalesce(sum(d.disp), 0) into tot from (
    select v.peso_neto_kg - coalesce((select sum(o.kg) from salidas_origen o where o.viaje_id = v.id), 0) as disp
    from viajes v where v.pila_id = new.pila_id and v.peso_neto_kg is not null and v.hora_entrada <= new.fecha) d
  where d.disp > 0;
  if tot < new.kg then
    raise exception 'La pila solo tiene % t disponibles a esa hora', round(tot / 1000.0, 1);
  end if;
  for r in
    select d.id, d.disp from (
      select v.id, v.hora_entrada, v.peso_neto_kg - coalesce((select sum(o.kg) from salidas_origen o where o.viaje_id = v.id), 0) as disp
      from viajes v where v.pila_id = new.pila_id and v.peso_neto_kg is not null and v.hora_entrada <= new.fecha) d
    where d.disp > 0
    order by d.hora_entrada, d.id                      -- el más viejo primero
  loop
    exit when falta <= 0;
    k := least(r.disp, falta);
    insert into salidas_origen(salida_id, viaje_id, kg) values (new.id, r.id, k);
    falta := falta - k;
  end loop;
  if new.cargue_id is not null then
    update cargues_horno set carbon_kg = carbon_kg where id = new.cargue_id;   -- recalcula carbon_kg
  end if;
  return null;
end $$;

-- ---------- 5. Un horno no se carga dos veces a la misma hora ----------
do $$ begin
  create unique index if not exists cargues_horno_hora_unica on public.cargues_horno(horno_id, inicio);
exception when unique_violation then
  raise notice 'Ya hay cargues repetidos (mismo horno y misma hora): revísalos; el resto del script quedó aplicado';
end $$;
