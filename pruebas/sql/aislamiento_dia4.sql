-- Día 4 · Aislamiento entre empresas con las reglas reales (RLS + triggers) en la base local t26.
-- Correr después de:
--   bash pruebas/sql/crear_bd_prueba.sh
--   sudo -u postgres psql -q -d t26 -f supabase/v2_7_seguridad_y_pagos.sql -f supabase/reglas_v2_8.sql -f supabase/v2_9_hornos_y_trazabilidad.sql
--   sudo -u postgres psql -d t26 -f pruebas/sql/aislamiento_dia4.sql
-- Crea una 2ª empresa (E2, acopio Tunja) con datos hechos por sus propios usuarios y prueba que nadie de la empresa demo (E1)
-- vea ni cambie nada de E2, y al revés. "PERMITIDO" o un número > 0 donde se esperaba 0/bloqueado es un hallazgo.
\set ON_ERROR_STOP 0
\pset tuples_only on
\pset format unaligned
\pset fieldsep ' | '

create temp table u(clave text primary key, id uuid);
insert into u values ('admin','00000000-0000-0000-0000-000000000001'),('gerente','00000000-0000-0000-0000-000000000002'),('bascula','00000000-0000-0000-0000-000000000003'),
 ('laboratorio','00000000-0000-0000-0000-000000000004'),('patio','00000000-0000-0000-0000-000000000005'),('contabilidad','00000000-0000-0000-0000-000000000006'),
 ('admin_emp','00000000-0000-0000-0000-000000000007'),('gerente_emp','00000000-0000-0000-0000-000000000008'),('super','00000000-0000-0000-0000-000000000009'),
 ('B.admin','00000000-0000-0000-0000-000000000011'),('B.gerente','00000000-0000-0000-0000-000000000012'),('B.bascula','00000000-0000-0000-0000-000000000013'),
 ('B.laboratorio','00000000-0000-0000-0000-000000000014'),('B.patio','00000000-0000-0000-0000-000000000015'),('B.contabilidad','00000000-0000-0000-0000-000000000016'),
 ('B.admin_emp','00000000-0000-0000-0000-000000000017'),('B.gerente_emp','00000000-0000-0000-0000-000000000018'),('B.inactivo','00000000-0000-0000-0000-000000000019');
grant select on u to authenticated;
create or replace function pg_temp.v(k text) returns text language sql as $$ select current_setting('t.'||k) $$;
-- Ejecuta una orden como un usuario; si devuelve un id lo guarda en t.<guardar>.
create or replace function pg_temp.probar(quien text, prueba text, orden text, esperado text, guardar text default null) returns text language plpgsql as $$
declare n bigint; res text; id text;
begin
  begin
    perform set_config('request.jwt.sub', (select u.id::text from u where clave = quien), true);
    set local role authenticated;
    if guardar is not null then execute orden into id; perform set_config('t.'||guardar, coalesce(id,''), false); n := case when id is null then 0 else 1 end;
    else execute orden; get diagnostics n = row_count; end if;
    res := case when n > 0 then 'PERMITIDO (' || n || ' filas)' else 'sin efecto (0 filas)' end;
    reset role;
  exception when others then
    reset role; res := 'bloqueado: ' || left(sqlerrm, 95);
  end;
  return rpad(quien, 14) || ' | ' || prueba || ' | ' || res || ' | esperado: ' || esperado;
