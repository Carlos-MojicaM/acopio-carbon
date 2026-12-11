-- Día 3 · Hornos con los triggers reales (v2.6 + v2.7 + v2.8) en la base local t26.
-- Correr después de: bash pruebas/sql/crear_bd_prueba.sh
--   sudo -u postgres psql -q -d t26 -f supabase/v2_7_seguridad_y_pagos.sql
--   sudo -u postgres psql -q -d t26 -f supabase/reglas_v2_8.sql
--   sudo -u postgres psql -d t26 -f pruebas/sql/hornos_dia3.sql
-- Cada línea: rol | prueba | resultado | lo esperado.
\set ON_ERROR_STOP 0
\pset tuples_only on
\pset format unaligned
\pset fieldsep ' | '

create or replace function pg_temp.uid(r text) returns text language sql as $$
  select case r when 'admin' then '00000000-0000-0000-0000-000000000001' when 'gerente' then '00000000-0000-0000-0000-000000000002'
    when 'patio' then '00000000-0000-0000-0000-000000000005' when 'laboratorio' then '00000000-0000-0000-0000-000000000004' else '' end $$;
-- Ejecuta una orden como un rol; si la orden devuelve un id lo guarda en la variable t.<guardar>.
create or replace function pg_temp.probar(rol text, prueba text, orden text, esperado text, guardar text default null) returns text language plpgsql as $$
declare n bigint; res text; id text;
begin
  begin
    perform set_config('request.jwt.sub', pg_temp.uid(rol), true);
    set local role authenticated;
    if guardar is not null then execute orden into id; perform set_config('t.'||guardar, id, false); n := 1;
    else execute orden; get diagnostics n = row_count; end if;
    res := case when n > 0 then 'PERMITIDO (' || n || ' filas)' else 'sin efecto (0 filas)' end;
    reset role;
  exception when others then
    reset role; res := 'bloqueado: ' || left(sqlerrm, 95);
  end;
  return rpad(rol, 8) || ' | ' || prueba || ' | ' || res || ' | esperado: ' || esperado;
end $$;
create or replace function pg_temp.v(k text) returns text language sql as $$ select current_setting('t.'||k) $$;

-- ---------- Preparación (dueño de la base) ----------
select set_config('t.a1', (select id::text from acopios order by codigo limit 1), false);
select set_config('t.mv', (select p.id::text from pilas p join pilas_saldo s on s.pila_id = p.id where p.acopio_id = pg_temp.v('a1')::uuid and p.tipo_id = 'MV' order by s.entradas_kg - s.salidas_kg desc limit 1), false);
select set_config('t.av', (select p.id::text from pilas p join pilas_saldo s on s.pila_id = p.id where p.acopio_id = pg_temp.v('a1')::uuid and p.tipo_id = 'AV' order by s.entradas_kg - s.salidas_kg desc limit 1), false);
select set_config('t.h'||n, h.id::text, false) from (select id, row_number() over (order by nombre) n from hornos h where acopio_id = pg_temp.v('a1')::uuid and activo
  and not exists (select 1 from cargues_horno c where c.horno_id = h.id and c.fin is null)) h where n <= 3;
select set_config('t.i'||n, to_char(now() - (h||' hours')::interval, 'YYYY-MM-DD"T"HH24:MI:SSOF'), false) from (values (1,54),(2,53),(3,52),(4,53.5)) x(n,h);
\echo === Saldos de partida (t)
select p.tipo_id, round((s.entradas_kg - s.salidas_kg)/1000.0, 1) from pilas p join pilas_saldo s on s.pila_id = p.id where p.id::text in (pg_temp.v('mv'), pg_temp.v('av'));

\echo === 1. Tres cargues con mezcla de pilas (admin, patio, admin)
select pg_temp.probar('admin', 'cargue 1 en horno libre', format($q$insert into cargues_horno(acopio_id,horno_id,inicio,humedad_mezcla) values(%L,%L,%L,8.5) returning id$q$, pg_temp.v('a1'), pg_temp.v('h1'), pg_temp.v('i1')), 'permitido', 'c1');
select pg_temp.probar('admin', 'cargue 1: MV 40 t + AV 30 t', format($q$insert into salidas_pila(acopio_id,pila_id,kg,fecha,destino,cargue_id) values(%L,%L,40000,%L,'horno',%L),(%L,%L,30000,%L,'horno',%L)$q$,
  pg_temp.v('a1'), pg_temp.v('mv'), pg_temp.v('i1'), pg_temp.v('c1'), pg_temp.v('a1'), pg_temp.v('av'), pg_temp.v('i1'), pg_temp.v('c1')), 'permitido');
