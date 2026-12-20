-- Prueba de supabase/v2_12_portal_proveedor.sql (después de minero_v2_11.sql, que crea al dueño ...101 y al ingeniero ...102).
-- Compara lo que devuelven las funciones proveedor_* con la cuenta hecha directo en las tablas.
\set ON_ERROR_STOP 0
\pset tuples_only on
\pset format unaligned
\pset fieldsep ' | '
update perfiles set activo=true where id in ('00000000-0000-0000-0000-000000000101','00000000-0000-0000-0000-000000000102');
select set_config('t.a1', (select id::text from acopios order by codigo limit 1), false);
select set_config('t.a2', (select id::text from acopios where empresa_id=(select empresa_id from acopios where id=current_setting('t.a1')::uuid) and id<>current_setting('t.a1')::uuid order by codigo limit 1), false);
select set_config('t.pr', (select proveedor_id::text from perfiles where id='00000000-0000-0000-0000-000000000101'), false);
select set_config('t.mi', (select mina_id::text from perfiles where id='00000000-0000-0000-0000-000000000102'), false);
select 'segundo acopio de la misma empresa', coalesce(current_setting('t.a2'),'(ninguno)');

-- En el segundo acopio: el mismo proveedor (mismo NIT, escrito distinto), la misma mina (mismo título) y otra mina; uno con otro NIT
insert into proveedores(id,acopio_id,nombre,nit,rucom,rucom_vence) select 'aaaaaaaa-0000-0000-0000-000000000001',current_setting('t.a2')::uuid,nombre||' (2)',replace(nit,'-',' - '),'R2',current_date+200 from proveedores where id=current_setting('t.pr')::uuid;
insert into proveedores(id,acopio_id,nombre,nit,rucom,rucom_vence) values ('aaaaaaaa-0000-0000-0000-000000000002',current_setting('t.a2')::uuid,'Otro NIT','111222333','R3',current_date+200);
insert into minas(id,acopio_id,proveedor_id,nombre,titulo,municipio,titulo_vence,tipos,tipo_defecto)
  select 'bbbbbbbb-0000-0000-0000-000000000001',current_setting('t.a2')::uuid,'aaaaaaaa-0000-0000-0000-000000000001',nombre||' (2)',lower(titulo)||' ','X',current_date+300,tipos,tipo_defecto from minas where id=current_setting('t.mi')::uuid;
insert into minas(id,acopio_id,proveedor_id,nombre,titulo,municipio,titulo_vence,tipos,tipo_defecto) values
  ('bbbbbbbb-0000-0000-0000-000000000002',current_setting('t.a2')::uuid,'aaaaaaaa-0000-0000-0000-000000000001','Otra mina','ZZZ-999','X',current_date+300,array['MV'],'MV'),
  ('bbbbbbbb-0000-0000-0000-000000000003',current_setting('t.a2')::uuid,'aaaaaaaa-0000-0000-0000-000000000002','Mina otro NIT','QQQ-111','X',current_date+300,array['MV'],'MV');
insert into vehiculos(acopio_id,placa,proveedor_id,mina_id,tara_kg,clase) values
  (current_setting('t.a2')::uuid,'PRV001','aaaaaaaa-0000-0000-0000-000000000001','bbbbbbbb-0000-0000-0000-000000000001',12000,'Doble troque'),
  (current_setting('t.a2')::uuid,'PRV002','aaaaaaaa-0000-0000-0000-000000000001','bbbbbbbb-0000-0000-0000-000000000002',12000,'Doble troque'),
  (current_setting('t.a2')::uuid,'PRV003','aaaaaaaa-0000-0000-0000-000000000002','bbbbbbbb-0000-0000-0000-000000000003',12000,'Doble troque');
insert into viajes(acopio_id,placa,proveedor_id,mina_id,tipo_declarado,peso_entrada_kg,peso_salida_kg,hora_salida) values
  (current_setting('t.a2')::uuid,'PRV001','aaaaaaaa-0000-0000-0000-000000000001','bbbbbbbb-0000-0000-0000-000000000001','MV',30000,12000,now()),
  (current_setting('t.a2')::uuid,'PRV002','aaaaaaaa-0000-0000-0000-000000000001','bbbbbbbb-0000-0000-0000-000000000002','MV',31000,12000,now()),
  (current_setting('t.a2')::uuid,'PRV003','aaaaaaaa-0000-0000-0000-000000000002','bbbbbbbb-0000-0000-0000-000000000003','MV',32000,12000,now());
-- análisis de los dos viajes del mismo proveedor en el acopio 2 (quedan sin liquidar: su valor es estimado); uno con castigo
insert into analisis_lab(viaje_id,acopio_id,humedad,cenizas,volatiles,azufre,fsi)
  select id,acopio_id,6,9,27,0.6,7 from viajes where placa='PRV001' union all
  select id,acopio_id,6,10.8,27,0.6,7 from viajes where placa='PRV002';
