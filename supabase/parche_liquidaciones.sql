-- =====================================================================
-- PARCHE v2.4 · Precios congelados y liquidaciones cerradas
-- 05-12-2026 · Ejecutar después de la v2.3. NO borra datos. Repetible.
-- 1) Cada análisis guarda el precio por tonelada vigente en ese momento:
--    cambiar precios o reglas después NO cambia viajes ya analizados.
-- 2) Al cerrar una liquidación, sus viajes quedan bloqueados: no se pueden
--    cambiar pesos, proveedor, mina ni análisis, ni borrarlos.
-- =====================================================================

-- ---------- 1. Precio congelado en el análisis ----------
alter table public.analisis_lab add column if not exists precio_ton numeric(14,2);
update public.analisis_lab l set precio_ton = e.precio_ton
  from public.especificaciones e
  where l.precio_ton is null and e.acopio_id = l.acopio_id and e.tipo_id = l.tipo_real;

-- ---------- 2. Liquidaciones ----------
create table if not exists public.liquidaciones (
  id uuid primary key default gen_random_uuid(),
  acopio_id uuid not null references public.acopios(id) on delete cascade,
  proveedor_id uuid not null references public.proveedores(id) on delete cascade,
  numero text not null,                                   -- LIQ-CODIGO-0001
  desde date not null,
  hasta date not null,
  viajes integer not null,
  toneladas numeric(14,3) not null,
  valor_bruto numeric(16,2) not null,
  descuento numeric(16,2) not null,
  valor_neto numeric(16,2) not null,
  estado text not null default 'cerrada' check (estado in ('cerrada','pagada')),
  creado_por uuid default auth.uid(),
  creado_en timestamptz not null default now(),
  pagado_por uuid,
  pagado_en timestamptz,
  unique (acopio_id, numero)
);
alter table public.viajes add column if not exists liquidacion_id uuid references public.liquidaciones(id);
create index if not exists viajes_liquidacion_idx on public.viajes(liquidacion_id);

alter table public.liquidaciones enable row level security;
drop policy if exists liquidaciones_ver on public.liquidaciones;
create policy liquidaciones_ver on public.liquidaciones for select to authenticated
  using (public.puede(acopio_id, array['admin','gerente','contabilidad']));
-- Sin políticas de escritura: solo se crean y se marcan pagadas con las funciones de abajo.

-- ---------- 3. Evaluación del análisis (con precio congelado y bloqueo) ----------
create or replace function public.evaluar_analisis() returns trigger language plpgsql security definer set search_path = public as $$
declare s especificaciones; c numeric := 0; rg jsonb;
begin
  if exists (select 1 from viajes where id = new.viaje_id and liquidacion_id is not null) then
    raise exception 'El viaje % ya está liquidado: su análisis no se puede cambiar', new.viaje_id;
  end if;
  select acopio_id into new.acopio_id from viajes where id = new.viaje_id;
  select valor into rg from configuracion where acopio_id = new.acopio_id and clave = 'reglas_calidad';
  new.tipo_real := case when new.fsi < 3 then 'TE' when new.volatiles < 22 then 'BV' when new.volatiles < 31 then 'MV' else 'AV' end;
  select * into s from especificaciones where acopio_id = new.acopio_id and tipo_id = new.tipo_real;
  if new.humedad > s.humedad_max then c := c + (new.humedad - s.humedad_max) * (rg->>'castigo_humedad_por_punto')::numeric; end if;
  if new.cenizas > s.cenizas_max then c := c + (new.cenizas - s.cenizas_max) * (rg->>'castigo_cenizas_por_punto')::numeric; end if;
  if new.azufre > s.azufre_max then c := c + (new.azufre - s.azufre_max) * 10 * (rg->>'castigo_azufre_por_decima')::numeric; end if;
  if s.fsi_min > 0 and new.fsi < s.fsi_min then c := c + (s.fsi_min - new.fsi) * (rg->>'castigo_fsi_por_punto')::numeric; end if;
  c := least(c, (rg->>'castigo_maximo')::numeric);
  if new.cenizas > s.cenizas_max + (rg->>'rechazo_cenizas_sobre_max')::numeric
     or new.azufre > s.azufre_max + (rg->>'rechazo_azufre_sobre_max')::numeric then
    new.castigo_pct := 100; new.semaforo := 'R';
  else
    new.castigo_pct := round(c, 2); new.semaforo := case when c > 0 then 'A' else 'V' end;
  end if;
  -- Precio: se fija al analizar. Si se corrige el análisis y el tipo no cambia, se conserva el precio original.
  if tg_op = 'UPDATE' and old.precio_ton is not null and new.tipo_real = old.tipo_real then
    new.precio_ton := old.precio_ton;
  else
    new.precio_ton := s.precio_ton;
  end if;
  return new;
end $$;

create or replace function public.proteger_analisis_liquidado() returns trigger language plpgsql as $$
begin
  if current_setting('acopio.borrando', true) = '1' then return old; end if;
  if exists (select 1 from viajes where id = old.viaje_id and liquidacion_id is not null) then
    raise exception 'El viaje % ya está liquidado: su análisis no se puede borrar', old.viaje_id;
  end if;
  return old;