end $$;
-- Cuenta lo que un usuario ve de un acopio (todas las tablas, la vista pilas_saldo y las funciones de trazabilidad)
create or replace function pg_temp.ve(quien text, ac uuid, pila uuid, cargue uuid, salida uuid) returns text language plpgsql as $$
declare r text;
begin
  perform set_config('request.jwt.sub', (select u.id::text from u where clave = quien), true);
  set local role authenticated;
  select 'viajes='||(select count(*) from viajes where acopio_id=ac)||' lab='||(select count(*) from analisis_lab where acopio_id=ac)
   ||' pilas='||(select count(*) from pilas where acopio_id=ac)||' saldo='||(select count(*) from pilas_saldo where acopio_id=ac)
   ||' salidas='||(select count(*) from salidas_pila where acopio_id=ac)||' origen='||(select count(*) from salidas_origen o join viajes v on v.id=o.viaje_id where v.acopio_id=ac)
   ||' origen(todas)='||(select count(*) from salidas_origen where salida_id in (select id from salidas_pila where acopio_id=ac) or salida_id=salida)
   ||' hornos='||(select count(*) from hornos where acopio_id=ac)||' cargues='||(select count(*) from cargues_horno where acopio_id=ac)
   ||' liq='||(select count(*) from liquidaciones where acopio_id=ac)||' prov='||(select count(*) from proveedores where acopio_id=ac)
   ||' minas='||(select count(*) from minas where acopio_id=ac)||' veh='||(select count(*) from vehiculos where acopio_id=ac)
   ||' specs='||(select count(*) from especificaciones where acopio_id=ac)||' config='||(select count(*) from configuracion where acopio_id=ac)
   ||' pesajes='||(select count(*) from pesajes_bascula where acopio_id=ac)||' perfiles='||(select count(*) from perfiles where acopio_id=ac or empresa_id=(select empresa_id from acopios where id=ac))
   ||' acopio='||(select count(*) from acopios where id=ac)||' empresa='||(select count(*) from empresas e where e.id=(select empresa_id from acopios a2 where a2.id=ac))
   ||' composicion_pila='||(select count(*) from composicion_pila(pila))||' traz_cargue='||(select count(*) from trazabilidad(p_cargue=>cargue))
   ||' traz_salida='||(select count(*) from trazabilidad(p_salida=>salida)) into r;
  reset role;
  return rpad(quien, 14) || ' | ' || r;
exception when others then reset role; return rpad(quien, 14) || ' | ERROR ' || sqlerrm;
end $$;
-- La empresa (sin depender de RLS) de cada acopio, para la vista "empresa=" de arriba
grant select on acopios to authenticated;

-- ---------- Preparación (dueño de la base) ----------
select set_config('t.a1', (select id::text from acopios order by codigo limit 1), false);
select set_config('t.e1', (select empresa_id::text from acopios where id = pg_temp.v('a1')::uuid), false);
insert into auth.users select id, clave||'@t.co' from u where clave not in ('admin','gerente','bascula','laboratorio','patio','contabilidad') on conflict do nothing;
insert into perfiles(id,nombre,rol,empresa_id,activo) values ((select id from u where clave='admin_emp'),'T admin_empresa E1','admin_empresa',pg_temp.v('e1')::uuid,true),
  ((select id from u where clave='gerente_emp'),'T gerente_empresa E1','gerente_empresa',pg_temp.v('e1')::uuid,true) on conflict (id) do nothing;
insert into perfiles(id,nombre,rol,activo) values ((select id from u where clave='super'),'T super','superadmin',true) on conflict (id) do nothing;
-- Empresa 2 y su acopio (el trigger al_crear_acopio crea precios, pilas y configuración)
insert into empresas(nit,nombre,modulo_hornos) values ('900.777.888-1','Carbones Aislados SAS',true);
select set_config('t.e2', (select id::text from empresas where nit='900777888'), false);
insert into acopios(empresa_id,nombre,municipio,nit) values (pg_temp.v('e2')::uuid,'Acopio Tunja','Tunja','900777888');
select set_config('t.b1', (select id::text from acopios where empresa_id = pg_temp.v('e2')::uuid), false);
\echo === 0. Acopio nuevo de la empresa nueva (lo que crea la base sola)
select 'código '||codigo||', especificaciones='||(select count(*) from especificaciones where acopio_id=a.id)||', pilas='||(select count(*) from pilas where acopio_id=a.id)||', configuración='||(select count(*) from configuracion where acopio_id=a.id)||' (esperado TUN01, 4, 4, 2)' from acopios a where id = pg_temp.v('b1')::uuid;
insert into perfiles(id,nombre,rol,acopio_id,activo) select id,'T '||clave,substr(clave,3),pg_temp.v('b1')::uuid,true from u where clave in ('B.admin','B.gerente','B.bascula','B.laboratorio','B.patio','B.contabilidad');
insert into perfiles(id,nombre,rol,acopio_id,activo) values ((select id from u where clave='B.inactivo'),'T inactivo','admin',pg_temp.v('b1')::uuid,false);
insert into perfiles(id,nombre,rol,empresa_id,activo) values ((select id from u where clave='B.admin_emp'),'T admin_empresa E2','admin_empresa',pg_temp.v('e2')::uuid,true),
  ((select id from u where clave='B.gerente_emp'),'T gerente_empresa E2','gerente_empresa',pg_temp.v('e2')::uuid,true);