select pg_temp.probar('patio', 'cargue 2 en horno libre', format($q$insert into cargues_horno(acopio_id,horno_id,inicio) values(%L,%L,%L) returning id$q$, pg_temp.v('a1'), pg_temp.v('h2'), pg_temp.v('i2')), 'permitido', 'c2');
select pg_temp.probar('patio', 'cargue 2: MV 25 t + AV 35 t', format($q$insert into salidas_pila(acopio_id,pila_id,kg,fecha,destino,cargue_id) values(%L,%L,25000,%L,'horno',%L),(%L,%L,35000,%L,'horno',%L)$q$,
  pg_temp.v('a1'), pg_temp.v('mv'), pg_temp.v('i2'), pg_temp.v('c2'), pg_temp.v('a1'), pg_temp.v('av'), pg_temp.v('i2'), pg_temp.v('c2')), 'permitido');
select pg_temp.probar('admin', 'cargue 3 en horno libre', format($q$insert into cargues_horno(acopio_id,horno_id,inicio) values(%L,%L,%L) returning id$q$, pg_temp.v('a1'), pg_temp.v('h3'), pg_temp.v('i3')), 'permitido', 'c3');
select pg_temp.probar('admin', 'cargue 3: AV 20 t + MV 45 t', format($q$insert into salidas_pila(acopio_id,pila_id,kg,fecha,destino,cargue_id) values(%L,%L,20000,%L,'horno',%L),(%L,%L,45000,%L,'horno',%L)$q$,
  pg_temp.v('a1'), pg_temp.v('av'), pg_temp.v('i3'), pg_temp.v('c3'), pg_temp.v('a1'), pg_temp.v('mv'), pg_temp.v('i3'), pg_temp.v('c3')), 'permitido');
select pg_temp.probar('patio', 'agregar carbón al cargue 1: AV 10 t', format($q$insert into salidas_pila(acopio_id,pila_id,kg,fecha,destino,cargue_id) values(%L,%L,10000,%L,'horno',%L)$q$,
  pg_temp.v('a1'), pg_temp.v('av'), pg_temp.v('i4'), pg_temp.v('c1')), 'permitido');
\echo carbón de cada cargue (esperado 80000, 60000, 65000):
select numero, carbon_kg from cargues_horno where id::text in (pg_temp.v('c1'), pg_temp.v('c2'), pg_temp.v('c3')) order by inicio;

\echo === 2. Reglas
select pg_temp.probar('patio', 'cargar un horno ocupado (horno del cargue 1)', format($q$insert into cargues_horno(acopio_id,horno_id,inicio) values(%L,%L,now())$q$, pg_temp.v('a1'), pg_temp.v('h1')), 'bloqueado');
select pg_temp.probar('admin', 'pasar la capacidad: +50 t al cargue 1 (80 → 130 de 120 t)', format($q$insert into salidas_pila(acopio_id,pila_id,kg,fecha,destino,cargue_id) values(%L,%L,50000,now(),'horno',%L)$q$, pg_temp.v('a1'), pg_temp.v('mv'), pg_temp.v('c1')), 'bloqueado');
select pg_temp.probar('patio', 'deshornar el cargue 3 una hora ANTES de cargarlo', format($q$update cargues_horno set fin = inicio - interval '1 hour', coque_kg = 40000 where id = %L$q$, pg_temp.v('c3')), 'bloqueado');
select pg_temp.probar('patio', 'registrar coque sin deshornar (sin fin)', format($q$update cargues_horno set coque_kg = 40000 where id = %L$q$, pg_temp.v('c3')), 'bloqueado');

