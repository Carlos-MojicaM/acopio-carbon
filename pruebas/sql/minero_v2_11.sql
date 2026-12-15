-- Prueba de supabase/v2_11_acceso_minero.sql en la base local (después de crear_bd_prueba.sh, v2.7 a v2.10 y v2.11).
-- Crea un dueño (todo su proveedor) y un ingeniero (una sola mina), cierra y paga una liquidación como contabilidad
-- y compara lo que devuelven las funciones del minero con la cuenta hecha directo en las tablas.
\set ON_ERROR_STOP 0
\pset tuples_only on
\pset format unaligned
\pset fieldsep ' | '
select set_config('t.a1', (select id::text from acopios order by codigo limit 1), false);
-- proveedor con más viajes y la mina con más viajes de ese proveedor
select set_config('t.pr', (select proveedor_id::text from viajes where acopio_id=current_setting('t.a1')::uuid group by 1 order by count(*) desc limit 1), false);
select set_config('t.mi', (select mina_id::text from viajes where proveedor_id=current_setting('t.pr')::uuid group by 1 order by count(*) desc limit 1), false);
select set_config('t.otro', (select id::text from proveedores where acopio_id=current_setting('t.a1')::uuid and id<>current_setting('t.pr')::uuid limit 1), false);
select set_config('t.mina_otro', (select id::text from minas where proveedor_id=current_setting('t.otro')::uuid limit 1), false);
insert into auth.users values ('00000000-0000-0000-0000-000000000101','dueno@t.co'),('00000000-0000-0000-0000-000000000102','ingeniero@t.co') on conflict do nothing;
-- usuarios de rol (1 admin, 6 contabilidad) los crea crear_bd_prueba.sh con roles.sql
create or replace function pg_temp.p(uid text, prueba text, orden text, esperado text) returns text language plpgsql as $$
declare n bigint; r text; begin
  begin perform set_config('request.jwt.sub', uid, true); set local role authenticated; execute orden; get diagnostics n=row_count; reset role;
    r := case when n>0 then 'PERMITIDO ('||n||')' else 'sin efecto (0)' end;
  exception when others then reset role; r := 'bloqueado: '||left(sqlerrm,90); end;
  return prueba||' | '||r||' | esperado: '||esperado; end $$;

select '=== 1. Crear usuarios mineros (como administrador del acopio)';
select pg_temp.p('00000000-0000-0000-0000-000000000001','admin crea dueño (proveedor, todas las minas)',
  format('insert into perfiles(id,nombre,email,rol,acopio_id,proveedor_id,activo) values (%L,''Dueño Prueba'',''dueno@t.co'',''minero'',%L,%L,true)','00000000-0000-0000-0000-000000000101',current_setting('t.a1'),current_setting('t.pr')),'permitido');
select pg_temp.p('00000000-0000-0000-0000-000000000001','admin crea ingeniero (una mina)',
  format('insert into perfiles(id,nombre,email,rol,acopio_id,proveedor_id,mina_id,activo) values (%L,''Ingeniero Prueba'',''ingeniero@t.co'',''minero'',%L,%L,%L,true)','00000000-0000-0000-0000-000000000102',current_setting('t.a1'),current_setting('t.pr'),current_setting('t.mi')),'permitido');
select pg_temp.p('00000000-0000-0000-0000-000000000001','minero sin proveedor',
  format('insert into perfiles(id,nombre,rol,acopio_id,activo) values (gen_random_uuid(),''X'',''minero'',%L,true)',current_setting('t.a1')),'bloqueado');
select pg_temp.p('00000000-0000-0000-0000-000000000001','minero con mina de otro proveedor',
  format('update perfiles set mina_id=%L where id=%L',current_setting('t.mina_otro'),'00000000-0000-0000-0000-000000000102'),'bloqueado');
select pg_temp.p('00000000-0000-0000-0000-000000000001','báscula con proveedor asignado',
  format('update perfiles set proveedor_id=%L where id=%L',current_setting('t.pr'),'00000000-0000-0000-0000-000000000003'),'bloqueado');
