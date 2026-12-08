\set ON_ERROR_STOP 0
\pset tuples_only on
select count(*) as acopios from acopios;
do $$ declare a uuid; r text; i int:=0; begin
  select id into a from acopios order by codigo limit 1;
  foreach r in array array['admin','gerente','bascula','laboratorio','patio','contabilidad'] loop
    i:=i+1; insert into auth.users values (('00000000-0000-0000-0000-00000000000'||i)::uuid, r||'@t.co') on conflict do nothing;
    insert into perfiles(id,nombre,rol,acopio_id,activo) values (('00000000-0000-0000-0000-00000000000'||i)::uuid,'T '||r,r,a,true) on conflict (id) do update set rol=excluded.rol;
  end loop; end $$;
create or replace function pg_temp.probar(uid text) returns table(prueba text, resultado text) language plpgsql as $$
declare a uuid; pr uuid; n int; begin
  select id into a from acopios order by codigo limit 1; select id into pr from proveedores where acopio_id=a limit 1;
  perform set_config('request.jwt.sub',uid,true); set local role authenticated;
  begin insert into proveedores(acopio_id,nombre,nit,rucom,rucom_vence) values(a,'Prueba','1','R',current_date+90); prueba:='proveedor nuevo'; resultado:='SÍ'; return next; exception when others then prueba:='proveedor nuevo'; resultado:='no'; return next; end;
  begin insert into vehiculos(acopio_id,placa,proveedor_id,tara_kg,clase) values(a,'ZZ'||floor(random()*9999)::int,pr,12000,'Doble troque'); prueba:='vehículo nuevo'; resultado:='SÍ'; return next; exception when others then prueba:='vehículo nuevo'; resultado:='no ('||left(sqlerrm,40)||')'; return next; end;
  update pilas set capacidad_t=capacidad_t+1 where acopio_id=a; get diagnostics n=row_count; prueba:='capacidad de pila'; resultado:=case when n>0 then 'SÍ' else 'no' end; return next;
  update especificaciones set humedad_max=humedad_max+0.1 where acopio_id=a and tipo_id='MV'; get diagnostics n=row_count; prueba:='límite de humedad'; resultado:=case when n>0 then 'SÍ' else 'no' end; return next;
  begin update especificaciones set precio_ton=precio_ton+1 where acopio_id=a and tipo_id='MV'; get diagnostics n=row_count; prueba:='precio'; resultado:=case when n>0 then 'SÍ' else 'no' end; return next; exception when others then prueba:='precio'; resultado:='no (bloqueado)'; return next; end;
  begin insert into configuracion(acopio_id,clave,valor) values(a,'reglas_calidad','{"castigo_maximo":40}') on conflict (acopio_id,clave) do update set valor=excluded.valor; prueba:='reglas de castigo'; resultado:='SÍ'; return next; exception when others then prueba:='reglas de castigo'; resultado:='no'; return next; end;
  begin insert into configuracion(acopio_id,clave,valor) values(a,'meta_diaria_t','1500') on conflict (acopio_id,clave) do update set valor=excluded.valor; prueba:='meta diaria'; resultado:='SÍ'; return next; exception when others then prueba:='meta diaria'; resultado:='no'; return next; end;
  select count(*) into n from proveedores where acopio_id=a; prueba:='ver proveedores'; resultado:=case when n>0 then 'SÍ' else 'no' end; return next;
end $$;
