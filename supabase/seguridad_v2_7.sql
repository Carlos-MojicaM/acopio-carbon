-- =====================================================================
-- Acopio de Carbón · v2.7 · Reglas de seguridad por rol (propuesta del día 1 de pruebas)
-- NO está aplicado en Supabase. Correr solo si Carlos lo aprueba:
-- Supabase → SQL Editor → pegar y ejecutar. Es repetible y no borra datos.
-- Requiere v2.6 (hornos_trazabilidad_v2_6.sql).
--
-- Qué cambia (lo que la App ya hace no cambia):
-- 1. Patio solo puede asignar la pila de un viaje; Báscula solo registra el pesaje de salida
--    (una vez). Los demás cambios de un viaje (pesos, proveedor, mina, tipo, fecha) solo el administrador.
-- 2. Al cambiar el proveedor o la mina de un viaje se vuelven a revisar RUCOM y título.
-- 3. Un viaje que ya salió (total o parcialmente) de una pila no puede quedar con menos peso neto
--    del que ya salió, ni borrarse.
-- 4. Dos salidas de la misma pila al mismo tiempo ya no pueden sacar más de lo que hay.
-- 5. Un cargue de horno deshornado solo lo corrige (o reabre) el administrador o el gerente;
--    la hora de cargue tampoco la cambia Patio.
-- 6. "Creado por" lo pone el servidor con el usuario real (viajes, salidas y cargues).
-- Desde la consola de Supabase (sin usuario) estas reglas no se aplican, para no estorbar
-- los scripts de datos de prueba.
-- =====================================================================

-- ---------- 1, 2 y 3. Viajes ----------
create or replace function public.viajes_reglas_por_rol() returns trigger language plpgsql security definer set search_path = public as $$
declare r text; salido bigint; rv date; tv date;
begin
  if auth.uid() is null or coalesce(current_setting('acopio.liquidando', true), '') = '1'
     or coalesce(current_setting('acopio.borrando', true), '') = '1' then return new; end if;
  r := public.mi_rol_en(new.acopio_id);   -- null = superadministrador
  if r = 'patio' and (new.peso_entrada_kg, new.peso_salida_kg, new.hora_salida, new.proveedor_id, new.mina_id, new.placa,
                      new.tipo_declarado, new.fecha, new.hora_entrada, new.certificado_origen, new.origen_pesaje)
     is distinct from (old.peso_entrada_kg, old.peso_salida_kg, old.hora_salida, old.proveedor_id, old.mina_id, old.placa,
                      old.tipo_declarado, old.fecha, old.hora_entrada, old.certificado_origen, old.origen_pesaje) then
    raise exception 'Patio solo puede asignar la pila del viaje';
  end if;
  if r = 'bascula' then
    if (new.peso_entrada_kg, new.proveedor_id, new.mina_id, new.placa, new.tipo_declarado, new.fecha, new.hora_entrada, new.pila_id, new.origen_pesaje)
       is distinct from (old.peso_entrada_kg, old.proveedor_id, old.mina_id, old.placa, old.tipo_declarado, old.fecha, old.hora_entrada, old.pila_id, old.origen_pesaje) then
      raise exception 'Báscula solo registra el pesaje de salida; los demás cambios del viaje los hace el administrador';
    end if;
    if old.peso_salida_kg is not null and new.peso_salida_kg is distinct from old.peso_salida_kg then
      raise exception 'El viaje % ya tiene pesaje de salida; solo el administrador lo corrige', old.id;
    end if;
  end if;
  if (new.proveedor_id, new.mina_id) is distinct from (old.proveedor_id, old.mina_id) then
    select rucom_vence into rv from proveedores where id = new.proveedor_id and acopio_id = new.acopio_id;
    select titulo_vence into tv from minas where id = new.mina_id and proveedor_id = new.proveedor_id;
    if rv is null then raise exception 'El proveedor no pertenece a este acopio'; end if;
    if tv is null then raise exception 'La mina no pertenece a ese proveedor'; end if;
    if rv < new.fecha then raise exception 'Recepción bloqueada: RUCOM vencido desde %', rv; end if;
    if tv < new.fecha then raise exception 'Recepción bloqueada: título minero vencido desde %', tv; end if;
  end if;
  if (new.peso_entrada_kg, new.peso_salida_kg) is distinct from (old.peso_entrada_kg, old.peso_salida_kg) then
    select coalesce(sum(kg), 0) into salido from salidas_origen where viaje_id = old.id;
    if salido > 0 and (new.peso_salida_kg is null or new.peso_entrada_kg - new.peso_salida_kg < salido) then
      raise exception 'Del viaje % ya salieron % kg de la pila: su peso neto no puede quedar por debajo', old.id, salido;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists viajes_reglas_rol on public.viajes;
