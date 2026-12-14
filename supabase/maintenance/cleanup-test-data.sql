-- NO EJECUTADO REMOTAMENTE. Requiere aprobación explícita y respaldo actualizado.
-- Ejecutar primero en una copia local. Por defecto bloquea la operación y hace ROLLBACK.
-- Incluye el folio manual confirmado como ficticio por el responsable en Handoff 10.
begin;
set local farmacontrol.cleanup_authorized = 'NO';
do $$ begin
  if current_setting('farmacontrol.cleanup_authorized') <> 'HANDOFF10_APPROVED' then
    raise exception 'Limpieza no autorizada: detención preventiva';
  end if;
end $$;
lock table public.folios,public.medication_records,public.medications,
  public.published_reports,public.notifications,public.audit_events in share row exclusive mode;

create temp table cleanup_folios(id uuid primary key) on commit drop;
insert into cleanup_folios values
 ('00000009-0000-4000-8000-000000000001'),
 ('0fa78db1-6fe2-44f6-8d94-e3a4cc991d01'),
 ('40344122-1a84-4b34-962c-2113cc89c295'),
 ('eda8f04d-7b70-4cb7-ba9b-d632265e247b'),
 ('62cf6d30-d3b2-4a49-bf99-fc9ea56c28b6');
create temp table cleanup_codes(barcode text primary key) on commit drop;
insert into cleanup_codes values
 ('000815461960744800'), ('000915461960744800'),
 ('000815846841743200'), ('000915846841743200'),
 ('000822307970568400'), ('000922307970568400'),
 ('001073056448893200'), ('001173056448893200'), ('4444');
-- 3 guardados del mismo valor en H08 y 4 cambios/restauraciones del ensayo H10.
create temp table cleanup_config_audit(id uuid primary key) on commit drop;
insert into cleanup_config_audit values
 ('789b263f-2dbc-4876-9dc5-3c29aef8b858'),
 ('825e8f6c-01b4-437c-9b9d-6051e9c911f7'),
 ('d1d13b1b-9f2f-44cf-9a06-915428ea78c0'),
 ('3b59431c-b4d4-4dc9-99dc-e3de4b8ca0a2'),
 ('90139899-5979-4a4b-a350-aef1c159e34d'),
 ('3f1e1ccf-ee43-4282-a1f3-7846bf6056eb'),
 ('f2578c79-16f2-4991-8728-f5a5fc8d6302');

do $$ begin
  if (select count(*) from public.audit_events a join cleanup_config_audit c on c.id=a.id
    where a.folio_id is null and a.action='Modificación de configuración') <> 7 then
    raise exception 'El inventario de auditorías de configuración cambió';
  end if;
  if (select count(*) from public.folios f join cleanup_folios c on c.id=f.id
      where f.notes like 'E2E08 %' or f.notes like 'E2E09 %' or f.notes like 'E2E10 %') <> 5 then
    raise exception 'El inventario de folios cambió: revisar, no ampliar automáticamente';
  end if;
  if exists(select 1 from public.medication_records r join cleanup_folios c on c.id=r.folio_id
    where r.description not like 'E2E08 %' and r.description not like 'E2E10 %'
      and r.description <> 'MEDICAMENTO FICTICIO - NO USAR'
      and not (r.id='062a9f60-ada0-4f15-b687-d620e99c2d68' and r.folio_id='62cf6d30-d3b2-4a49-bf99-fc9ea56c28b6' and r.barcode='4444' and r.description='atenolol')) then
    raise exception 'Hay registros sin marca ficticia en un folio seleccionado';
  end if;
  if exists(select 1 from public.medications m join cleanup_codes c using(barcode)
    where m.description not like 'E2E08 %' and m.description not like 'E2E10 %'
      and not (m.barcode='4444' and m.description='atenolol')) then raise exception 'Catálogo sin marca de prueba'; end if;
  if exists(select 1 from public.notifications n join cleanup_folios f on f.id=n.folio_id
    where n.status in ('enviando','incierta')) then raise exception 'Conciliar envíos pendientes antes de limpiar'; end if;
  if exists(select 1 from public.medication_records r join cleanup_codes c using(barcode)
    where not exists(select 1 from cleanup_folios f where f.id=r.folio_id)) then
    raise exception 'Un código de prueba es usado fuera del inventario aprobado';
  end if;
  if exists(select 1 from public.published_reports p cross join lateral jsonb_array_elements(p.records) r
    join cleanup_codes c on c.barcode=r->>'barcode'
    where not exists(select 1 from cleanup_folios f where f.id=p.folio_id)) then
    raise exception 'Un código seleccionado es usado por otro reporte publicado';
  end if;
end $$;

-- Orden por dependencias. Sin TRUNCATE, CASCADE ni cambios de RLS/perfiles/Auth.
delete from public.notifications n using cleanup_folios f where n.folio_id=f.id;
delete from public.published_reports p using cleanup_folios f where p.folio_id=f.id;
delete from public.audit_events a using cleanup_folios f where a.folio_id=f.id;
delete from public.audit_events a using cleanup_config_audit c where a.id=c.id;
delete from public.medication_records r using cleanup_folios f where r.folio_id=f.id;
delete from public.folios x using cleanup_folios f where x.id=f.id;
delete from public.medications m using cleanup_codes c where m.barcode=c.barcode;

select 'SIMULACION_SIN_CONFIRMAR' as resultado,
 (select count(*) from public.folios) as folios_restantes,
 (select count(*) from public.medication_records) as registros_restantes,
 (select count(*) from public.profiles) as perfiles_conservados;
rollback;
-- Solo después de autorización, respaldo y ensayo: revisar el inventario, cambiar
-- la bandera y sustituir ESTE rollback por commit. Nunca usar limpieza global.
