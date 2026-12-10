-- Día 2 · Laboratorio y Pagos contra la lógica REAL del servidor (triggers y funciones de supabase/*.sql) en la base local t26.
-- Uso (base nueva):  bash pruebas/sql/crear_bd_prueba.sh
--                    sudo -u postgres psql -d t26 -f pruebas/sql/lab_pagos_dia2.sql
-- Para probar la propuesta: antes  sudo -u postgres psql -d t26 -f supabase/pagos_v2_7.sql
-- Cada línea: prueba | resultado. El castigo "a mano" está escrito como número fijo, calculado con las reglas de Datos:
-- humedad 1 %/punto, cenizas 2 %/punto, azufre 2 %/décima, FSI 3 %/punto, tope 40 %; rechazo cenizas > máx+5 o azufre > máx+0,6.
-- Límites de la demo: MV hum 8 cen 10 az 1,0 FSI 6 $650.000 · BV 8/9/0,9/7 $720.000 · AV 9/11/1,1/4 $560.000 · TE 12/15/1,5/0 $330.000
\set ON_ERROR_STOP 0
\pset tuples_only on
\pset format unaligned
\pset fieldsep ' | '
do $$ declare a uuid; r text; i int:=0; begin
  select id into a from acopios order by codigo limit 1;
  foreach r in array array['admin','gerente','bascula','laboratorio','patio','contabilidad'] loop
    i:=i+1; insert into auth.users values (('00000000-0000-0000-0000-00000000000'||i)::uuid, r||'@t.co') on conflict do nothing;
    insert into perfiles(id,nombre,rol,acopio_id,activo) values (('00000000-0000-0000-0000-00000000000'||i)::uuid,'T '||r,r,a,true) on conflict (id) do update set rol=excluded.rol, acopio_id=excluded.acopio_id;
  end loop; end $$;
select set_config('t.ac', (select id::text from acopios order by codigo limit 1), false);
-- proveedor de prueba nuevo (sin viajes previos) para que la liquidación sea solo de estos 11 viajes
insert into proveedores(acopio_id,nombre,nit,rucom,rucom_vence) values (current_setting('t.ac')::uuid,'Proveedor Día 2','900000002','RUCOM-D2',current_date+365);
insert into minas(acopio_id,proveedor_id,nombre,titulo,municipio,titulo_vence,tipos,tipo_defecto)
  select current_setting('t.ac')::uuid, id,'Mina Día 2','D2-001','Samacá',current_date+365,array['MV'],'MV' from proveedores where nit='900000002';
insert into vehiculos(acopio_id,placa,proveedor_id,mina_id,tara_kg,clase) select current_setting('t.ac')::uuid,'D2X'||lpad(g::text,3,'0'),p.id,m.id,12400,'Doble troque'
  from proveedores p join minas m on m.proveedor_id=p.id, generate_series(1,11) g where p.nit='900000002';
-- Ejecuta una orden como un rol: dice cuántas filas cambió o el error.
create or replace function pg_temp.probar(rol text, prueba text, orden text) returns text language plpgsql as $$
declare n bigint; begin
  begin perform set_config('request.jwt.sub', case rol when 'admin' then '00000000-0000-0000-0000-000000000001' when 'laboratorio' then '00000000-0000-0000-0000-000000000004' when 'contabilidad' then '00000000-0000-0000-0000-000000000006' end, true);
    set local role authenticated; execute orden; get diagnostics n = row_count; reset role;
    return rpad(rol,12)||' | '||prueba||' | '||case when n>0 then 'PERMITIDO ('||n||')' else 'sin efecto' end;
  exception when others then reset role; return rpad(rol,12)||' | '||prueba||' | bloqueado: '||left(sqlerrm,80); end; end $$;
create temp table caso(n int, nombre text, hum numeric, cen numeric, mv numeric, az numeric, fsi numeric, kg_ent int, kg_sal int, pila bool,
  e_tipo text, e_sem text, e_castigo numeric, e_precio numeric);
insert into caso values
 (1,'Cumple MV',6,8,26,.7,7,      44000,12400,true,'MV','V',0,650000),
 (2,'Cumple BV',6,8,19,.7,8,      43210,12350,true,'BV','V',0,720000),
 (3,'Cumple TE (FSI<3)',9,12,38,1.0,1,41800,12550,true,'TE','V',0,330000),
 (4,'Castigo humedad, SIN PILA',10.5,8,27,.7,7,42770,12450,false,'MV','A',2.5,650000),
 (5,'Castigo cenizas AV',7,12.3,34,.8,5,45500,15800,true,'AV','A',2.6,560000),
 (6,'Castigo azufre',6,8,25,1.15,7,40990,12700,true,'MV','A',3.0,650000),
 (7,'Castigo FSI',6,8,26,.7,4,    43330,12400,true,'MV','A',6,650000),
 (8,'Castigo con tope 40 %',22,14.5,27,1.4,3,44120,15600,true,'MV','A',40,650000),
 (9,'Rechazo por cenizas',6,16,26,.7,7,42000,12300,true,'MV','R',100,650000),
 (10,'Rechazo por azufre, SIN PILA',6,8,26,1.7,7,41500,12450,false,'MV','R',100,650000);
create temp table vj(n int, id text);
grant select on caso, vj to authenticated;
do $$ declare c record; vid text; pv uuid; mn uuid; pl uuid; begin
  select id into pv from proveedores where nit='900000002'; select id into mn from minas where titulo='D2-001';
  for c in select * from caso order by n loop
    insert into viajes(acopio_id,placa,proveedor_id,mina_id,tipo_declarado,peso_entrada_kg) values (current_setting('t.ac')::uuid,'D2X'||lpad(c.n::text,3,'0'),pv,mn,'MV',c.kg_ent) returning id into vid;
    select id into pl from pilas where acopio_id=current_setting('t.ac')::uuid and tipo_id=(case when c.e_sem='R' then 'TE' else c.e_tipo end) limit 1;
    update viajes set peso_salida_kg=c.kg_sal, hora_salida=now(), pila_id=case when c.pila then pl end where id=vid;
    insert into vj values (c.n, vid);
  end loop; end $$;
-- El laboratorio registra los 10 análisis (con su usuario, pasando por los permisos)
select set_config('request.jwt.sub','00000000-0000-0000-0000-000000000004',false); set role authenticated;
insert into analisis_lab(viaje_id,humedad,cenizas,volatiles,azufre,fsi) select vj.id,c.hum,c.cen,c.mv,c.az,c.fsi from caso c join vj using(n);
reset role;
select 'muestra '||c.n||' '||c.nombre, 'a mano '||c.e_tipo||' '||c.e_sem||' '||c.e_castigo||' % $'||c.e_precio||' | servidor '||l.tipo_real||' '||l.semaforo||' '||l.castigo_pct||' % $'||l.precio_ton||
  case when (l.tipo_real,l.semaforo,l.castigo_pct,l.precio_ton)=(c.e_tipo,c.e_sem,c.e_castigo,c.e_precio) then ' → OK' else ' → FALLA' end
  from caso c join vj using(n) join analisis_lab l on l.viaje_id=vj.id order by c.n;
-- Cambiar límite (MV humedad 8→10) y regla (humedad 2 %/punto) como laboratorio; precio MV 650.000→760.000 como admin
select set_config('request.jwt.sub','00000000-0000-0000-0000-000000000004',false); set role authenticated;
update especificaciones set humedad_max=10 where acopio_id=current_setting('t.ac')::uuid and tipo_id='MV';
update configuracion set valor=jsonb_set(valor,'{castigo_humedad_por_punto}','2') where acopio_id=current_setting('t.ac')::uuid and clave='reglas_calidad';
reset role;
select pg_temp.probar('laboratorio','cambia precio MV (debe quedar sin efecto o bloqueado)',$q$update especificaciones set precio_ton=1 where acopio_id=current_setting('t.ac')::uuid and tipo_id='MV'$q$);
select set_config('request.jwt.sub','00000000-0000-0000-0000-000000000001',false); set role authenticated;
update especificaciones set precio_ton=760000 where acopio_id=current_setting('t.ac')::uuid and tipo_id='MV';
reset role;
select 'análisis anteriores después de cambiar límite, regla y precio', case when count(*)=10 then 'los 10 sin cambios (OK)' else (10-count(*))||' cambiaron (FALLA)' end
  from caso c join vj using(n) join analisis_lab l on l.viaje_id=vj.id where (l.castigo_pct,l.precio_ton)=(c.e_castigo,c.e_precio);
-- Muestra 11 (nueva) con la misma humedad 10,5: a mano (10,5−10)×2 = 1,0 % y precio nuevo 760.000
do $$ declare vid text; begin
  insert into viajes(acopio_id,placa,proveedor_id,mina_id,tipo_declarado,peso_entrada_kg) select current_setting('t.ac')::uuid,'D2X011',p.id,m.id,'MV',42000 from proveedores p join minas m on m.proveedor_id=p.id where p.nit='900000002' returning id into vid;
  update viajes set peso_salida_kg=12400, pila_id=(select id from pilas where acopio_id=current_setting('t.ac')::uuid and tipo_id='MV') where id=vid; insert into vj values (11,vid); end $$;
insert into analisis_lab(viaje_id,humedad,cenizas,volatiles,azufre,fsi) select id,10.5,8,27,.7,7 from vj where n=11;
select 'muestra 11 después del cambio', 'servidor '||castigo_pct||' % $'||precio_ton||case when (castigo_pct,precio_ton)=(1.0,760000) then ' → OK' else ' → FALLA (esperado 1,0 % $760000)' end from analisis_lab where viaje_id=(select id from vj where n=11);
-- Corregir un análisis sin cambiar el tipo conserva el precio congelado
update analisis_lab set humedad=7 where viaje_id=(select id from vj where n=4);
select 'corregir muestra 4 (humedad 7, sigue MV)', 'castigo '||castigo_pct||' % $'||precio_ton||case when precio_ton=650000 then ' → precio congelado OK' else ' → FALLA' end from analisis_lab where viaje_id=(select id from vj where n=4);
update analisis_lab set humedad=10.5 where viaje_id=(select id from vj where n=4);
-- Suma a mano: Σ toneladas netas × precio congelado × (1 − castigo/100), rechazados en $0 (muestra 11: 29,6 t × 760.000 × 0,99)
select 'suma a mano, los 11 con salida y análisis', round(sum((c.kg_ent-c.kg_sal)/1000.0*c.e_precio*(1-c.e_castigo/100)),2)+round(29.6*760000*0.99,2), round(sum(c.kg_ent-c.kg_sal)/1000.0+29.6,3)||' t' from caso c;
select 'suma a mano, solo completos (sin la muestra 4)', round(sum((c.kg_ent-c.kg_sal)/1000.0*c.e_precio*(1-c.e_castigo/100)),2)+round(29.6*760000*0.99,2), round(sum(c.kg_ent-c.kg_sal)/1000.0+29.6,3)||' t' from caso c where c.pila or c.e_sem='R';
-- Permisos de pagos
select pg_temp.probar('laboratorio','cierra liquidación',$q$select cerrar_liquidacion(current_setting('t.ac')::uuid,(select id from proveedores where nit='900000002'),current_date-29,current_date)$q$);
select pg_temp.probar('contabilidad','cierra liquidación',$q$select cerrar_liquidacion(current_setting('t.ac')::uuid,(select id from proveedores where nit='900000002'),current_date-29,current_date)$q$);
select 'liquidación cerrada', numero||' · '||viajes||' viajes · '||toneladas||' t · bruto $'||valor_bruto||' · desc $'||descuento||' · a pagar $'||valor_neto from liquidaciones where proveedor_id=(select id from proveedores where nit='900000002');
select 'viaje 4 (sin pila, no rechazado) en la liquidación', case when liquidacion_id is null then 'NO (solo completos)' else 'SÍ' end from viajes where id=(select id from vj where n=4);
select 'viaje 10 (rechazado sin pila) en la liquidación', case when liquidacion_id is null then 'NO' else 'SÍ ($0)' end from viajes where id=(select id from vj where n=10);
select pg_temp.probar('laboratorio','marca pagada',$q$select marcar_liquidacion_pagada((select id from liquidaciones where proveedor_id=(select id from proveedores where nit='900000002')))$q$);
select pg_temp.probar('contabilidad','marca pagada',$q$select marcar_liquidacion_pagada((select id from liquidaciones where proveedor_id=(select id from proveedores where nit='900000002')))$q$);
select 'estado', estado||' '||coalesce(pagado_en::date::text,'') from liquidaciones where proveedor_id=(select id from proveedores where nit='900000002');
-- Viaje liquidado: ¿se puede editar o cambiar de pila? (admin, con su usuario)
select pg_temp.probar('admin','cambia peso de un viaje liquidado', $q$update viajes set peso_entrada_kg=peso_entrada_kg+1000 where id=(select id from vj where n=1)$q$);
select pg_temp.probar('admin','cambia el análisis de un viaje liquidado', $q$update analisis_lab set humedad=1 where viaje_id=(select id from vj where n=1)$q$);
select pg_temp.probar('admin','cambia de pila un viaje liquidado', $q$update viajes set pila_id=(select id from pilas where acopio_id=current_setting('t.ac')::uuid and tipo_id='BV') where id=(select id from vj where n=1)$q$);
select pg_temp.probar('admin','borra un viaje liquidado', $q$delete from viajes where id=(select id from vj where n=2)$q$);
select pg_temp.probar('admin','rechazado liquidado sin pila recibe su primera pila (TE)', $q$update viajes set pila_id=(select id from pilas where acopio_id=current_setting('t.ac')::uuid and tipo_id='TE') where id=(select id from vj where n=10)$q$);
-- Corrección de un análisis después de cambiar límites (muestra 7, FSI 4 → 5): el precio se conserva; el castigo se recalcula con las reglas vigentes.
select pg_temp.probar('admin','corrige análisis de un viaje NO liquidado (muestra 4 si quedó fuera)', $q$update analisis_lab set fsi=7 where viaje_id=(select id from vj where n=4)$q$);
