-- Prueba de supabase/v2_10_gerente_empresa_hornos.sql en la base local t26 (después de aislamiento_dia4.sql, que crea los usuarios).
\set ON_ERROR_STOP 0
\pset tuples_only on
\pset format unaligned
select set_config('t.a1', (select id::text from acopios order by codigo limit 1), false);
select set_config('t.pa', (select p.id::text from pilas p join pilas_saldo s on s.pila_id=p.id where p.acopio_id=current_setting('t.a1')::uuid and p.tipo_id='MV' order by s.entradas_kg-s.salidas_kg desc limit 1), false);
select set_config('t.h', (select id::text from hornos h where acopio_id=current_setting('t.a1')::uuid and not exists(select 1 from cargues_horno c where c.horno_id=h.id and c.fin is null) order by nombre limit 1), false);
select set_config('t.c', (select id::text from cargues_horno where acopio_id=current_setting('t.a1')::uuid and fin is null and carbon_kg>0 order by inicio desc limit 1), false);
create or replace function pg_temp.p(uid text, prueba text, orden text, esperado text) returns text language plpgsql as $$
declare n bigint; r text; begin
  begin perform set_config('request.jwt.sub', uid, true); set local role authenticated; execute orden; get diagnostics n=row_count; reset role;
    r := case when n>0 then 'PERMITIDO ('||n||')' else 'sin efecto (0)' end;
  exception when others then reset role; r := 'bloqueado: '||left(sqlerrm,70); end;
  return prueba||' | '||r||' | esperado: '||esperado; end $$;
\set ge '00000000-0000-0000-0000-000000000008'
\set ad '00000000-0000-0000-0000-000000000001'
select pg_temp.p(:'ge','gerente_empresa ve cargues','select * from cargues_horno','permitido');
select pg_temp.p(:'ge','gerente_empresa crea cargue',format($q$insert into cargues_horno(acopio_id,horno_id,inicio) values(%L,%L,now())$q$,current_setting('t.a1'),current_setting('t.h')),'bloqueado');
select pg_temp.p(:'ge','gerente_empresa agrega carbón',format($q$insert into salidas_pila(acopio_id,pila_id,kg,destino,cargue_id) values(%L,%L,1000,'horno',%L)$q$,current_setting('t.a1'),current_setting('t.pa'),current_setting('t.c')),'bloqueado');
select pg_temp.p(:'ge','gerente_empresa deshorna',format($q$update cargues_horno set fin=now(),coque_kg=1000 where id=%L$q$,current_setting('t.c')),'bloqueado');
select pg_temp.p(:'ge','gerente_empresa registra una venta (no es horno)',format($q$insert into salidas_pila(acopio_id,pila_id,kg,destino,cliente) values(%L,%L,1000,'venta','x')$q$,current_setting('t.a1'),current_setting('t.pa')),'permitido (como antes)');
select pg_temp.p(:'ad','admin del acopio agrega carbón',format($q$insert into salidas_pila(acopio_id,pila_id,kg,destino,cargue_id) values(%L,%L,1000,'horno',%L)$q$,current_setting('t.a1'),current_setting('t.pa'),current_setting('t.c')),'permitido');
select pg_temp.p(:'ad','admin del acopio crea cargue',format($q$insert into cargues_horno(acopio_id,horno_id,inicio) values(%L,%L,now())$q$,current_setting('t.a1'),current_setting('t.h')),'permitido');