select set_config('t.pb', (select id::text from pilas where acopio_id = pg_temp.v('b1')::uuid and tipo_id='MV'), false);
select set_config('t.pa', (select p.id::text from pilas p join pilas_saldo s on s.pila_id=p.id where p.acopio_id = pg_temp.v('a1')::uuid and p.tipo_id='MV' order by s.entradas_kg-s.salidas_kg desc limit 1), false);

\echo === 1. La empresa 2 trabaja con sus propios usuarios (deben quedar PERMITIDO)
-- v2.11: proveedores, minas y vehículos los crea el administrador de la empresa
select pg_temp.probar('B.admin_emp','proveedor de Tunja',format($q$insert into proveedores(acopio_id,nombre,nit,rucom,rucom_vence) values(%L,'Minas de Tunja','901000111','RUC-T1',current_date+200) returning id$q$,pg_temp.v('b1')),'permitido','provb');
select pg_temp.probar('B.admin_emp','mina de Tunja',format($q$insert into minas(acopio_id,proveedor_id,nombre,titulo,municipio,titulo_vence,tipos,tipo_defecto) values(%L,%L,'Mina Tunja','TIT-T1','Tunja',current_date+300,'{MV}','MV') returning id$q$,pg_temp.v('b1'),pg_temp.v('provb')),'permitido','minab');
select pg_temp.probar('B.admin_emp','4 vehículos de Tunja',format($q$insert into vehiculos(acopio_id,placa,proveedor_id,mina_id,tara_kg,clase) select %L,'TUN00'||g,%L,%L,12000,'Doble troque' from generate_series(1,4) g$q$,pg_temp.v('b1'),pg_temp.v('provb'),pg_temp.v('minab')),'permitido');
select pg_temp.probar('B.bascula','entrada de 4 camiones',format($q$insert into viajes(acopio_id,placa,proveedor_id,mina_id,tipo_declarado,peso_entrada_kg) select %L,'TUN00'||g,%L,%L,'MV',30000+g*100 from generate_series(1,4) g$q$,pg_temp.v('b1'),pg_temp.v('provb'),pg_temp.v('minab')),'permitido');
select pg_temp.probar('B.bascula','salida de los 4',format($q$update viajes set peso_salida_kg=12000, hora_salida=now() where acopio_id=%L$q$,pg_temp.v('b1')),'permitido');
select pg_temp.probar('B.patio','descargar en la pila MV',format($q$update viajes set pila_id=%L where acopio_id=%L$q$,pg_temp.v('pb'),pg_temp.v('b1')),'permitido');
select pg_temp.probar('B.laboratorio','4 análisis',format($q$insert into analisis_lab(viaje_id,acopio_id,humedad,cenizas,volatiles,azufre,fsi,poder_calorifico) select id,acopio_id,6,8,26,0.7,7,7500 from viajes where acopio_id=%L$q$,pg_temp.v('b1')),'permitido');
select pg_temp.probar('B.patio','venta de 20 t',format($q$insert into salidas_pila(acopio_id,pila_id,kg,destino,cliente) values(%L,%L,20000,'venta','Cliente Tunja') returning id$q$,pg_temp.v('b1'),pg_temp.v('pb')),'permitido','salb');
select pg_temp.probar('B.admin','horno de Tunja',format($q$insert into hornos(acopio_id,nombre,capacidad_t) values(%L,'Horno T1',60) returning id$q$,pg_temp.v('b1')),'permitido','hb');
select pg_temp.probar('B.patio','cargue del horno',format($q$insert into cargues_horno(acopio_id,horno_id,inicio) values(%L,%L,now()) returning id$q$,pg_temp.v('b1'),pg_temp.v('hb')),'permitido','cb');
select pg_temp.probar('B.patio','15 t de la pila al cargue',format($q$insert into salidas_pila(acopio_id,pila_id,kg,destino,cargue_id) values(%L,%L,15000,'horno',%L)$q$,pg_temp.v('b1'),pg_temp.v('pb'),pg_temp.v('cb')),'permitido');
select pg_temp.probar('B.contabilidad','liquidación del proveedor',format($q$select cerrar_liquidacion(%L,%L,current_date-1,current_date)$q$,pg_temp.v('b1'),pg_temp.v('provb')),'permitido','liqb');
select set_config('t.vb', (select id from viajes where acopio_id = pg_temp.v('b1')::uuid order by id limit 1), false);
-- un 5º camión de Tunja pesado a la entrada y a la salida, sin pila ni análisis (para las pruebas de mezclar pilas y análisis)
select pg_temp.probar('B.admin_emp','5º vehículo (v2.11: lo registra el administrador de la empresa)',format($q$insert into vehiculos(acopio_id,placa,proveedor_id,mina_id,tara_kg,clase) values(%L,'TUN005',%L,%L,12000,'Doble troque')$q$,pg_temp.v('b1'),pg_temp.v('provb'),pg_temp.v('minab')),'permitido');
select pg_temp.probar('B.bascula','5º camión (sin pila ni análisis)',format($q$insert into viajes(acopio_id,placa,proveedor_id,mina_id,tipo_declarado,peso_entrada_kg,peso_salida_kg) values(%L,'TUN005',%L,%L,'MV',31000,12000) returning id$q$,pg_temp.v('b1'),pg_temp.v('provb'),pg_temp.v('minab')),'permitido','vb5');
-- Lo mismo mínimo en Samacá (E1) para la prueba al revés
select pg_temp.probar('patio','Samacá: venta de 10 t',format($q$insert into salidas_pila(acopio_id,pila_id,kg,destino,cliente) values(%L,%L,10000,'venta','Cliente Samacá') returning id$q$,pg_temp.v('a1'),pg_temp.v('pa')),'permitido','sala');
select set_config('t.ha', (select id::text from hornos h where acopio_id = pg_temp.v('a1')::uuid and not exists(select 1 from cargues_horno c where c.horno_id=h.id and c.fin is null) order by nombre limit 1), false);
select pg_temp.probar('patio','Samacá: cargue',format($q$insert into cargues_horno(acopio_id,horno_id,inicio) values(%L,%L,now()) returning id$q$,pg_temp.v('a1'),pg_temp.v('ha')),'permitido','ca');
select pg_temp.probar('patio','Samacá: 20 t al cargue',format($q$insert into salidas_pila(acopio_id,pila_id,kg,destino,cargue_id) values(%L,%L,20000,'horno',%L)$q$,pg_temp.v('a1'),pg_temp.v('pa'),pg_temp.v('ca')),'permitido');
select set_config('t.pva', (select v.proveedor_id::text from viajes v join analisis_lab l on l.viaje_id=v.id where v.acopio_id=pg_temp.v('a1')::uuid and v.liquidacion_id is null and v.peso_salida_kg is not null and v.pila_id is not null group by 1 order by count(*) desc limit 1), false);
select pg_temp.probar('contabilidad','Samacá: liquidación',format($q$select cerrar_liquidacion(%L,%L,current_date-29,current_date)$q$,pg_temp.v('a1'),pg_temp.v('pva')),'permitido','liqa');
select set_config('t.va', (select id from viajes where acopio_id = pg_temp.v('a1')::uuid and pila_id is not null order by id limit 1), false);

