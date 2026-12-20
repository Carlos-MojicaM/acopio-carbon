-- v2.12 · Portal del proveedor (antes "minero"). Repetible. Va después de v2.11.
-- Decisiones de Carlos (20-12-2026):
--   * en la App el rol se llama "Proveedor" (dueño, ingeniero o contador de la mina); en la base sigue siendo rol = 'minero';
--   * ve lo que pasó por báscula: peso de entrada, peso de salida (tara), neto y las horas;
--   * ve el valor de cada viaje desde que el laboratorio lo analiza (precio de ese día y castigo por calidad),
--     marcado como "estimado" hasta que se liquida;
--   * si le vende a varios acopios de la misma empresa compradora, un solo usuario lo ve todo junto.
--     Es el mismo proveedor si tiene el mismo NIT; es la misma mina si tiene el mismo título minero.
-- No cambia ninguna tabla ni ninguna regla: solo agrega 3 funciones nuevas (proveedor_*). Las de v2.11 (minero_*) quedan igual.

-- Ámbito del usuario proveedor: sus proveedores (mismo NIT) y, si tiene mina, sus minas (mismo título) en los acopios activos de la empresa
create or replace function public.proveedor_ambito()
returns table (acopio_id uuid, proveedor_id uuid, mina_id uuid)
language sql stable security definer set search_path = public as $$
  with yo as (
    select p.acopio_id, p.proveedor_id, p.mina_id, a.empresa_id,
           regexp_replace(coalesce(pr.nit, ''), '[^0-9]', '', 'g') as nit,
           upper(btrim(coalesce(mi.titulo, ''))) as titulo
    from perfiles p join acopios a on a.id = p.acopio_id join empresas e on e.id = a.empresa_id
    join proveedores pr on pr.id = p.proveedor_id left join minas mi on mi.id = p.mina_id
    where p.id = auth.uid() and p.rol = 'minero' and p.activo and a.activo and e.activo)
  select pr.acopio_id, pr.id, m.id
  from yo join acopios a on a.empresa_id = yo.empresa_id and a.activo
  join proveedores pr on pr.acopio_id = a.id
    and (pr.id = yo.proveedor_id or (yo.nit <> '' and regexp_replace(coalesce(pr.nit, ''), '[^0-9]', '', 'g') = yo.nit))
  left join minas m on yo.mina_id is not null and m.proveedor_id = pr.id
    and (m.id = yo.mina_id or (yo.titulo <> '' and upper(btrim(coalesce(m.titulo, ''))) = yo.titulo))
  where yo.mina_id is null or m.id is not null
$$;

-- Quién soy: el proveedor, la mina, la empresa compradora y a cuántos acopios le vende
create or replace function public.proveedor_info()
returns table (proveedor text, nit text, mina text, titulo text, empresa text, empresa_nit text, acopios text[])
language sql stable security definer set search_path = public as $$
  select pr.nombre, pr.nit, m.nombre, m.titulo, e.nombre, e.nit,
         (select array_agg(distinct a2.nombre order by a2.nombre) from public.proveedor_ambito() x join acopios a2 on a2.id = x.acopio_id)
  from perfiles p join acopios a on a.id = p.acopio_id join empresas e on e.id = a.empresa_id
  join proveedores pr on pr.id = p.proveedor_id left join minas m on m.id = p.mina_id
  where p.id = auth.uid() and p.rol = 'minero' and p.activo and a.activo and e.activo
$$;

-- Mis viajes: báscula completa, calidad con motivo, precio por tonelada y valor (estimado hasta liquidar)
create or replace function public.proveedor_viajes(p_desde date)
returns table (id text, acopio text, fecha date, hora_entrada timestamptz, hora_salida timestamptz, placa text, mina text,
               tipo_declarado text, entrada_kg integer, salida_kg integer, neto_kg integer,
               tipo_real text, semaforo text, castigo_pct numeric, motivo text,
               precio_ton numeric, valor numeric, estimado boolean, liquidacion text, pagada boolean)
