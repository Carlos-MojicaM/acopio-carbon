-- Prueba de v2.14 (después de minero_v2_11.sql y proveedor_rol_v2_13.sql): quién puede asignar una contraseña nueva a quién.
\pset tuples_only on
\pset format unaligned
insert into auth.users(id,email) values ('00000000-0000-0000-0000-000000000003','bascula@t.co'),('00000000-0000-0000-0000-000000000101','dueno@t.co') on conflict do nothing;
update auth.users set encrypted_password='vieja' where id in ('00000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000101');
create or replace function pg_temp.p(uid text, prueba text, orden text, esperado text) returns text language plpgsql as $$
declare r text; begin
  begin perform set_config('request.jwt.sub', uid, true); set local role authenticated; execute orden; reset role; r := 'PERMITIDO';
  exception when others then reset role; r := 'bloqueado: '||left(sqlerrm,90); end;
  return prueba||' | '||r||' | esperado: '||esperado; end $$;
select pg_temp.p('00000000-0000-0000-0000-000000000001','admin del acopio a Báscula',
  'select public.restablecer_clave(''00000000-0000-0000-0000-000000000003'',''Nueva-12345'')','permitido');
select 'la contraseña quedó cifrada (bcrypt) y verifica', (select encrypted_password like '$2%' and encrypted_password = extensions.crypt('Nueva-12345', encrypted_password) from auth.users where id='00000000-0000-0000-0000-000000000003');
select pg_temp.p('00000000-0000-0000-0000-000000000001','admin del acopio a un proveedor',
  'select public.restablecer_clave(''00000000-0000-0000-0000-000000000101'',''Nueva-12345'')','bloqueado');
select pg_temp.p('00000000-0000-0000-0000-000000000103','admin de la empresa a un proveedor',
  'select public.restablecer_clave(''00000000-0000-0000-0000-000000000101'',''Nueva-12345'')','permitido');
select pg_temp.p('00000000-0000-0000-0000-000000000003','Báscula a otro usuario',
  'select public.restablecer_clave(''00000000-0000-0000-0000-000000000004'',''Nueva-12345'')','bloqueado');
select pg_temp.p('00000000-0000-0000-0000-000000000006','contabilidad a otro usuario',
  'select public.restablecer_clave(''00000000-0000-0000-0000-000000000003'',''Nueva-12345'')','bloqueado');
select pg_temp.p('00000000-0000-0000-0000-000000000001','admin del acopio a sí mismo',
  'select public.restablecer_clave(''00000000-0000-0000-0000-000000000001'',''Nueva-12345'')','bloqueado');
select pg_temp.p('00000000-0000-0000-0000-000000000001','contraseña corta',
  'select public.restablecer_clave(''00000000-0000-0000-0000-000000000003'',''corta'')','bloqueado');
select pg_temp.p('00000000-0000-0000-0000-000000000101','proveedor a otro usuario',
  'select public.restablecer_clave(''00000000-0000-0000-0000-000000000003'',''Nueva-12345'')','bloqueado');