end $$;
drop trigger if exists analisis_proteger on public.analisis_lab;
create trigger analisis_proteger before delete on public.analisis_lab for each row execute function public.proteger_analisis_liquidado();

-- ---------- 4. Bloqueo de viajes liquidados ----------
create or replace function public.proteger_viaje_liquidado() returns trigger language plpgsql as $$
begin
  if current_setting('acopio.borrando', true) = '1' then return coalesce(new, old); end if;
  if tg_op = 'DELETE' then
    if old.liquidacion_id is not null then raise exception 'El viaje % ya está liquidado: no se puede borrar', old.id; end if;
    return old;
  end if;
  if new.liquidacion_id is distinct from old.liquidacion_id and coalesce(current_setting('acopio.liquidando', true), '') <> '1' then
    raise exception 'La liquidación de un viaje solo se cambia al cerrar una liquidación';
  end if;
  if old.liquidacion_id is not null and (new.peso_entrada_kg, new.peso_salida_kg, new.proveedor_id, new.mina_id, new.placa, new.tipo_declarado, new.fecha)
       is distinct from (old.peso_entrada_kg, old.peso_salida_kg, old.proveedor_id, old.mina_id, old.placa, old.tipo_declarado, old.fecha) then
    raise exception 'El viaje % ya está liquidado: no se pueden cambiar sus pesos ni su origen', old.id;
  end if;
  return new;
end $$;
drop trigger if exists viajes_proteger on public.viajes;
create trigger viajes_proteger before update or delete on public.viajes for each row execute function public.proteger_viaje_liquidado();

-- ---------- 5. Cerrar una liquidación (por proveedor y periodo) ----------
create or replace function public.cerrar_liquidacion(ac uuid, prov uuid, p_desde date, p_hasta date) returns uuid
language plpgsql security definer set search_path = public as $$
declare liq uuid; num text; n int; t numeric; vb numeric; ds numeric;
begin
  if not public.puede(ac, array['admin','contabilidad']) then
    raise exception 'Solo el administrador o contabilidad pueden cerrar liquidaciones';
  end if;
  perform pg_advisory_xact_lock(hashtext('liquidacion_' || ac::text));
  select count(*), sum(v.peso_neto_kg) / 1000.0,
         sum(v.peso_neto_kg / 1000.0 * l.precio_ton),
         sum(v.peso_neto_kg / 1000.0 * l.precio_ton * least(l.castigo_pct, 100) / 100)
    into n, t, vb, ds
    from viajes v join analisis_lab l on l.viaje_id = v.id
   where v.acopio_id = ac and v.proveedor_id = prov and v.fecha between p_desde and p_hasta
     and v.liquidacion_id is null and v.peso_salida_kg is not null;
  if coalesce(n, 0) = 0 then raise exception 'No hay viajes pendientes por liquidar para ese proveedor en ese periodo'; end if;
  select 'LIQ-' || a.codigo || '-' || lpad((count(q.id) + 1)::text, 4, '0') into num
    from acopios a left join liquidaciones q on q.acopio_id = a.id where a.id = ac group by a.codigo;
  insert into liquidaciones (acopio_id, proveedor_id, numero, desde, hasta, viajes, toneladas, valor_bruto, descuento, valor_neto)
    values (ac, prov, num, p_desde, p_hasta, n, round(t, 3), round(vb, 2), round(ds, 2), round(vb - ds, 2)) returning id into liq;
  perform set_config('acopio.liquidando', '1', true);
  update viajes v set liquidacion_id = liq
    from analisis_lab l
   where l.viaje_id = v.id and v.acopio_id = ac and v.proveedor_id = prov and v.fecha between p_desde and p_hasta
     and v.liquidacion_id is null and v.peso_salida_kg is not null;
  perform set_config('acopio.liquidando', '0', true);
  return liq;
end $$;

create or replace function public.marcar_liquidacion_pagada(liq uuid) returns void
language plpgsql security definer set search_path = public as $$
declare ac uuid;
begin
  select acopio_id into ac from liquidaciones where id = liq;
  if ac is null or not public.puede(ac, array['admin','contabilidad']) then
    raise exception 'Solo el administrador o contabilidad pueden marcar pagos';
  end if;
  update liquidaciones set estado = 'pagada', pagado_por = auth.uid(), pagado_en = now() where id = liq and estado = 'cerrada';
end $$;

-- ---------- 6. Borrar datos de prueba de un acopio (incluye liquidaciones) ----------
create or replace function public.borrar_datos_acopio(ac uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.puede(ac, array['admin']) then raise exception 'Solo el administrador del acopio puede borrar sus datos'; end if;
  perform set_config('acopio.borrando', '1', true);
  delete from viajes where acopio_id = ac;
  delete from liquidaciones where acopio_id = ac;
  delete from pesajes_bascula where acopio_id = ac;
  delete from contador_viajes where acopio_id = ac;
  delete from vehiculos where acopio_id = ac;
  delete from minas where acopio_id = ac;
  delete from proveedores where acopio_id = ac;
  perform set_config('acopio.borrando', '0', true);
end $$;

select 'Listo: precios congelados y liquidaciones activadas' as resultado;
