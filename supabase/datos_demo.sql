-- =====================================================================
-- DATOS DE DEMOSTRACIÓN · Empresa "Carbones Demo SAS" (NIT 999999999)
-- con 2 acopios y 30 días de operación simulada.
-- Ejecutar en Supabase → SQL Editor. No toca ninguna otra empresa.
-- Para borrarla: ejecutar borrar_demo.sql
-- =====================================================================
do $$
declare
  emp uuid; ac uuid; tmp uuid; prov uuid[]; mina uuid[]; mi record; v record;
  d date; n int; h numeric; i int; k int;
  carga int; pe int; ps int; decl text; real text; idv text; pila uuid;
  hum numeric; cen numeric; mv numeric; az numeric; fsi numeric; e especificaciones;
  acopios_demo text[][] := array[['Demo Samacá','Samacá'],['Demo Sogamoso','Sogamoso']];
  provs text[] := array['Carbones del Alto (demo)','Minera San Cayetano (demo)','Coquizables La Esperanza (demo)','Carbones Tópaga (demo)','Mineros Unidos (demo)'];
begin
  if exists (select 1 from empresas where nit = '999999999') then
    raise exception 'La empresa demo ya existe. Ejecuta primero borrar_demo.sql si quieres crearla de nuevo.';
  end if;
  insert into empresas (nit, nombre) values ('999999999', 'Carbones Demo SAS') returning id into emp;

  for a in 1..2 loop
    insert into acopios (empresa_id, nombre, municipio, nit) values (emp, acopios_demo[a][1], acopios_demo[a][2], '999999999') returning id into ac;
    prov := '{}'; mina := '{}';
    -- Proveedores: el 2 con RUCOM por vencer, el 5 con RUCOM vencido hace 4 días
    for i in 1..5 loop
      insert into proveedores (acopio_id, nombre, nit, rucom, rucom_vence)
        values (ac, provs[i], (800000000 + a*1000 + i)::text, 'RUCOM-DEMO-' || a || i,
                current_date + case i when 2 then 15 when 5 then -4 else 200 + i*30 end)
        returning id into tmp;
      prov := prov || tmp;
    end loop;
    -- Minas (una por proveedor, dos para el primero); la 3 con título por vencer
    for i in 1..6 loop
      insert into minas (acopio_id, proveedor_id, nombre, titulo, municipio, departamento, titulo_vence, tipos, tipo_defecto)
        values (ac, prov[least(i, 5)], 'Mina demo ' || a || '-' || i, 'DEM-' || a || lpad(i::text, 3, '0'),
                (array['Socha','Samacá','Guachetá','Tópaga','Tasco','Socotá'])[i],
                case when i in (3) then 'Cundinamarca' else 'Boyacá' end,
                current_date + case i when 3 then 20 else 600 end,
                string_to_array((array['MV,BV','AV,TE','MV,AV','MV,BV','BV,MV','BV,MV'])[i], ','),
                (array['MV','AV','MV','MV','BV','BV'])[i])
        returning id into tmp;
      mina := mina || tmp;
    end loop;
    -- Vehículos: 2 por mina
    for i in 1..12 loop
      insert into vehiculos (acopio_id, placa, proveedor_id, mina_id, clase, tara_kg)
        select ac, 'D' || chr(64 + a) || chr(64 + i) || lpad((100 + i * 7 + a)::text, 3, '0'), m.proveedor_id, m.id,
               case when i % 4 = 0 then 'Tractomula' else 'Doble troque' end,
               case when i % 4 = 0 then 15400 + i * 20 else 12300 + i * 30 end
        from minas m where m.id = mina[(i - 1) / 2 + 1];
    end loop;

    -- 30 días de viajes
    for dd in reverse 29..0 loop
      d := current_date - dd;
      n := case when extract(dow from d) = 0 then floor(random() * 4)::int else 14 + floor(random() * 12)::int end;
      for i in 1..n loop
        h := 6 + random() * 11.5;
        if dd = 0 and h > extract(hour from (now() at time zone 'America/Bogota')) + 0.5 then continue; end if;
        select ve.placa, ve.tara_kg, ve.clase, ve.proveedor_id, ve.mina_id, mn.tipos, mn.tipo_defecto, p.rucom_vence
          into v from vehiculos ve join minas mn on mn.id = ve.mina_id join proveedores p on p.id = ve.proveedor_id
          where ve.acopio_id = ac and p.rucom_vence >= d and mn.titulo_vence >= d order by random() limit 1;
        decl := case when random() < 0.8 then v.tipo_defecto else v.tipos[1 + floor(random() * array_length(v.tipos, 1))::int] end;
        real := case when random() < 0.9 then decl else (array['BV','MV','AV','TE'])[1 + floor(random() * 4)::int] end;
        carga := case when v.clase = 'Tractomula' then 30000 + floor(random() * 4200) else 16200 + floor(random() * 3200) end;
        pe := round((v.tara_kg + carga) / 10.0) * 10;
        ps := round((v.tara_kg + (random() * 2 - 1) * 90) / 10.0) * 10;
        insert into viajes (acopio_id, fecha, hora_entrada, placa, proveedor_id, mina_id, tipo_declarado, peso_entrada_kg, peso_salida_kg, hora_salida, certificado_origen, origen_pesaje)
          values (ac, d, (d + make_interval(secs => h * 3600)) at time zone 'America/Bogota', v.placa, v.proveedor_id, v.mina_id, decl, pe,
                  ps, (d + make_interval(secs => h * 3600 + 2400)) at time zone 'America/Bogota',
                  'CO-' || (100000 + floor(random() * 899999))::text, 'simulado')
          returning id into idv;
        -- Análisis de laboratorio según el tipo real (~4 % con cenizas altas = rechazo)
        select * into e from especificaciones where acopio_id = ac and tipo_id = real;
        hum := round((e.humedad_max - 3 + random() * 3.3)::numeric, 1);
        cen := round((e.cenizas_max - 3 + random() * 3.4 + case when random() < 0.04 then 6 else 0 end)::numeric, 1);
        select round((volatiles_min + (volatiles_max - volatiles_min) * (0.1 + random() * 0.8))::numeric, 1) into mv from tipos_carbon where id = real;
        az := round((e.azufre_max - 0.35 + random() * 0.38)::numeric, 2);
        fsi := case when real = 'TE' then floor(random() * 2) else greatest(3, least(9, e.fsi_min + floor(random() * 3) - case when random() < 0.12 then 1 else 0 end)) end;
        insert into analisis_lab (viaje_id, humedad, cenizas, volatiles, azufre, poder_calorifico, fsi)
          values (idv, hum, cen, mv, az, 7100 + floor(random() * 700), fsi);
        select p.id into pila from pilas p join analisis_lab l on l.viaje_id = idv
          where p.acopio_id = ac and p.tipo_id = case when l.semaforo = 'R' then 'TE' else l.tipo_real end limit 1;
        update viajes set pila_id = pila where id = idv;
      end loop;
    end loop;

    -- Hoy: los 4 últimos viajes quedan en proceso (sin salida, sin laboratorio o sin pila)
    for v in select id, row_number() over (order by hora_entrada desc) rn from viajes where acopio_id = ac and fecha = current_date order by hora_entrada desc limit 4 loop
      if v.rn = 1 then delete from analisis_lab where viaje_id = v.id; update viajes set peso_salida_kg = null, hora_salida = null, pila_id = null where id = v.id;
      elsif v.rn <= 3 then delete from analisis_lab where viaje_id = v.id; update viajes set pila_id = null where id = v.id;
      else update viajes set pila_id = null where id = v.id; end if;
    end loop;
  end loop;
end $$;

select a.codigo, a.nombre, count(v.*) as viajes, round(sum(v.peso_neto_kg) / 1000.0, 1) as toneladas
from acopios a join empresas e on e.id = a.empresa_id left join viajes v on v.acopio_id = a.id
where e.nit = '999999999' group by a.codigo, a.nombre order by a.codigo;