\echo === 2. Lo que cada usuario de la EMPRESA 1 ve de la empresa 2 (todo debe ser 0)
select pg_temp.ve(c, pg_temp.v('b1')::uuid, pg_temp.v('pb')::uuid, pg_temp.v('cb')::uuid, pg_temp.v('salb')::uuid) from unnest(array['admin','gerente','bascula','laboratorio','patio','contabilidad','admin_emp','gerente_emp']) c;
\echo --- control: lo que ven de su propia empresa (debe ser > 0 donde su rol tiene acceso)
select pg_temp.ve(c, pg_temp.v('a1')::uuid, pg_temp.v('pa')::uuid, pg_temp.v('ca')::uuid, pg_temp.v('sala')::uuid) from unnest(array['admin','patio','admin_emp','gerente_emp']) c;
\echo === 3. Lo que cada usuario de la EMPRESA 2 ve de la empresa 1 (todo debe ser 0)
select pg_temp.ve(c, pg_temp.v('a1')::uuid, pg_temp.v('pa')::uuid, pg_temp.v('ca')::uuid, pg_temp.v('sala')::uuid) from unnest(array['B.admin','B.gerente','B.bascula','B.laboratorio','B.patio','B.contabilidad','B.admin_emp','B.gerente_emp']) c;
\echo --- control: lo que ven de su propia empresa
select pg_temp.ve(c, pg_temp.v('b1')::uuid, pg_temp.v('pb')::uuid, pg_temp.v('cb')::uuid, pg_temp.v('salb')::uuid) from unnest(array['B.admin','B.patio','B.admin_emp','B.gerente_emp']) c;
\echo --- superadmin ve las dos
select pg_temp.ve('super', pg_temp.v('b1')::uuid, pg_temp.v('pb')::uuid, pg_temp.v('cb')::uuid, pg_temp.v('salb')::uuid);

