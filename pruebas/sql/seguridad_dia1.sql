-- Día 1 · Auditoría de seguridad: pruebas reales por rol en la base local t26.
-- Correr DESPUÉS de crear_bd_prueba.sh (base nueva). Para probar la propuesta v2.7, correr antes
--   sudo -u postgres psql -d t26 -f supabase/seguridad_v2_7.sql
--   sudo -u postgres psql -d t26 -f pruebas/sql/seguridad_dia1.sql
-- Cada línea: prueba | resultado | lo esperado. "PERMITIDO" donde se esperaba "bloqueado" es un hallazgo.
\set ON_ERROR_STOP 0
\pset tuples_only on
\pset format unaligned
\pset fieldsep ' | '

-- Imitar a Supabase: anon también tiene permisos de tabla y de funciones (la barrera es RLS).
grant usage on schema public to anon; grant select, insert, update, delete on all tables in schema public to anon; grant execute on all functions in schema public to anon;

create or replace function pg_temp.uid(r text) returns text language sql as $$
  select case r when 'admin' then '00000000-0000-0000-0000-000000000001' when 'gerente' then '00000000-0000-0000-0000-000000000002'
    when 'bascula' then '00000000-0000-0000-0000-000000000003' when 'laboratorio' then '00000000-0000-0000-0000-000000000004'
    when 'patio' then '00000000-0000-0000-0000-000000000005' when 'contabilidad' then '00000000-0000-0000-0000-000000000006' else '' end $$;

-- Ejecuta una orden como un rol y dice si se pudo (filas afectadas) o el error.
create or replace function pg_temp.probar(rol text, prueba text, orden text, esperado text) returns text language plpgsql as $$
declare n bigint; res text;
begin
  begin
    perform set_config('request.jwt.sub', pg_temp.uid(rol), true);
    if rol = 'anon' then set local role anon; else set local role authenticated; end if;
    execute orden; get diagnostics n = row_count;
    res := case when n > 0 then 'PERMITIDO (' || n || ' filas)' else 'sin efecto (0 filas)' end;
    reset role;
  exception when others then
    reset role; res := 'bloqueado: ' || left(sqlerrm, 90);
  end;
  return rpad(rol, 12) || ' | ' || prueba || ' | ' || res || ' | esperado: ' || esperado;
end $$;

-- ---------- Preparación (como dueño de la base) ----------
select set_config('t.a1', (select id::text from acopios order by codigo limit 1), false);
select set_config('t.a2', (select id::text from acopios order by codigo offset 1 limit 1), false);
select set_config('t.pmv', (select id::text from pilas where acopio_id = current_setting('t.a1')::uuid and tipo_id = 'MV'), false);
-- una venta de 30 t desde la pila MV para que haya viajes con salidas
insert into salidas_pila(acopio_id, pila_id, kg, destino, cliente) values (current_setting('t.a1')::uuid, current_setting('t.pmv')::uuid, 30000, 'venta', 'Cliente prueba');
select set_config('t.vs', (select o.viaje_id from salidas_origen o join viajes v on v.id = o.viaje_id where v.liquidacion_id is null order by o.kg desc limit 1), false);
-- un viaje abierto (sin salida, sin liquidar, sin salidas de pila) y un proveedor con RUCOM vencido
select set_config('t.vl', (select id from viajes v where acopio_id = current_setting('t.a1')::uuid and liquidacion_id is null and peso_salida_kg is not null and proveedor_id <> (select id from proveedores where acopio_id = current_setting('t.a1')::uuid order by nombre limit 1) and not exists (select 1 from salidas_origen o where o.viaje_id = v.id) order by hora_entrada desc limit 1), false);
update proveedores set rucom_vence = current_date - 10 where id = (select id from proveedores where acopio_id = current_setting('t.a1')::uuid order by nombre limit 1);
select set_config('t.pv', (select id::text from proveedores where acopio_id = current_setting('t.a1')::uuid and rucom_vence < current_date limit 1), false);
select set_config('t.mv', (select id::text from minas where proveedor_id = current_setting('t.pv')::uuid limit 1), false);
select set_config('t.pa2', (select id::text from pilas where acopio_id = current_setting('t.a2')::uuid limit 1), false);
select set_config('t.placa', (select placa from vehiculos where acopio_id = current_setting('t.a1')::uuid limit 1), false);
select 'Preparación: viaje con salidas ' || current_setting('t.vs') || ', viaje libre ' || current_setting('t.vl');