language sql stable security definer set search_path = public as $$
  select v.id, a.nombre, v.fecha, v.hora_entrada, v.hora_salida, v.placa, m.nombre, v.tipo_declarado,
         v.peso_entrada_kg, v.peso_salida_kg, v.peso_neto_kg,
         l.tipo_real, l.semaforo, l.castigo_pct,
         case when l.viaje_id is null then null else nullif(concat_ws('; ',
           case when l.cenizas > (s->>'cenizas_max')::numeric then 'cenizas ' || public.num_es(l.cenizas) || ' % (máx. ' || public.num_es((s->>'cenizas_max')::numeric) || ')' end,
           case when l.azufre > (s->>'azufre_max')::numeric then 'azufre ' || public.num_es(l.azufre) || ' % (máx. ' || public.num_es((s->>'azufre_max')::numeric) || ')' end,
           case when l.semaforo <> 'R' and l.humedad > (s->>'humedad_max')::numeric then 'humedad ' || public.num_es(l.humedad) || ' % (máx. ' || public.num_es((s->>'humedad_max')::numeric) || ')' end,
           case when l.semaforo <> 'R' and coalesce((s->>'fsi_min')::numeric, 0) > 0 and l.fsi < (s->>'fsi_min')::numeric then 'FSI ' || public.num_es(l.fsi) || ' (mín. ' || public.num_es((s->>'fsi_min')::numeric) || ')' end), '') end,
         l.precio_ton,
         case when l.viaje_id is null or v.peso_neto_kg is null then null
              when l.semaforo = 'R' then 0
              else round(v.peso_neto_kg / 1000.0 * coalesce(l.precio_ton, 0) * (1 - least(coalesce(l.castigo_pct, 0), 100) / 100), 2) end,
         v.liquidacion_id is null,
         q.numero, q.estado = 'pagada'
  from (select distinct x.proveedor_id, x.mina_id from public.proveedor_ambito() x) yo
  join viajes v on v.proveedor_id = yo.proveedor_id and (yo.mina_id is null or v.mina_id = yo.mina_id)
  join acopios a on a.id = v.acopio_id
  left join minas m on m.id = v.mina_id
  left join analisis_lab l on l.viaje_id = v.id
  left join lateral (select coalesce(l.specs_usadas, public.specs_del_acopio(v.acopio_id)) -> l.tipo_real as s) sp on true
  left join liquidaciones q on q.id = v.liquidacion_id
  where v.fecha >= p_desde
  order by v.hora_entrada desc
$$;

-- Mis liquidaciones en todos los acopios: con mina asignada, solo la parte de sus viajes
create or replace function public.proveedor_liquidaciones()
returns table (numero text, acopio text, desde date, hasta date, creado_en timestamptz, estado text, pagado_en timestamptz,
               viajes bigint, toneladas numeric, valor numeric)
language sql stable security definer set search_path = public as $$
  select q.numero, a.nombre, q.desde, q.hasta, q.creado_en, q.estado, q.pagado_en, count(v.id), round(sum(v.peso_neto_kg) / 1000.0, 3),
         round(sum(case when l.semaforo = 'R' then 0 else v.peso_neto_kg / 1000.0 * l.precio_ton * (1 - least(l.castigo_pct, 100) / 100) end), 2)
  from (select distinct x.proveedor_id, x.mina_id from public.proveedor_ambito() x) yo
  join liquidaciones q on q.proveedor_id = yo.proveedor_id
  join acopios a on a.id = q.acopio_id
  join viajes v on v.liquidacion_id = q.id and (yo.mina_id is null or v.mina_id = yo.mina_id)
  join analisis_lab l on l.viaje_id = v.id
  group by q.id, a.nombre
  order by q.creado_en desc
$$;

revoke all on function public.proveedor_ambito() from public, anon;
revoke all on function public.proveedor_info() from public, anon;
revoke all on function public.proveedor_viajes(date) from public, anon;
revoke all on function public.proveedor_liquidaciones() from public, anon;
grant execute on function public.proveedor_ambito() to authenticated;
grant execute on function public.proveedor_info() to authenticated;
grant execute on function public.proveedor_viajes(date) to authenticated;
grant execute on function public.proveedor_liquidaciones() to authenticated;