select 'análisis acopio 2', placa, l.semaforo, l.castigo_pct, l.precio_ton from analisis_lab l join viajes v on v.id=l.viaje_id where v.placa like 'PRV%';

select '=== 1. Dueño (todo el proveedor, todos los acopios)';
select set_config('request.jwt.sub','00000000-0000-0000-0000-000000000101',false);
set role authenticated;
select 'info', proveedor, nit, coalesce(mina,'(todas)'), empresa, array_to_string(acopios,', ') from public.proveedor_info();
create temp table pv as select * from public.proveedor_viajes(current_date-89);
create temp table mv as select * from public.minero_viajes(current_date-89);
reset role;
select 'viajes del acopio 1 = los de minero_viajes', (select count(*) from pv where acopio=(select nombre from acopios where id=current_setting('t.a1')::uuid)), (select count(*) from mv),
  case when (select count(*) from pv where acopio=(select nombre from acopios where id=current_setting('t.a1')::uuid))=(select count(*) from mv) then 'CUADRA' else 'NO CUADRA' end;
select 'viajes del acopio 2 (deben ser 2: mismo NIT; el de otro NIT no)', (select count(*) from pv where acopio=(select nombre from acopios where id=current_setting('t.a2')::uuid)),
  (select count(*) from pv where placa='PRV003');
select 'báscula: entrada - salida = neto en todos', case when (select count(*) from pv where salida_kg is not null and entrada_kg-salida_kg<>neto_kg)=0 then 'BIEN' else 'MAL' end,
  'con hora de salida', (select count(*) from pv where salida_kg is not null and hora_salida is not null), 'de', (select count(*) from pv where salida_kg is not null);
select 'liquidados: valor igual al de minero_viajes', case when (select count(*) from pv join mv using(id) where mv.valor is not null and pv.valor<>mv.valor)=0
  and (select count(*) from pv where not estimado)=(select count(*) from mv where valor is not null) then 'CUADRA' else 'NO CUADRA' end;
select 'estimados = neto x precio del análisis x (1 - castigo)', (select count(*) from pv where estimado and valor is not null),
  case when (select count(*) from pv p join viajes v on v.id=p.id join analisis_lab l on l.viaje_id=v.id where p.estimado and p.valor is not null
    and p.valor<>case when l.semaforo='R' then 0 else round(v.peso_neto_kg/1000.0*l.precio_ton*(1-least(l.castigo_pct,100)/100),2) end)=0 then 'CUADRA' else 'NO CUADRA' end;
select 'rechazados valen $ 0', (select count(*) from pv where semaforo='R'), (select coalesce(sum(valor),0) from pv where semaforo='R');
select 'sin análisis no tienen valor ni precio', (select count(*) from pv where semaforo is null and (valor is not null or precio_ton is not null));
set role authenticated;
select 'liquidaciones (deben igualar a minero_liquidaciones)', (select count(*) from public.proveedor_liquidaciones()), (select count(*) from public.minero_liquidaciones()),
  case when (select coalesce(sum(valor),0) from public.proveedor_liquidaciones())=(select coalesce(sum(valor),0) from public.minero_liquidaciones()) then 'CUADRA' else 'NO CUADRA' end;
reset role;

select '=== 2. Ingeniero (una mina): ve su mina en los dos acopios (mismo título), no la otra mina';
select set_config('request.jwt.sub','00000000-0000-0000-0000-000000000102',false);
set role authenticated;
select 'info', proveedor, mina, array_to_string(acopios,', ') from public.proveedor_info();
select 'viajes de su mina en el acopio 2 (debe ser 1)', count(*) from public.proveedor_viajes(current_date-89) where placa='PRV001';
select 'viajes de la otra mina (debe ser 0)', count(*) from public.proveedor_viajes(current_date-89) where placa in ('PRV002','PRV003');
select 'viajes acopio 1 = minero_viajes', (select count(*) from public.proveedor_viajes(current_date-89) where placa not like 'PRV%'), (select count(*) from public.minero_viajes(current_date-89));
reset role;

select '=== 3. Otros roles no ven nada por estas funciones';
select set_config('request.jwt.sub','00000000-0000-0000-0000-000000000001',false);
set role authenticated;
select 'admin del acopio pide proveedor_viajes', count(*) from public.proveedor_viajes(current_date-89);
reset role;
select set_config('request.jwt.sub','00000000-0000-0000-0000-000000000103',false);
set role authenticated;
select 'admin de la empresa pide proveedor_viajes', count(*) from public.proveedor_viajes(current_date-89);
reset role;
update perfiles set activo=false where id='00000000-0000-0000-0000-000000000101';
select set_config('request.jwt.sub','00000000-0000-0000-0000-000000000101',false);
set role authenticated;
select 'dueño desactivado', count(*) from public.proveedor_viajes(current_date-89);
reset role;
select set_config('request.jwt.sub','',false);
update perfiles set activo=true where id='00000000-0000-0000-0000-000000000101';
set role anon;
select 'sin sesión (anon): debe dar "permission denied"';
select count(*) from public.proveedor_viajes(current_date-89);
reset role;