\echo '--- 1. Pesos y origen de un viaje (cambian lo que se paga al proveedor) ---'
select pg_temp.probar('bascula', 'cambiar peso de ENTRADA de un viaje ya pesado', format('update viajes set peso_entrada_kg = peso_entrada_kg + 5000 where id = %L', current_setting('t.vl')), 'solo admin');
select pg_temp.probar('patio', 'cambiar peso de SALIDA de un viaje', format('update viajes set peso_salida_kg = peso_salida_kg - 2000 where id = %L and peso_salida_kg is not null', current_setting('t.vl')), 'bloqueado (patio solo asigna pila)');
select pg_temp.probar('patio', 'asignar la pila de un viaje (lo normal)', format('update viajes set pila_id = %L where id = %L', current_setting('t.pmv'), current_setting('t.vl')), 'permitido');
select pg_temp.probar('patio', 'cambiar el tipo declarado de un viaje', format('update viajes set tipo_declarado = ''BV'' where id = %L', current_setting('t.vl')), 'bloqueado');
select pg_temp.probar('bascula', 'cambiar el viaje a un proveedor con RUCOM VENCIDO', format('update viajes set proveedor_id = %L, mina_id = %L where id = %L', current_setting('t.pv'), current_setting('t.mv'), current_setting('t.vl')), 'bloqueado (como al crear)');
select pg_temp.probar('admin', 'cambiar el viaje a un proveedor con RUCOM VENCIDO', format('update viajes set proveedor_id = %L, mina_id = %L where id = %L', current_setting('t.pv'), current_setting('t.mv'), current_setting('t.vl')), 'bloqueado (como al crear)');
select pg_temp.probar('bascula', 'crear viaje de proveedor con RUCOM vencido', format('insert into viajes(acopio_id, placa, proveedor_id, mina_id, tipo_declarado, peso_entrada_kg) values (%L, %L, %L, %L, ''MV'', 30000)', current_setting('t.a1'), current_setting('t.placa'), current_setting('t.pv'), current_setting('t.mv')), 'bloqueado');
select pg_temp.probar('bascula', 'crear viaje con peso escrito a mano (99.990 kg) por la API', format('insert into viajes(acopio_id, placa, proveedor_id, mina_id, tipo_declarado, peso_entrada_kg, origen_pesaje) select %L, %L, proveedor_id, mina_id, ''MV'', 99990, ''bascula'' from vehiculos v where acopio_id = %L and mina_id is not null and proveedor_id <> %L limit 1', current_setting('t.a1'), current_setting('t.placa'), current_setting('t.a1'), current_setting('t.pv')), 'con báscula real: solo el agente');

\echo '--- 2. Viaje que ya salió de la pila: cuadre de la trazabilidad ---'
select 'antes', v.id, v.peso_neto_kg, (select sum(kg) from salidas_origen where viaje_id = v.id) from viajes v where id = current_setting('t.vs');
select pg_temp.probar('bascula', 'bajar el neto de un viaje que YA SALIÓ de la pila por debajo de lo salido', format('update viajes set peso_salida_kg = peso_entrada_kg - 1 where id = %L', current_setting('t.vs')), 'bloqueado');
select pg_temp.probar('admin', 'bajar el neto de un viaje que YA SALIÓ de la pila por debajo de lo salido', format('update viajes set peso_salida_kg = peso_entrada_kg - 1 where id = %L', current_setting('t.vs')), 'bloqueado');
select 'después', v.id, v.peso_neto_kg, (select sum(kg) from salidas_origen where viaje_id = v.id) from viajes v where id = current_setting('t.vs');
select 'pila MV: saldo (vista) vs composición', s.entradas_kg - s.salidas_kg, (select sum(kg) from composicion_pila(current_setting('t.pmv')::uuid)) from pilas_saldo s where pila_id = current_setting('t.pmv')::uuid;
select pg_temp.probar('admin', 'borrar un viaje que YA SALIÓ de la pila', format('delete from viajes where id = %L', current_setting('t.vs')), 'bloqueado (dejaría salidas sin origen)');
select 'salidas cuyo origen no suma su peso', count(*) from salidas_pila s where s.kg <> coalesce((select sum(kg) from salidas_origen o where o.salida_id = s.id), 0);