\echo === 4. Cambios desde la empresa 1 sobre datos de la empresa 2 (todo debe quedar "sin efecto" o "bloqueado")
select pg_temp.probar(c,'cambiar placa de un viaje de Tunja',format($q$update viajes set placa=placa where id=%L$q$,pg_temp.v('vb')),'sin efecto') from unnest(array['admin','bascula','patio','admin_emp']) c;
select pg_temp.probar(c,'borrar un viaje de Tunja',format($q$delete from viajes where id=%L$q$,pg_temp.v('vb')),'sin efecto') from unnest(array['admin','admin_emp']) c;
select pg_temp.probar(c,'cambiar análisis de Tunja',format($q$update analisis_lab set cenizas=20 where viaje_id=%L$q$,pg_temp.v('vb')),'sin efecto') from unnest(array['laboratorio','admin','admin_emp']) c;
select pg_temp.probar('laboratorio','análisis nuevo al 5º viaje de Tunja (con el acopio de Samacá)',format($q$insert into analisis_lab(viaje_id,acopio_id,humedad,cenizas,volatiles,azufre,fsi) values(%L,%L,6,8,26,.7,7)$q$,pg_temp.v('vb5'),pg_temp.v('a1')),'bloqueado');
select pg_temp.probar(c,'cambiar capacidad de la pila de Tunja',format($q$update pilas set capacidad_t=1 where id=%L$q$,pg_temp.v('pb')),'sin efecto') from unnest(array['patio','admin_emp']) c;
select pg_temp.probar('patio','salida de la pila de Tunja (acopio Tunja)',format($q$insert into salidas_pila(acopio_id,pila_id,kg,destino,cliente) values(%L,%L,1000,'venta','x')$q$,pg_temp.v('b1'),pg_temp.v('pb')),'bloqueado');
select pg_temp.probar('patio','salida en Samacá que apunta a la pila de Tunja',format($q$insert into salidas_pila(acopio_id,pila_id,kg,destino,cliente) values(%L,%L,1000,'venta','x') returning id$q$,pg_temp.v('a1'),pg_temp.v('pb')),'bloqueado','x1');
select pg_temp.probar('patio','descargar un viaje de Samacá en la pila de Tunja',format($q$update viajes set pila_id=%L where id=(select id from viajes v where acopio_id=%L and liquidacion_id is null and not exists(select 1 from salidas_origen o where o.viaje_id=v.id) order by id desc limit 1)$q$,pg_temp.v('pb'),pg_temp.v('a1')),'bloqueado');
select pg_temp.probar('patio','cargue en Samacá con el horno de Tunja',format($q$insert into cargues_horno(acopio_id,horno_id,inicio) values(%L,%L,now()+interval '1 minute') returning id$q$,pg_temp.v('a1'),pg_temp.v('hb')),'bloqueado','x2');
select pg_temp.probar('patio','salida de Samacá al cargue de Tunja',format($q$insert into salidas_pila(acopio_id,pila_id,kg,destino,cargue_id) values(%L,%L,1000,'horno',%L)$q$,pg_temp.v('a1'),pg_temp.v('pa'),pg_temp.v('cb')),'bloqueado');
select pg_temp.probar('bascula','viaje en Samacá con proveedor y mina de Tunja',format($q$insert into viajes(acopio_id,placa,proveedor_id,mina_id,tipo_declarado,peso_entrada_kg) values(%L,(select placa from vehiculos where acopio_id=%L limit 1),%L,%L,'MV',30000)$q$,pg_temp.v('a1'),pg_temp.v('a1'),pg_temp.v('provb'),pg_temp.v('minab')),'bloqueado');
select pg_temp.probar(c,'deshornar el cargue de Tunja',format($q$update cargues_horno set fin=now(), coque_kg=1 where id=%L$q$,pg_temp.v('cb')),'sin efecto') from unnest(array['patio','admin_emp']) c;
select pg_temp.probar('admin','cambiar horno de Tunja',format($q$update hornos set capacidad_t=1 where id=%L$q$,pg_temp.v('hb')),'sin efecto');
select pg_temp.probar(c,'marcar pagada la liquidación de Tunja (directo)',format($q$update liquidaciones set estado='pagada' where id=%L$q$,pg_temp.v('liqb')),'sin efecto') from unnest(array['contabilidad','admin_emp']) c;
select pg_temp.probar(c,'marcar pagada la liquidación de Tunja (función)',format($q$select marcar_liquidacion_pagada(%L)$q$,pg_temp.v('liqb')),'bloqueado') from unnest(array['contabilidad','admin_emp']) c;
select pg_temp.probar('contabilidad','cerrar liquidación en Tunja',format($q$select cerrar_liquidacion(%L,%L,current_date-30,current_date)$q$,pg_temp.v('b1'),pg_temp.v('provb')),'bloqueado');
select pg_temp.probar('admin_emp','cambiar logo y tema de la empresa 2',format($q$select actualizar_marca_empresa(%L,null,'oscura')$q$,pg_temp.v('e2')),'bloqueado');
select pg_temp.probar('admin_emp','borrar los datos del acopio Tunja',format($q$select borrar_datos_acopio(%L)$q$,pg_temp.v('b1')),'bloqueado');
select pg_temp.probar(c,'desactivar al administrador de Tunja',format($q$update perfiles set activo=false where id=(select id from u where clave='B.admin')$q$),'sin efecto') from unnest(array['admin','admin_emp']) c;
select pg_temp.probar('admin','crear un usuario en Tunja',format($q$insert into perfiles(id,nombre,rol,acopio_id) values((select id from u where clave='B.inactivo'),'x','admin',%L)$q$,pg_temp.v('b1')),'bloqueado');
select pg_temp.probar('admin_emp','crear un admin_empresa en la empresa 2',format($q$insert into perfiles(id,nombre,rol,empresa_id) values(gen_random_uuid(),'x','admin_empresa',%L)$q$,pg_temp.v('e2')),'bloqueado');
select pg_temp.probar('admin','pasar un usuario de Samacá a Tunja',format($q$update perfiles set acopio_id=%L where id=(select id from u where clave='bascula')$q$,pg_temp.v('b1')),'bloqueado');
select pg_temp.probar('admin_emp','suspender la empresa 2',format($q$update empresas set activo=false where id=%L$q$,pg_temp.v('e2')),'sin efecto');
select pg_temp.probar('admin_emp','encender o apagar hornos (empresa propia)',format($q$update empresas set modulo_hornos=false where id=%L$q$,pg_temp.v('e1')),'sin efecto (solo superadmin)');
select pg_temp.probar('admin','origen de la venta de Tunja',format($q$select count(*) from trazabilidad(p_salida=>%L) having count(*)>0$q$,pg_temp.v('salb')),'sin efecto');
\echo --- al revés: empresa 2 sobre Samacá
select pg_temp.probar(c,'cambiar viaje de Samacá',format($q$update viajes set placa=placa where id=%L$q$,pg_temp.v('va')),'sin efecto') from unnest(array['B.admin','B.admin_emp','B.patio']) c;
select pg_temp.probar('B.patio','salida en Tunja que apunta a la pila de Samacá',format($q$insert into salidas_pila(acopio_id,pila_id,kg,destino,cliente) values(%L,%L,1000,'venta','x') returning id$q$,pg_temp.v('b1'),pg_temp.v('pa')),'bloqueado','x3');
select pg_temp.probar('B.patio','descargar un viaje de Tunja en la pila de Samacá',format($q$update viajes set pila_id=%L where id=%L$q$,pg_temp.v('pa'),pg_temp.v('vb5')),'bloqueado');
select pg_temp.probar('B.contabilidad','marcar pagada la liquidación de Samacá',format($q$select marcar_liquidacion_pagada(%L)$q$,pg_temp.v('liqa')),'bloqueado');
\echo --- ¿quedó algo mezclado? (esperado 0 en todo)
select 'salidas de un acopio con pila de otro acopio: '||count(*) from salidas_pila s join pilas p on p.id=s.pila_id where p.acopio_id<>s.acopio_id;
select 'viajes en una pila de otro acopio: '||count(*) from viajes v join pilas p on p.id=v.pila_id where p.acopio_id<>v.acopio_id;
select 'cargues con horno de otro acopio: '||count(*) from cargues_horno c join hornos h on h.id=c.horno_id where h.acopio_id<>c.acopio_id;
select 'origen de una salida con viajes de otro acopio: '||count(*) from salidas_origen o join salidas_pila s on s.id=o.salida_id join viajes v on v.id=o.viaje_id where v.acopio_id<>s.acopio_id;
select 'análisis con acopio distinto al del viaje: '||count(*) from analisis_lab l join viajes v on v.id=l.viaje_id where l.acopio_id<>v.acopio_id;
select 'viajes con proveedor de otro acopio: '||count(*) from viajes v join proveedores p on p.id=v.proveedor_id where p.acopio_id<>v.acopio_id;
select 'liquidaciones de Tunja pagadas: '||count(*) from liquidaciones where acopio_id=pg_temp.v('b1')::uuid and estado='pagada';