\echo === 3. Deshornes con coque y calidad
select pg_temp.probar('admin', 'deshornar cargue 1: 57,6 t de coque, CSR 62,5', format($q$update cargues_horno set fin = now() - interval '5 hours', coque_kg = 57600, coque_cenizas = 12.1, coque_volatiles = 1.1, coque_azufre = 0.71, coque_humedad = 3.2, coque_csr = 62.5, coque_cri = 27.1 where id = %L$q$, pg_temp.v('c1')), 'permitido');
select pg_temp.probar('admin', 'deshornar cargue 2: 42 t de coque', format($q$update cargues_horno set fin = now() - interval '4 hours', coque_kg = 42000, coque_csr = 60, coque_cenizas = 11.4 where id = %L$q$, pg_temp.v('c2')), 'permitido');
select pg_temp.probar('patio', 'deshornar cargue 3: 48,1 t de coque', format($q$update cargues_horno set fin = now() - interval '3 hours', coque_kg = 48100, coque_csr = 63, coque_cenizas = 11.9 where id = %L$q$, pg_temp.v('c3')), 'permitido');
\echo rendimiento y horas de cada cargue, y total (esperado 72,0 / 70,0 / 74,0 %; total 147,7 / 205 = 72,05 %):
select numero, carbon_kg, coque_kg, round(coque_kg*100.0/carbon_kg, 2) as rend, round(extract(epoch from fin - inicio)/3600.0, 2) as horas from cargues_horno where id::text in (pg_temp.v('c1'), pg_temp.v('c2'), pg_temp.v('c3')) order by inicio;
select 'TOTAL', sum(carbon_kg), sum(coque_kg), round(sum(coque_kg)*100.0/sum(carbon_kg), 2), round(avg(extract(epoch from fin - inicio)/3600.0), 2) from cargues_horno where id::text in (pg_temp.v('c1'), pg_temp.v('c2'), pg_temp.v('c3'));

\echo === 4. Después del deshorne
select pg_temp.probar('admin', 'anular (borrar) una salida del cargue 1 deshornado', format($q$delete from salidas_pila where cargue_id = %L$q$, pg_temp.v('c1')), 'bloqueado');
select pg_temp.probar('admin', 'agregar carbón al cargue 1 deshornado', format($q$insert into salidas_pila(acopio_id,pila_id,kg,fecha,destino,cargue_id) values(%L,%L,1000,now(),'horno',%L)$q$, pg_temp.v('a1'), pg_temp.v('mv'), pg_temp.v('c1')), 'bloqueado');
select pg_temp.probar('patio', 'patio corrige el coque de un cargue deshornado', format($q$update cargues_horno set coque_kg = 60000 where id = %L$q$, pg_temp.v('c1')), 'bloqueado');
select pg_temp.probar('gerente', 'gerente corrige el coque de un cargue deshornado (y lo deja igual)', format($q$update cargues_horno set coque_kg = 57600 where id = %L$q$, pg_temp.v('c1')), 'permitido');
select pg_temp.probar('patio', 'patio crea un horno', format($q$insert into hornos(acopio_id,nombre,capacidad_t) values(%L,'Horno patio',100)$q$, pg_temp.v('a1')), 'bloqueado (v2.8)');
select pg_temp.probar('laboratorio', 'laboratorio carga un horno', format($q$insert into cargues_horno(acopio_id,horno_id,inicio) values(%L,%L,now())$q$, pg_temp.v('a1'), pg_temp.v('h2')), 'bloqueado');

\echo === 5. Origen: viajes, minas y proveedores suman el carbón cargado
select c.numero, c.carbon_kg, (select sum(kg) from trazabilidad(c.id)) as suma_viajes, (select count(*) from trazabilidad(c.id)) as viajes,
  (select sum(k) from (select sum(kg) k from trazabilidad(c.id) group by proveedor_id) x) as suma_proveedores, (select count(distinct proveedor_id) from trazabilidad(c.id)) as proveedores,
  (select sum(k) from (select sum(kg) k from trazabilidad(c.id) group by mina_id) x) as suma_minas, (select count(distinct mina_id) from trazabilidad(c.id)) as minas,
  case when c.carbon_kg = (select sum(kg) from trazabilidad(c.id)) then 'CUADRA' else 'NO CUADRA' end
from cargues_horno c where c.id::text in (pg_temp.v('c1'), pg_temp.v('c2'), pg_temp.v('c3')) order by c.inicio;
\echo un viaje no aporta más de lo que pesó (debe dar 0 filas):
select o.viaje_id, sum(o.kg), max(v.peso_entrada_kg - v.peso_salida_kg) from salidas_origen o join viajes v on v.id = o.viaje_id group by o.viaje_id having sum(o.kg) > max(v.peso_entrada_kg - v.peso_salida_kg);