\echo '--- 3. Hornos y salidas ---'
insert into cargues_horno(acopio_id, horno_id, inicio) select current_setting('t.a1')::uuid, id, now() - interval '50 hours' from hornos where acopio_id = current_setting('t.a1')::uuid and nombre = 'Batería 3';
insert into salidas_pila(acopio_id, pila_id, kg, destino, cargue_id, fecha) select current_setting('t.a1')::uuid, current_setting('t.pmv')::uuid, 60000, 'horno', c.id, now() - interval '50 hours' from cargues_horno c join hornos h on h.id = c.horno_id where h.nombre = 'Batería 3' and c.acopio_id = current_setting('t.a1')::uuid and c.fin is null;
update cargues_horno c set fin = now() - interval '2 hours', coque_kg = 44000 from hornos h where h.id = c.horno_id and h.nombre = 'Batería 3' and c.fin is null and c.acopio_id = current_setting('t.a1')::uuid;
select pg_temp.probar('patio', 'REABRIR un cargue ya deshornado (borrar fin y coque)', format('update cargues_horno set fin = null, coque_kg = null where acopio_id = %L and fin is not null and horno_id = (select id from hornos where nombre = ''Batería 3'' and acopio_id = %L)', current_setting('t.a1'), current_setting('t.a1')), 'bloqueado');
select pg_temp.probar('patio', 'cambiar el coque producido de un cargue cerrado', format('update cargues_horno set coque_kg = 90000 where acopio_id = %L and fin is not null', current_setting('t.a1')), 'solo admin/gerente o bloqueado');
select pg_temp.probar('patio', 'mover la hora de cargue un año atrás', format('update cargues_horno set inicio = inicio - interval ''365 days'' where acopio_id = %L', current_setting('t.a1')), 'bloqueado');
select pg_temp.probar('patio', 'anular (borrar) una venta', format('delete from salidas_pila where acopio_id = %L and destino = ''venta''', current_setting('t.a1')), 'bloqueado');
select pg_temp.probar('patio', 'registrar salida firmada como otro usuario (creado_por)', format('insert into salidas_pila(acopio_id, pila_id, kg, destino, cliente, creado_por) values (%L, %L, 1000, ''venta'', ''X'', %L)', current_setting('t.a1'), current_setting('t.pmv'), pg_temp.uid('admin')), 'el servidor debería poner el usuario real');
select 'salidas firmadas por admin que hizo patio (debe ser 0)', count(*) from salidas_pila where cliente = 'X' and creado_por = pg_temp.uid('admin')::uuid;
select pg_temp.probar('patio', 'sacar más de lo que hay en la pila', format('insert into salidas_pila(acopio_id, pila_id, kg, destino, cliente) values (%L, %L, 2000000000, ''venta'', ''X'')', current_setting('t.a1'), current_setting('t.pmv')), 'bloqueado');
select pg_temp.probar('patio', 'borrar un horno', format('delete from hornos where acopio_id = %L and nombre = ''Batería 8''', current_setting('t.a1')), 'decisión: ¿patio puede borrar hornos?');
select pg_temp.probar('bascula', 'registrar una salida de pila', format('insert into salidas_pila(acopio_id, pila_id, kg, destino, cliente) values (%L, %L, 1000, ''venta'', ''X'')', current_setting('t.a1'), current_setting('t.pmv')), 'bloqueado');

\echo '--- 4. Entre acopios y empresas ---'
select pg_temp.probar('patio', 'ver viajes de OTRO acopio', format('select 1 from viajes where acopio_id = %L', current_setting('t.a2')), 'sin efecto');
select pg_temp.probar('patio', 'salida en pila de OTRO acopio', format('insert into salidas_pila(acopio_id, pila_id, kg, destino, cliente) values (%L, %L, 1000, ''venta'', ''X'')', current_setting('t.a2'), current_setting('t.pa2')), 'bloqueado');
select pg_temp.probar('patio', 'salida con acopio propio y pila de OTRO acopio', format('insert into salidas_pila(acopio_id, pila_id, kg, destino, cliente) values (%L, %L, 1000, ''venta'', ''X'')', current_setting('t.a1'), current_setting('t.pa2')), 'bloqueado');
select pg_temp.probar('bascula', 'editar viajes de OTRO acopio', format('update viajes set certificado_origen = ''x'' where acopio_id = %L', current_setting('t.a2')), 'sin efecto');
select pg_temp.probar('admin', 'encender el módulo de hornos de su empresa', 'update empresas set modulo_hornos = not modulo_hornos', 'sin efecto (solo superadmin)');
select pg_temp.probar('admin', 'crearse un superadmin', format('insert into perfiles(id, nombre, rol) values (%L, ''x'', ''superadmin'')', '00000000-0000-0000-0000-0000000000aa'), 'bloqueado');
select pg_temp.probar('admin', 'subirse a admin de empresa', format('update perfiles set rol = ''admin_empresa'', acopio_id = null, empresa_id = (select empresa_id from acopios where id = %L) where id = %L', current_setting('t.a1'), pg_temp.uid('admin')), 'bloqueado');
select pg_temp.probar('patio', 'cambiarse su propio rol a admin', format('update perfiles set rol = ''admin'' where id = %L', pg_temp.uid('patio')), 'sin efecto');

