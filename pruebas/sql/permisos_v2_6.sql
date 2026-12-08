\set ON_ERROR_STOP 0
\pset tuples_only on
\pset format unaligned
-- helper to act as a role
create or replace function pg_temp.como(r text) returns void language plpgsql as $$ begin
  perform set_config('request.jwt.sub', case r when 'admin' then '00000000-0000-0000-0000-000000000001' when 'gerente' then '00000000-0000-0000-0000-000000000002' when 'bascula' then '00000000-0000-0000-0000-000000000003' when 'laboratorio' then '00000000-0000-0000-0000-000000000004' when 'patio' then '00000000-0000-0000-0000-000000000005' when 'contabilidad' then '00000000-0000-0000-0000-000000000006' end, false); end $$;
select set_config('t.ac','26af5908-f2a4-439a-b6d2-5530af1dab52',false);
select 'saldo inicial', p.nombre, s.entradas_kg/1000, s.salidas_kg from pilas_saldo s join pilas p on p.id=s.pila_id where s.acopio_id=current_setting('t.ac')::uuid order by 2;
select pg_temp.como('patio'); set role authenticated;
-- patio: venta 50 t from TE pile
insert into salidas_pila(acopio_id,pila_id,kg,destino,cliente,remision) select current_setting('t.ac')::uuid, id, 50000,'venta','Termoeléctrica X','R-1' from pilas where acopio_id=current_setting('t.ac')::uuid and tipo_id='TE' limit 1;
select 'venta origen', count(*), sum(kg) from salidas_origen;
-- venta without cliente should fail
insert into salidas_pila(acopio_id,pila_id,kg,destino) select current_setting('t.ac')::uuid, id, 1000,'venta' from pilas where acopio_id=current_setting('t.ac')::uuid limit 1;
-- too much
insert into salidas_pila(acopio_id,pila_id,kg,destino,cliente) select current_setting('t.ac')::uuid, id, 999999999,'venta','X' from pilas where acopio_id=current_setting('t.ac')::uuid limit 1;
-- cargue + salidas from 2 pilas
insert into cargues_horno(acopio_id,horno_id) select current_setting('t.ac')::uuid, id from hornos where acopio_id=current_setting('t.ac')::uuid and nombre='Batería 1' returning numero, carbon_kg;
insert into salidas_pila(acopio_id,pila_id,kg,destino,cargue_id) select current_setting('t.ac')::uuid, p.id, 40000,'horno',(select id from cargues_horno limit 1) from pilas p where p.acopio_id=current_setting('t.ac')::uuid and p.tipo_id='MV';
insert into salidas_pila(acopio_id,pila_id,kg,destino,cargue_id) select current_setting('t.ac')::uuid, p.id, 20000,'horno',(select id from cargues_horno limit 1) from pilas p where p.acopio_id=current_setting('t.ac')::uuid and p.tipo_id='AV';
select 'cargue', numero, carbon_kg, fin from cargues_horno;
-- second open cargue same horno must fail
insert into cargues_horno(acopio_id,horno_id) select current_setting('t.ac')::uuid, id from hornos where acopio_id=current_setting('t.ac')::uuid and nombre='Batería 1';
select 'traza', count(*), sum(kg), round(sum(kg*cenizas)/sum(kg) filter (where cenizas is not null),2) from trazabilidad((select id from cargues_horno limit 1));
-- deshornar
update cargues_horno set fin=inicio+interval '48 hours', coque_kg=44000, coque_csr=62 where true returning 'deshorne', carbon_kg, coque_kg;
-- salida to closed cargue fails
insert into salidas_pila(acopio_id,pila_id,kg,destino,cargue_id) select current_setting('t.ac')::uuid, p.id, 1000,'horno',(select id from cargues_horno limit 1) from pilas p where p.acopio_id=current_setting('t.ac')::uuid and p.tipo_id='MV';
-- patio cannot delete salida
delete from salidas_pila where destino='venta' returning 'patio borró';
reset role;
select pg_temp.como('bascula'); set role authenticated;
select 'bascula ve salidas', count(*) from salidas_pila;
insert into salidas_pila(acopio_id,pila_id,kg,destino,cliente) select current_setting('t.ac')::uuid, id, 1000,'venta','X' from pilas limit 1;
select 'bascula ve hornos', count(*) from hornos;
reset role;
select pg_temp.como('contabilidad'); set role authenticated;
select 'contab ve salidas/cargues/origen', (select count(*) from salidas_pila),(select count(*) from cargues_horno),(select count(*) from salidas_origen);
insert into cargues_horno(acopio_id,horno_id) select current_setting('t.ac')::uuid, id from hornos where nombre='Batería 2' and acopio_id=current_setting('t.ac')::uuid;
reset role;
select pg_temp.como('admin'); set role authenticated;
delete from salidas_pila where destino='horno' returning 'admin borró horno salida (debe fallar)';
delete from salidas_pila where destino='venta' returning 'admin borró venta';
select 'saldo final', p.nombre, s.entradas_kg, s.salidas_kg from pilas_saldo s join pilas p on p.id=s.pila_id where s.acopio_id=current_setting('t.ac')::uuid order by 2;
select 'comp MV', count(*), sum(kg) from composicion_pila((select id from pilas where acopio_id=current_setting('t.ac')::uuid and tipo_id='MV'));
reset role;
-- module off → patio cannot see hornos / create cargue
update empresas set modulo_hornos=false;
select pg_temp.como('patio'); set role authenticated;
select 'modulo off ve hornos', count(*) from hornos;
insert into cargues_horno(acopio_id,horno_id) select current_setting('t.ac')::uuid, id from hornos limit 1;
reset role;
update empresas set modulo_hornos=true;
-- pila change blocked for viaje with salidas
update viajes set pila_id=(select id from pilas where acopio_id=current_setting('t.ac')::uuid and tipo_id='BV') where id=(select viaje_id from salidas_origen limit 1);
-- borrar datos as admin
select pg_temp.como('admin'); set role authenticated;
select 'borrar', borrar_datos_acopio(current_setting('t.ac')::uuid);
select 'tras borrar', (select count(*) from salidas_pila),(select count(*) from cargues_horno);
