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
-- 1. Camión adentro: abrir un viaje de una placa y luego intentar otra entrada
select set_config('t.pl', (select placa from vehiculos where acopio_id = current_setting('t.a1')::uuid order by placa limit 1), false);
select set_config('t.vh', (select row_to_json(x)::text from (select v.placa, v.proveedor_id, v.mina_id from vehiculos v where v.acopio_id = current_setting('t.a1')::uuid and v.placa = current_setting('t.pl')) x), false);
update viajes set peso_salida_kg = coalesce(peso_salida_kg, 12000), hora_salida = coalesce(hora_salida, now()) where placa = current_setting('t.pl') and peso_salida_kg is null;
select pg_temp.probar('bascula', '1a entrada de la placa (afuera)', format('insert into viajes(acopio_id, placa, proveedor_id, mina_id, tipo_declarado, peso_entrada_kg) values (%L, %L, %L, %L, ''MV'', 40000)', current_setting('t.a1'), current_setting('t.pl'), (current_setting('t.vh')::json->>'proveedor_id'), (current_setting('t.vh')::json->>'mina_id')), 'permitido');
select pg_temp.probar('bascula', '2a entrada con el camión adentro', format('insert into viajes(acopio_id, placa, proveedor_id, mina_id, tipo_declarado, peso_entrada_kg) values (%L, %L, %L, %L, ''MV'', 41000)', current_setting('t.a1'), current_setting('t.pl'), (current_setting('t.vh')::json->>'proveedor_id'), (current_setting('t.vh')::json->>'mina_id')), 'bloqueado');
select pg_temp.probar('bascula', 'pesaje de salida del camión', format('update viajes set peso_salida_kg = 12000, hora_salida = now() where placa = %L and peso_salida_kg is null', current_setting('t.pl')), 'permitido');
select pg_temp.probar('bascula', 'nueva entrada después de salir', format('insert into viajes(acopio_id, placa, proveedor_id, mina_id, tipo_declarado, peso_entrada_kg) values (%L, %L, %L, %L, ''MV'', 41000)', current_setting('t.a1'), current_setting('t.pl'), (current_setting('t.vh')::json->>'proveedor_id'), (current_setting('t.vh')::json->>'mina_id')), 'permitido');
-- 2. Capacidad del horno (120 t)
select set_config('t.h', (select id::text from hornos where acopio_id = current_setting('t.a1')::uuid and id not in (select horno_id from cargues_horno where fin is null) order by nombre limit 1), false);
select pg_temp.probar('patio', 'abrir cargue', format('insert into cargues_horno(acopio_id, horno_id) values (%L, %L)', current_setting('t.a1'), current_setting('t.h')), 'permitido');
select set_config('t.c', (select id::text from cargues_horno where horno_id = current_setting('t.h')::uuid and fin is null), false);
select set_config('t.p', (select id::text from pilas where acopio_id = current_setting('t.a1')::uuid and tipo_id = 'MV'), false);
select pg_temp.probar('patio', 'cargar 100 t (cabe)', format('insert into salidas_pila(acopio_id, pila_id, kg, destino, cargue_id) values (%L, %L, 100000, ''horno'', %L)', current_setting('t.a1'), current_setting('t.p'), current_setting('t.c')), 'permitido');
select pg_temp.probar('patio', 'agregar 25 t (pasa de 120 t)', format('insert into salidas_pila(acopio_id, pila_id, kg, destino, cargue_id) values (%L, %L, 25000, ''horno'', %L)', current_setting('t.a1'), current_setting('t.p'), current_setting('t.c')), 'bloqueado');
select pg_temp.probar('patio', 'agregar 20 t (justo 120 t)', format('insert into salidas_pila(acopio_id, pila_id, kg, destino, cargue_id) values (%L, %L, 20000, ''horno'', %L)', current_setting('t.a1'), current_setting('t.p'), current_setting('t.c')), 'permitido');
select 'carbón en el cargue (debe ser 120000)', carbon_kg from cargues_horno where id = current_setting('t.c')::uuid;
-- 3. Reglas del día del análisis
-- Viaje propio sin análisis (la demo puede no tener ninguno pendiente, p. ej. temprano en la mañana)
insert into viajes(acopio_id, placa, proveedor_id, mina_id, tipo_declarado, peso_entrada_kg, peso_salida_kg, hora_salida)
select ve.acopio_id, ve.placa, ve.proveedor_id, ve.mina_id, 'MV', 40000, 12500, now() from vehiculos ve join proveedores p on p.id = ve.proveedor_id join minas m on m.id = ve.mina_id
where ve.acopio_id = current_setting('t.a1')::uuid and ve.placa <> current_setting('t.pl') and p.rucom_vence >= current_date and m.titulo_vence >= current_date
  and not exists (select 1 from viajes x where x.placa = ve.placa and x.peso_salida_kg is null) order by ve.placa limit 1;
select set_config('t.v', (select v.id from viajes v left join analisis_lab a on a.viaje_id = v.id where v.acopio_id = current_setting('t.a1')::uuid and a.viaje_id is null and v.liquidacion_id is null and v.placa <> current_setting('t.pl') order by v.hora_entrada desc limit 1), false);
select pg_temp.probar('laboratorio', 'analizar (humedad 10,5)', format('insert into analisis_lab(viaje_id, humedad, cenizas, volatiles, azufre, poder_calorifico, fsi) values (%L, 10.5, 8, 27, 0.7, 7500, 7)', current_setting('t.v')), 'permitido');
select 'castigo inicial', castigo_pct, precio_ton, reglas_usadas->>'castigo_humedad_por_punto' from analisis_lab where viaje_id = current_setting('t.v');
update configuracion set valor = jsonb_set(valor, '{castigo_humedad_por_punto}', '5') where acopio_id = current_setting('t.a1')::uuid and clave = 'reglas_calidad';
update especificaciones set humedad_max = humedad_max - 2, precio_ton = precio_ton + 100000 where acopio_id = current_setting('t.a1')::uuid and tipo_id = 'MV';
select pg_temp.probar('admin', 'corregir el análisis (humedad 11,0)', format('update analisis_lab set humedad = 11.0 where viaje_id = %L', current_setting('t.v')), 'permitido');
select 'castigo corregido (reglas del día: (11-8)x1 = 3)', castigo_pct, precio_ton from analisis_lab where viaje_id = current_setting('t.v');
select 'análisis viejos sin reglas guardadas (debe ser 0)', count(*) from analisis_lab where reglas_usadas is null or specs_usadas is null;
-- 4. Hornos: solo admin
select pg_temp.probar('patio', 'crear un horno', format('insert into hornos(acopio_id, nombre, capacidad_t) values (%L, ''Horno patio'', 50)', current_setting('t.a1')), 'bloqueado');
select pg_temp.probar('gerente', 'crear un horno', format('insert into hornos(acopio_id, nombre, capacidad_t) values (%L, ''Horno gerente'', 50)', current_setting('t.a1')), 'bloqueado');
select pg_temp.probar('admin', 'crear un horno', format('insert into hornos(acopio_id, nombre, capacidad_t) values (%L, ''Horno admin'', 50)', current_setting('t.a1')), 'permitido');
select pg_temp.probar('patio', 'borrar un horno', 'delete from hornos where nombre = ''Horno admin''', 'sin efecto');
select pg_temp.probar('admin', 'borrar un horno', 'delete from hornos where nombre = ''Horno admin''', 'permitido');
select pg_temp.probar('patio', 've los hornos', 'select 1 from hornos', 'permitido');
