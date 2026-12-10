-- =====================================================================
-- Acopio de Carbón · v2.7 (propuesta del día 2 de pruebas) · Liquidar solo viajes completos
-- Correr en Supabase → SQL Editor. Es repetible y no borra datos.
--
-- Antes: cerrar_liquidacion tomaba todo viaje con pesaje de salida y análisis,
-- aunque no estuviera descargado en una pila (estado "Falta descargar en pila").
-- Ahora: entra el viaje con pesaje de salida, análisis y pila. Un viaje rechazado
-- entra aunque no tenga pila (se paga en $0 y así no queda pendiente para siempre).
-- Es la misma regla que usa la App en Pagos → Por liquidar.
-- =====================================================================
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
     and v.liquidacion_id is null and v.peso_salida_kg is not null
     and (v.pila_id is not null or l.semaforo = 'R');
  if coalesce(n, 0) = 0 then raise exception 'No hay viajes completos por liquidar para ese proveedor en ese periodo'; end if;
  select 'LIQ-' || a.codigo || '-' || lpad((count(q.id) + 1)::text, 4, '0') into num
    from acopios a left join liquidaciones q on q.acopio_id = a.id where a.id = ac group by a.codigo;
  insert into liquidaciones (acopio_id, proveedor_id, numero, desde, hasta, viajes, toneladas, valor_bruto, descuento, valor_neto)
    values (ac, prov, num, p_desde, p_hasta, n, round(t, 3), round(vb, 2), round(ds, 2), round(vb - ds, 2)) returning id into liq;
  perform set_config('acopio.liquidando', '1', true);
  update viajes v set liquidacion_id = liq
    from analisis_lab l
   where l.viaje_id = v.id and v.acopio_id = ac and v.proveedor_id = prov and v.fecha between p_desde and p_hasta
     and v.liquidacion_id is null and v.peso_salida_kg is not null
     and (v.pila_id is not null or l.semaforo = 'R');
  perform set_config('acopio.liquidando', '0', true);
  return liq;
end $$;
