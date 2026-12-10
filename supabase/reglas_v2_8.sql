-- =====================================================================
-- Acopio de Carbón · v2.8 · Decisiones de Carlos del 10-12-2026
-- Correr UNA vez en Supabase → SQL Editor, después de v2.7. Es repetible.
--
-- 1. Un camión que ya está adentro (entrada sin pesaje de salida) no puede
--    volver a entrar hasta registrar su salida.
-- 2. Un horno no se puede cargar por encima de su capacidad.
-- 3. El castigo y el precio de un análisis usan las reglas y especificaciones
--    del día en que se analizó el viaje, también si después se corrige.
-- 4. Los hornos (crear, cambiar, borrar) solo los maneja el Administrador
--    del acopio (jefe de planta). Patio sigue cargando y deshornando.
-- Desde el SQL Editor (sin usuario) las reglas 1 y 2 no se aplican, para no
-- estorbar los scripts de datos.
-- =====================================================================

-- ---------- 1. Camión que ya está adentro ----------
create or replace function public.camion_ya_adentro() returns trigger language plpgsql security definer set search_path = public as $$
declare v viajes;
begin
  if auth.uid() is null or new.peso_salida_kg is not null then return new; end if;
  select * into v from viajes
   where acopio_id = new.acopio_id and upper(placa) = upper(new.placa) and peso_salida_kg is null
   order by hora_entrada desc limit 1;
  if v.id is not null then
    raise exception 'El vehículo % ya está adentro (viaje %, entró el %): registra primero su pesaje de salida',
      new.placa, v.id, to_char(v.hora_entrada at time zone 'America/Bogota', 'DD/MM HH24:MI');
  end if;
  return new;
end $$;
drop trigger if exists viajes_camion_adentro on public.viajes;
create trigger viajes_camion_adentro before insert on public.viajes for each row execute function public.camion_ya_adentro();

-- ---------- 2. Capacidad del horno ----------
create or replace function public.salida_cabe_en_horno() returns trigger language plpgsql security definer set search_path = public as $$
declare c cargues_horno; cap numeric; nombre text;
begin
  if new.destino <> 'horno' or new.cargue_id is null or auth.uid() is null then return new; end if;
  select * into c from cargues_horno where id = new.cargue_id for update;          -- en fila: dos cargues a la vez no se pasan
  select h.capacidad_t, h.nombre into cap, nombre from hornos h where h.id = c.horno_id;
  if cap is not null and c.carbon_kg + new.kg > cap * 1000 then
    raise exception '% tiene capacidad de % t: ya lleva % t y con esta salida quedaría en % t',
      nombre, cap, round(c.carbon_kg / 1000.0, 1), round((c.carbon_kg + new.kg) / 1000.0, 1);
  end if;
  return new;
end $$;
drop trigger if exists salidas_capacidad_horno on public.salidas_pila;
create trigger salidas_capacidad_horno before insert on public.salidas_pila for each row execute function public.salida_cabe_en_horno();

-- ---------- 3. Reglas del día del análisis ----------
alter table public.analisis_lab add column if not exists reglas_usadas jsonb;
alter table public.analisis_lab add column if not exists specs_usadas jsonb;

create or replace function public.specs_del_acopio(ac uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(tipo_id, jsonb_build_object('humedad_max', humedad_max, 'cenizas_max', cenizas_max,
           'azufre_max', azufre_max, 'fsi_min', fsi_min, 'precio_ton', precio_ton)), '{}'::jsonb)
  from especificaciones where acopio_id = ac
$$;

create or replace function public.evaluar_analisis() returns trigger language plpgsql security definer set search_path = public as $$
declare s jsonb; sp jsonb; rg jsonb; c numeric := 0;
begin
  if exists (select 1 from viajes where id = new.viaje_id and liquidacion_id is not null) then
    raise exception 'El viaje % ya está liquidado: su análisis no se puede cambiar', new.viaje_id;
  end if;
  select acopio_id into new.acopio_id from viajes where id = new.viaje_id;
  -- Reglas y especificaciones: las del día en que se hizo el análisis (se guardan con él)
  if tg_op = 'UPDATE' and old.reglas_usadas is not null and old.specs_usadas is not null then
    rg := old.reglas_usadas; sp := old.specs_usadas;
  else
    select valor into rg from configuracion where acopio_id = new.acopio_id and clave = 'reglas_calidad';
    sp := public.specs_del_acopio(new.acopio_id);
  end if;
  new.reglas_usadas := rg; new.specs_usadas := sp;
  new.tipo_real := case when new.fsi < 3 then 'TE' when new.volatiles < 22 then 'BV' when new.volatiles < 31 then 'MV' else 'AV' end;
  s := sp -> new.tipo_real;
  if new.humedad > (s->>'humedad_max')::numeric then c := c + (new.humedad - (s->>'humedad_max')::numeric) * (rg->>'castigo_humedad_por_punto')::numeric; end if;
  if new.cenizas > (s->>'cenizas_max')::numeric then c := c + (new.cenizas - (s->>'cenizas_max')::numeric) * (rg->>'castigo_cenizas_por_punto')::numeric; end if;
  if new.azufre > (s->>'azufre_max')::numeric then c := c + (new.azufre - (s->>'azufre_max')::numeric) * 10 * (rg->>'castigo_azufre_por_decima')::numeric; end if;
  if coalesce((s->>'fsi_min')::numeric, 0) > 0 and new.fsi < (s->>'fsi_min')::numeric then c := c + ((s->>'fsi_min')::numeric - new.fsi) * (rg->>'castigo_fsi_por_punto')::numeric; end if;
  c := least(c, (rg->>'castigo_maximo')::numeric);
  if new.cenizas > (s->>'cenizas_max')::numeric + (rg->>'rechazo_cenizas_sobre_max')::numeric
     or new.azufre > (s->>'azufre_max')::numeric + (rg->>'rechazo_azufre_sobre_max')::numeric then
    new.castigo_pct := 100; new.semaforo := 'R';
  else
    new.castigo_pct := round(c, 2); new.semaforo := case when c > 0 then 'A' else 'V' end;
  end if;
  -- Precio: el del día del análisis. Si se corrige sin cambiar de tipo, se conserva el original.
  if tg_op = 'UPDATE' and old.precio_ton is not null and new.tipo_real = old.tipo_real then
    new.precio_ton := old.precio_ton;
  else
    new.precio_ton := (s->>'precio_ton')::numeric;
  end if;
  return new;
end $$;

-- Análisis anteriores a v2.8: se les guardan las reglas y especificaciones vigentes hoy,
-- con el precio que ya tenían congelado. (Sin pasar por la regla de arriba.)
alter table public.analisis_lab disable trigger analisis_evaluar;
update public.analisis_lab a set
  reglas_usadas = (select valor from public.configuracion where acopio_id = a.acopio_id and clave = 'reglas_calidad'),
  specs_usadas = jsonb_set(public.specs_del_acopio(a.acopio_id), array[a.tipo_real, 'precio_ton'], to_jsonb(a.precio_ton), true)
where a.reglas_usadas is null and a.tipo_real is not null and a.precio_ton is not null;
alter table public.analisis_lab enable trigger analisis_evaluar;

-- ---------- 4. Hornos: solo el Administrador del acopio ----------
drop policy if exists hornos_editar on public.hornos;
create policy hornos_editar on public.hornos for all to authenticated
  using (public.hornos_activo(acopio_id) and public.puede(acopio_id, array['admin']))
  with check (public.hornos_activo(acopio_id) and public.puede(acopio_id, array['admin']));

select 'Listo: reglas v2.8 aplicadas' as resultado;