\echo === 5. Usuario DESACTIVADO (administrador de Tunja con activo=false): no debe ver nada
select pg_temp.ve('B.inactivo', pg_temp.v('b1')::uuid, pg_temp.v('pb')::uuid, pg_temp.v('cb')::uuid, pg_temp.v('salb')::uuid);
select pg_temp.probar('B.inactivo','registrar un viaje',format($q$insert into viajes(acopio_id,placa,proveedor_id,mina_id,tipo_declarado,peso_entrada_kg) values(%L,'TUN004',%L,%L,'MV',30000)$q$,pg_temp.v('b1'),pg_temp.v('provb'),pg_temp.v('minab')),'bloqueado');
select pg_temp.probar('B.inactivo','reactivarse a sí mismo',$q$update perfiles set activo=true where id=(select id from u where clave='B.inactivo')$q$,'sin efecto');
select pg_temp.probar('B.inactivo','ver su propio perfil',$q$select id::text from perfiles where id=(select id from u where clave='B.inactivo')$q$,'(la App lo necesita para decir "Sin acceso")','yo');
\echo --- desactivar a un usuario activo (el admin de Tunja desactiva a su báscula) y probar
select pg_temp.probar('B.admin','desactivar a la báscula',$q$update perfiles set activo=false where id=(select id from u where clave='B.bascula')$q$,'permitido');
select pg_temp.ve('B.bascula', pg_temp.v('b1')::uuid, pg_temp.v('pb')::uuid, pg_temp.v('cb')::uuid, pg_temp.v('salb')::uuid);
select pg_temp.probar('B.bascula','pesar una salida estando desactivado',format($q$update viajes set peso_salida_kg=12000 where acopio_id=%L and peso_salida_kg is null$q$,pg_temp.v('b1')),'sin efecto');
select pg_temp.probar('B.admin','reactivar a la báscula',$q$update perfiles set activo=true where id=(select id from u where clave='B.bascula')$q$,'permitido');

