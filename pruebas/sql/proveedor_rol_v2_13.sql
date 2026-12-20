-- Prueba de v2.13 (después de minero_v2_11.sql): el rol Proveedor no se cambia y nadie se vuelve Proveedor cambiando el rol.
\pset tuples_only on
\pset format unaligned
create or replace function pg_temp.p(uid text, prueba text, orden text, esperado text) returns text language plpgsql as $$
declare n bigint; r text; begin
  begin perform set_config('request.jwt.sub', uid, true); set local role authenticated; execute orden; get diagnostics n=row_count; reset role;
    r := case when n>0 then 'PERMITIDO ('||n||')' else 'sin efecto (0)' end;
  exception when others then reset role; r := 'bloqueado: '||left(sqlerrm,90); end;
  return prueba||' | '||r||' | esperado: '||esperado; end $$;
select pg_temp.p('00000000-0000-0000-0000-000000000103','admin de la empresa cambia al proveedor a Báscula',
  'update perfiles set rol=''bascula'', proveedor_id=null, mina_id=null where id=''00000000-0000-0000-0000-000000000101''','bloqueado');
select pg_temp.p('00000000-0000-0000-0000-000000000103','admin de la empresa vuelve Proveedor a Báscula',
  'update perfiles set rol=''minero'', proveedor_id=(select proveedor_id from perfiles where id=''00000000-0000-0000-0000-000000000101'') where id=''00000000-0000-0000-0000-000000000003''','bloqueado');
select pg_temp.p('00000000-0000-0000-0000-000000000103','admin de la empresa guarda el celular del proveedor',
  'update perfiles set telefono=''+573001234567'' where id=''00000000-0000-0000-0000-000000000101''','permitido');
select pg_temp.p('00000000-0000-0000-0000-000000000103','celular sin formato internacional',
  'update perfiles set telefono=''3001234567'' where id=''00000000-0000-0000-0000-000000000101''','bloqueado');
select pg_temp.p('00000000-0000-0000-0000-000000000103','admin de la empresa cambia la mina del ingeniero (sigue Proveedor)',
  'update perfiles set mina_id=null where id=''00000000-0000-0000-0000-000000000102''','permitido');
select pg_temp.p('00000000-0000-0000-0000-000000000001','admin del acopio cambia Báscula a Laboratorio (rol normal)',
  'update perfiles set rol=''laboratorio'' where id=''00000000-0000-0000-0000-000000000003''','permitido');
update perfiles set rol='bascula' where id='00000000-0000-0000-0000-000000000003';