\echo === 6. Casos borde de horas (dentro de una transacción que se deshace)
begin;
select pg_temp.probar('admin', 'cargue 5 (prueba) a las -10 h', format($q$insert into cargues_horno(acopio_id,horno_id,inicio) values(%L,%L,now() - interval '10 hours') returning id$q$, pg_temp.v('a1'), pg_temp.v('h1')), 'permitido', 'c5');
select pg_temp.probar('admin', 'cargue 5: 10 t a las -10 h', format($q$insert into salidas_pila(acopio_id,pila_id,kg,fecha,destino,cargue_id) values(%L,%L,10000,now() - interval '10 hours','horno',%L)$q$, pg_temp.v('a1'), pg_temp.v('mv'), pg_temp.v('c5')), 'permitido');
select pg_temp.probar('patio', 'cargue 5: salida con hora -16 h, ANTERIOR a la hora de cargue', format($q$insert into salidas_pila(acopio_id,pila_id,kg,fecha,destino,cargue_id) values(%L,%L,1000,now() - interval '16 hours','horno',%L)$q$, pg_temp.v('a1'), pg_temp.v('mv'), pg_temp.v('c5')), 'debería bloquearse');
select pg_temp.probar('patio', 'cargue 5: agregar 5 t a las -2 h', format($q$insert into salidas_pila(acopio_id,pila_id,kg,fecha,destino,cargue_id) values(%L,%L,5000,now() - interval '2 hours','horno',%L)$q$, pg_temp.v('a1'), pg_temp.v('mv'), pg_temp.v('c5')), 'permitido');
select pg_temp.probar('patio', 'deshornar el cargue 5 a las -5 h (ANTES del último carbón agregado)', format($q$update cargues_horno set fin = now() - interval '5 hours', coque_kg = 10000 where id = %L$q$, pg_temp.v('c5')), 'debería bloquearse');
rollback;
\echo hora del número del cargue (debe ser la de Colombia):
select numero, to_char(inicio at time zone 'America/Bogota', 'YYYY-MM-DD HH24:MI') as hora_colombia, current_setting('TimeZone') as zona_bd from cargues_horno where id::text = pg_temp.v('c1');

\echo === 7. Primero en entrar, primero en salir (con v2.9): cada cargue sale de pocos viajes, los más viejos de la pila
select c.numero, c.carbon_kg, count(*) as viajes, sum(t.kg) as suma, min(t.fecha) as desde, max(t.fecha) as hasta
from cargues_horno c cross join lateral trazabilidad(c.id) t where c.id::text in (pg_temp.v('c1'), pg_temp.v('c2'), pg_temp.v('c3')) group by c.numero, c.carbon_kg, c.inicio order by c.inicio;
\echo el viaje más viejo de la pila MV que aún tiene carbón (debe ser posterior o igual a los usados):
select min(v.fecha) from viajes v where v.pila_id::text = pg_temp.v('mv') and v.peso_neto_kg - coalesce((select sum(kg) from salidas_origen o where o.viaje_id = v.id), 0) > 0;
\echo filas de origen guardadas por salida (antes eran cientos):
select round(avg(n), 1), max(n) from (select count(*) n from salidas_origen o join salidas_pila s on s.id = o.salida_id where s.cargue_id::text in (pg_temp.v('c1'), pg_temp.v('c2'), pg_temp.v('c3')) group by o.salida_id) x;
\echo un horno no se carga dos veces a la misma hora (dentro de una transacción que se deshace):
begin;
select set_config('t.hx', to_char(now() - interval '300 hours', 'YYYY-MM-DD"T"HH24:MI:SSOF'), false);
select pg_temp.probar('admin', 'cargue histórico ya cerrado a las -300 h', format($q$insert into cargues_horno(acopio_id,horno_id,inicio,fin) values(%L,%L,%L,%L::timestamptz + interval '48 hours')$q$, pg_temp.v('a1'), pg_temp.v('h2'), pg_temp.v('hx'), pg_temp.v('hx')), 'permitido');
select pg_temp.probar('admin', 'el mismo horno y la misma hora otra vez', format($q$insert into cargues_horno(acopio_id,horno_id,inicio,fin) values(%L,%L,%L,%L::timestamptz + interval '48 hours')$q$, pg_temp.v('a1'), pg_temp.v('h2'), pg_temp.v('hx'), pg_temp.v('hx')), 'bloqueado');
rollback;