\echo '--- 5. Laboratorio, liquidaciones y usuario sin sesión (anon) ---'
select pg_temp.probar('laboratorio', 'subir el precio congelado de un análisis (la orden pasa; ver la línea siguiente)', 'update analisis_lab set precio_ton = 9999999 where viaje_id = (select viaje_id from analisis_lab a join viajes v on v.id = a.viaje_id where v.liquidacion_id is null limit 1) and precio_ton <> 9999999', 'el precio no debe cambiar');
select 'análisis con precio 9.999.999 (debe ser 0)', count(*) from analisis_lab where precio_ton = 9999999;
select pg_temp.probar('bascula', 'cerrar una liquidación', format('select cerrar_liquidacion(%L, (select id from proveedores where acopio_id = %L limit 1), current_date - 30, current_date)', current_setting('t.a1'), current_setting('t.a1')), 'bloqueado');
select pg_temp.probar('anon', 'ver viajes sin iniciar sesión', 'select 1 from viajes', 'sin efecto');
select pg_temp.probar('anon', 'ver empresas y perfiles sin sesión', 'select 1 from empresas union all select 1 from perfiles', 'sin efecto');
select pg_temp.probar('anon', 'crear una salida sin sesión', format('insert into salidas_pila(acopio_id, pila_id, kg, destino, cliente) values (%L, %L, 1000, ''venta'', ''X'')', current_setting('t.a1'), current_setting('t.pmv')), 'bloqueado');
select pg_temp.probar('anon', 'borrar datos de un acopio sin sesión', format('select borrar_datos_acopio(%L)', current_setting('t.a1')), 'bloqueado');
select pg_temp.probar('anon', 'saber si una empresa tiene hornos (función abierta)', format('select hornos_activo(%L)', current_setting('t.a1')), 'informativo');

\echo '--- 6. Flujos normales que deben seguir funcionando ---'
select pg_temp.probar('bascula', 'registrar pesaje de salida de un camión adentro', format('update viajes set peso_salida_kg = 12000, hora_salida = now() where id = (select id from viajes where acopio_id = %L and peso_salida_kg is null and peso_entrada_kg > 12000 order by hora_entrada desc limit 1)', current_setting('t.a1')), 'permitido');
select pg_temp.probar('patio', 'registrar venta normal de 1 t', format('insert into salidas_pila(acopio_id, pila_id, kg, destino, cliente) values (%L, %L, 1000, ''venta'', ''Normal'')', current_setting('t.a1'), current_setting('t.pmv')), 'permitido');
select pg_temp.probar('patio', 'cargar un horno libre y llevarle carbón', format('with c as (insert into cargues_horno(acopio_id, horno_id) select %L, id from hornos where acopio_id = %L and nombre = ''Batería 5'' returning id) insert into salidas_pila(acopio_id, pila_id, kg, destino, cargue_id) select %L, %L, 20000, ''horno'', id from c', current_setting('t.a1'), current_setting('t.a1'), current_setting('t.a1'), current_setting('t.pmv')), 'permitido');
select pg_temp.probar('patio', 'deshornar ese cargue', format('update cargues_horno set fin = now() + interval ''1 minute'', coque_kg = 14000 where acopio_id = %L and fin is null and horno_id = (select id from hornos where acopio_id = %L and nombre = ''Batería 5'')', current_setting('t.a1'), current_setting('t.a1')), 'permitido');
select pg_temp.probar('gerente', 'corregir el coque de un cargue deshornado', format('update cargues_horno set coque_kg = 14500 where acopio_id = %L and fin is not null and horno_id = (select id from hornos where acopio_id = %L and nombre = ''Batería 5'')', current_setting('t.a1'), current_setting('t.a1')), 'permitido');
select pg_temp.probar('admin', 'corregir el peso de entrada de un viaje sin salidas', format('update viajes set peso_entrada_kg = peso_entrada_kg + 10 where id = %L', current_setting('t.vl')), 'permitido');
select pg_temp.probar('admin', 'anular una venta', format('delete from salidas_pila where acopio_id = %L and cliente = ''Normal''', current_setting('t.a1')), 'permitido');
select pg_temp.probar('contabilidad', 'cerrar una liquidación', format('select cerrar_liquidacion(%L, v.proveedor_id, current_date - 29, current_date) from viajes v join analisis_lab a on a.viaje_id = v.id where v.acopio_id = %L and v.liquidacion_id is null and v.peso_salida_kg is not null and v.proveedor_id <> %L limit 1', current_setting('t.a1'), current_setting('t.a1'), current_setting('t.pv')), 'permitido');
select pg_temp.probar('admin', 'borrar los datos del acopio (botón de Datos)', format('select borrar_datos_acopio(%L)', current_setting('t.a1')), 'permitido');
select 'tras borrar: viajes, salidas, cargues', (select count(*) from viajes where acopio_id = current_setting('t.a1')::uuid), (select count(*) from salidas_pila where acopio_id = current_setting('t.a1')::uuid), (select count(*) from cargues_horno where acopio_id = current_setting('t.a1')::uuid);