\echo === 6. Suspender la EMPRESA 2 y el ACOPIO Tunja (superadmin)
select pg_temp.probar('super','suspender empresa 2',format($q$update empresas set activo=false where id=%L$q$,pg_temp.v('e2')),'permitido');
select pg_temp.ve(c, pg_temp.v('b1')::uuid, pg_temp.v('pb')::uuid, pg_temp.v('cb')::uuid, pg_temp.v('salb')::uuid) from unnest(array['B.admin','B.admin_emp','B.gerente_emp']) c;
select pg_temp.probar('B.bascula','registrar viaje con la empresa suspendida',format($q$insert into viajes(acopio_id,placa,proveedor_id,mina_id,tipo_declarado,peso_entrada_kg) values(%L,'TUN004',%L,%L,'MV',30000)$q$,pg_temp.v('b1'),pg_temp.v('provb'),pg_temp.v('minab')),'bloqueado');
select pg_temp.probar('super','reactivar empresa 2',format($q$update empresas set activo=true where id=%L$q$,pg_temp.v('e2')),'permitido');
select pg_temp.probar('super','suspender acopio Tunja',format($q$update acopios set activo=false where id=%L$q$,pg_temp.v('b1')),'permitido');
select pg_temp.ve(c, pg_temp.v('b1')::uuid, pg_temp.v('pb')::uuid, pg_temp.v('cb')::uuid, pg_temp.v('salb')::uuid) from unnest(array['B.admin','B.admin_emp']) c;
select pg_temp.probar('super','reactivar acopio Tunja',format($q$update acopios set activo=true where id=%L$q$,pg_temp.v('b1')),'permitido');
select pg_temp.ve('B.admin', pg_temp.v('b1')::uuid, pg_temp.v('pb')::uuid, pg_temp.v('cb')::uuid, pg_temp.v('salb')::uuid);
\echo --- módulo de hornos apagado (superadmin) en la empresa 2
select pg_temp.probar('super','apagar hornos de la empresa 2',format($q$update empresas set modulo_hornos=false where id=%L$q$,pg_temp.v('e2')),'permitido');
select pg_temp.probar('B.patio','salida a horno con el módulo apagado',format($q$insert into salidas_pila(acopio_id,pila_id,kg,destino,cargue_id) values(%L,%L,1000,'horno',%L)$q$,pg_temp.v('b1'),pg_temp.v('pb'),pg_temp.v('cb')),'bloqueado');
select pg_temp.probar('B.patio','venta con el módulo apagado',format($q$insert into salidas_pila(acopio_id,pila_id,kg,destino,cliente) values(%L,%L,1000,'venta','y')$q$,pg_temp.v('b1'),pg_temp.v('pb')),'permitido');
select pg_temp.probar('super','encender hornos de la empresa 2',format($q$update empresas set modulo_hornos=true where id=%L$q$,pg_temp.v('e2')),'permitido');