create trigger viajes_reglas_rol before update on public.viajes for each row execute function public.viajes_reglas_por_rol();

create or replace function public.viajes_no_borrar_si_salio() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or coalesce(current_setting('acopio.borrando', true), '') = '1' then return old; end if;
  if exists (select 1 from salidas_origen where viaje_id = old.id) then
    raise exception 'El viaje % ya tiene salidas desde su pila; anula primero esas salidas', old.id;
  end if;
  return old;
end $$;
drop trigger if exists viajes_borrar_salio on public.viajes;
create trigger viajes_borrar_salio before delete on public.viajes for each row execute function public.viajes_no_borrar_si_salio();

-- ---------- 4. Salidas de una misma pila al mismo tiempo ----------
-- Cada salida espera a que termine la anterior de la misma pila antes de calcular lo disponible.
create or replace function public.salida_en_fila() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform 1 from pilas where id = new.pila_id for update;
  return new;
end $$;
drop trigger if exists salidas_en_fila on public.salidas_pila;
create trigger salidas_en_fila before insert on public.salidas_pila for each row execute function public.salida_en_fila();

-- ---------- 5. Cargues de horno ----------
create or replace function public.cargues_reglas_por_rol() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.puede(old.acopio_id, array['admin','gerente']) then return new; end if;
  if old.fin is not null and (new.fin, new.coque_kg, new.coque_cenizas, new.coque_volatiles, new.coque_azufre, new.coque_humedad, new.coque_csr, new.coque_cri, new.inicio)
     is distinct from (old.fin, old.coque_kg, old.coque_cenizas, old.coque_volatiles, old.coque_azufre, old.coque_humedad, old.coque_csr, old.coque_cri, old.inicio) then
    raise exception 'El cargue % ya fue deshornado: solo el administrador o el gerente lo corrigen', old.numero;
  end if;
  if new.inicio is distinct from old.inicio then
    raise exception 'La hora de cargue solo la corrige el administrador o el gerente';
  end if;
  return new;
end $$;
drop trigger if exists cargues_reglas_rol on public.cargues_horno;
create trigger cargues_reglas_rol before update on public.cargues_horno for each row execute function public.cargues_reglas_por_rol();

-- ---------- 6. "Creado por" = usuario real ----------
create or replace function public.fijar_autor() returns trigger language plpgsql set search_path = public as $$
begin
  if auth.uid() is not null then new.creado_por := auth.uid(); end if;
  return new;
end $$;
drop trigger if exists viajes_autor on public.viajes;
create trigger viajes_autor before insert on public.viajes for each row execute function public.fijar_autor();
drop trigger if exists salidas_autor on public.salidas_pila;
create trigger salidas_autor before insert on public.salidas_pila for each row execute function public.fijar_autor();
drop trigger if exists cargues_autor on public.cargues_horno;
create trigger cargues_autor before insert on public.cargues_horno for each row execute function public.fijar_autor();

select 'Listo: reglas de seguridad por rol (v2.7)' as resultado;