select pg_temp.p('00000000-0000-0000-0000-000000000003','báscula crea un minero','insert into perfiles(id,nombre,rol,acopio_id,proveedor_id,activo) values (gen_random_uuid(),''X'',''minero'','''||current_setting('t.a1')||''','''||current_setting('t.pr')||''',true)','bloqueado');

select '=== 2. Contabilidad liquida y paga el proveedor (30 días)';
select set_config('request.jwt.sub','00000000-0000-0000-0000-000000000006',false);
set role authenticated;
select set_config('t.liq', public.cerrar_liquidacion(current_setting('t.a1')::uuid, current_setting('t.pr')::uuid, current_date-29, current_date)::text, false);
select public.marcar_liquidacion_pagada(current_setting('t.liq')::uuid);
reset role;
select 'liquidación', numero, viajes, toneladas, valor_neto, estado from liquidaciones where id=current_setting('t.liq')::uuid;

select '=== 3. Lo que ve el dueño';
select set_config('request.jwt.sub','00000000-0000-0000-0000-000000000101',false);
set role authenticated;
select 'tablas directas (todo debe ser 0)', 'viajes='||(select count(*) from viajes)||' lab='||(select count(*) from analisis_lab)||' liq='||(select count(*) from liquidaciones)
  ||' prov='||(select count(*) from proveedores)||' minas='||(select count(*) from minas)||' veh='||(select count(*) from vehiculos)||' pilas='||(select count(*) from pilas)
  ||' saldo='||(select count(*) from pilas_saldo)||' salidas='||(select count(*) from salidas_pila)||' origen='||(select count(*) from salidas_origen)
  ||' hornos='||(select count(*) from hornos)||' cargues='||(select count(*) from cargues_horno)||' specs='||(select count(*) from especificaciones)
  ||' config='||(select count(*) from configuracion)||' pesajes='||(select count(*) from pesajes_bascula)||' perfiles(solo el suyo)='||(select count(*) from perfiles);
select 'minero_info', proveedor, coalesce(mina,'(todas)'), acopio from public.minero_info();
create temp table d_v as select * from public.minero_viajes(current_date-29);
create temp table d_l as select * from public.minero_liquidaciones();
reset role;
select 'dueño: viajes 30 días (función = tabla)', (select count(*) from d_v), (select count(*) from viajes where proveedor_id=current_setting('t.pr')::uuid and fecha>=current_date-29);
select 'dueño: viajes de OTRO proveedor (debe ser 0)', count(*) from d_v x join viajes v on v.id=x.id where v.proveedor_id<>current_setting('t.pr')::uuid;
select 'dueño: rechazados (función = tabla)', (select count(*) from d_v where semaforo='R'),
  (select count(*) from viajes v join analisis_lab l on l.viaje_id=v.id where v.proveedor_id=current_setting('t.pr')::uuid and v.fecha>=current_date-29 and l.semaforo='R');
select 'dueño: rechazados sin motivo (debe ser 0)', count(*) from d_v where semaforo='R' and motivo is null;
select 'dueño: castigados sin motivo (debe ser 0)', count(*) from d_v where semaforo='A' and motivo is null;
select 'ejemplo rechazo', id, castigo_pct, motivo from d_v where semaforo='R' limit 2;
select 'ejemplo castigo', id, castigo_pct, motivo from d_v where semaforo='A' limit 2;
select 'dueño: liquidación (suma por viaje = valor de la liquidación)', l.numero, l.viajes, l.valor, l.total_liquidacion, q.valor_neto,
  case when abs(l.valor-q.valor_neto)<=0.05 and abs((select sum(valor) from d_v where liquidacion=l.numero)-q.valor_neto)<=1 then 'CUADRA' else 'NO CUADRA' end, l.estado
  from d_l l join liquidaciones q on q.numero=l.numero where q.id=current_setting('t.liq')::uuid;
select 'dueño: viajes liquidados sin valor (debe ser 0)', count(*) from d_v where liquidacion is not null and valor is null;
select 'dueño: viajes sin liquidar con valor (debe ser 0)', count(*) from d_v where liquidacion is null and valor is not null;

select '=== 4. Lo que ve el ingeniero (una mina)';
select set_config('request.jwt.sub','00000000-0000-0000-0000-000000000102',false);
set role authenticated;
select 'minero_info', proveedor, coalesce(mina,'(todas)') from public.minero_info();
create temp table i_v as select * from public.minero_viajes(current_date-29);
create temp table i_l as select * from public.minero_liquidaciones();
select 'tablas directas viajes/liq (0)', (select count(*) from viajes), (select count(*) from liquidaciones);
reset role;
select 'ingeniero: viajes (función = tabla de su mina)', (select count(*) from i_v), (select count(*) from viajes where mina_id=current_setting('t.mi')::uuid and fecha>=current_date-29);
select 'ingeniero: viajes de otra mina (debe ser 0)', count(*) from i_v x join viajes v on v.id=x.id where v.mina_id<>current_setting('t.mi')::uuid;
select 'ingeniero: su parte de la liquidación (= suma de sus viajes); total oculto', numero, viajes, valor, coalesce(total_liquidacion::text,'(oculto)'),
  case when abs(valor-(select coalesce(sum(valor),0) from i_v where liquidacion=i_l.numero))<=1 then 'CUADRA' else 'NO CUADRA' end from i_l;

select '=== 5. Otros límites';
select pg_temp.p('00000000-0000-0000-0000-000000000101','minero registra un viaje',format('insert into viajes(acopio_id,placa,proveedor_id,mina_id,tipo_declarado,peso_entrada_kg) values (%L,''ZZZ999'',%L,%L,''MV'',40000)',current_setting('t.a1'),current_setting('t.pr'),current_setting('t.mi')),'bloqueado');
select pg_temp.p('00000000-0000-0000-0000-000000000101','minero cambia su proveedor',format('update perfiles set proveedor_id=%L where id=%L',current_setting('t.otro'),'00000000-0000-0000-0000-000000000101'),'sin efecto');
select pg_temp.p('00000000-0000-0000-0000-000000000101','minero marca su liquidación pagada',format('select public.marcar_liquidacion_pagada(%L)',current_setting('t.liq')),'bloqueado');
select pg_temp.p('00000000-0000-0000-0000-000000000001','admin pide minero_viajes (no es minero)','select * from public.minero_viajes(current_date-29)','sin efecto');
update perfiles set activo=false where id='00000000-0000-0000-0000-000000000101';
select pg_temp.p('00000000-0000-0000-0000-000000000101','dueño desactivado pide sus viajes','select * from public.minero_viajes(current_date-29)','sin efecto');
update perfiles set activo=true where id='00000000-0000-0000-0000-000000000101';
