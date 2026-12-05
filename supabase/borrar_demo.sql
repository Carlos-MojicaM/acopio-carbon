-- =====================================================================
-- BORRAR DATOS DE DEMOSTRACIÓN · elimina "Carbones Demo SAS" (NIT 999999999)
-- con sus acopios, usuarios, viajes y fichas. No toca ninguna otra empresa.
-- =====================================================================
delete from public.acopios where empresa_id in (select id from public.empresas where nit = '999999999');
delete from public.empresas where nit = '999999999';
select 'Demo borrada. Empresas restantes: ' || count(*) as resultado from public.empresas;
