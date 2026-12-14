// PostgreSQL en memoria. Nunca usa la URL ni las credenciales de Supabase.
// node supabase/tests/validate.mjs <directorio temporal con node_modules>
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const require = createRequire(resolve(process.argv[2], 'package.json'));
const { PGlite } = require('@electric-sql/pglite');
const db = new PGlite();
let checks = 0;
const sql = async (query, params = []) => (await db.query(query, params)).rows;
const scalar = async (query, params = []) => Object.values((await sql(query, params))[0])[0];
const equal = (actual, expected) => { assert.deepEqual(actual, expected); checks++; };
const rejected = async (query, params = [], pattern = /./) => {
  await assert.rejects(() => sql(query, params), pattern); checks++;
};
const aux = '00000000-0000-4000-8000-000000000001';
const dt = '00000000-0000-4000-8000-000000000002';
const outsider = '00000000-0000-4000-8000-000000000003';
const inactive = '00000000-0000-4000-8000-000000000004';
const as = async (role, id = '') => {
  await db.exec('reset role');
  await sql("select set_config('request.jwt.claim.sub', $1, false)", [id]);
  await db.exec(`set role ${role}`);
};
const tables = ['profiles', 'medications', 'folios', 'medication_records', 'published_reports', 'audit_events', 'notifications', 'app_config'];

try {
  // Sustitutos mínimos de Auth, solo dentro de esta base efímera.
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth;
    create table auth.users(id uuid primary key, email text);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to public;
  `);
  await db.exec(readFileSync(new URL('../migrations/20261211000000_initial.sql', import.meta.url), 'utf8'));
  await db.exec(readFileSync(new URL('../migrations/20261211010000_frontend_reads.sql', import.meta.url), 'utf8'));
  equal(await scalar("select count(*)::integer from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and c.relrowsecurity"), 8);
  equal(await scalar("select count(*)::integer from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','private') and has_function_privilege('anon',p.oid,'execute')"), 0);
  equal(await scalar("select count(*)::integer from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','private') and p.prosecdef and not (coalesce(p.proconfig,'{}') @> array['search_path=\"\"'])"), 0);
  for (const table of tables.filter(t => t !== 'app_config')) equal(await scalar(`select count(*)::integer from public.${table}`), 0);
  await sql('insert into auth.users(id) values ($1), ($2), ($3), ($4)', [aux, dt, outsider, inactive]);
  await sql("insert into public.profiles(id,name,role,active) values ($1,'Aux local','aux',true),($2,'DT local','dt',true),($3,'Inactivo local','aux',false)", [aux, dt, inactive]);

  await as('anon');
  for (const table of tables) await rejected(`select * from public.${table}`, [], /permission denied/);
  await rejected('select public.start_folio(12, 2026)', [], /permission denied/);
  await as('authenticated', outsider);
  await rejected('select public.dashboard_publication()', [], /Perfil sin permiso/);
  await rejected('select * from public.user_directory()', [], /Perfil sin permiso/);
  for (const table of tables) equal(await scalar(`select count(*)::integer from public.${table}`), 0);
  await rejected('select public.start_folio(12,2026)', [], /Perfil sin permiso/);
  await as('authenticated', inactive);
  await rejected('select public.start_folio(12,2026)', [], /Perfil sin permiso/);
  await as('authenticated', dt);
  await rejected('select public.start_folio(12,2026)', [], /Perfil sin permiso/);
  await sql("select public.set_dt_email('dt@example.test')");
  await rejected("select public.set_dt_email('inválido')", [], /check constraint/);
  await rejected('select public.set_dt_email(null)', [], /correo válido/);

  await as('authenticated', aux);
  await rejected("select private.require_role('aux')", [], /permission denied/);
  equal(await scalar("select public.dashboard_publication()->'folio'"), null);
  equal(await scalar('select count(*)::integer from public.profiles'), 1);
  for (const table of tables) {
    await rejected(`delete from public.${table}`, [], /permission denied/);
    await rejected(`update public.${table} set ${table === 'profiles' ? "role='dt'" : table === 'medications' ? "description='manipulado'" : table === 'app_config' ? 'dt_email=null' : table === 'folios' || table === 'medication_records' || table === 'notifications' ? "status='manipulado'" : table === 'published_reports' ? 'version=999' : "action='manipulado'"}`, [], /permission denied/);
    await rejected(`insert into public.${table} default values`, [], /permission denied/);
  }
  await rejected("select public.set_dt_email('aux@example.test')", [], /Perfil sin permiso/);
  const folio = await scalar('select public.start_folio(12,2026)');
  await rejected('select public.start_folio(11,2026)', [], /unique constraint/);
  const save = (barcode, description = 'Medicamento local', id = null, confirm = false, quantity = 3, lot = 'L1') =>
    scalar("select public.save_record($1,$2,$3,$4,'2027-01-15',$5,'',$6,$7)", [folio, barcode, description, lot, quantity, id, confirm]);
  const rec = await save('001234');
  equal(await scalar('select barcode from public.medication_records where id=$1', [rec]), '001234');
  equal(await scalar('select count(*)::integer from public.medications'), 0);
  await assert.rejects(() => save('001234'), /confirmación/); checks++;
  const duplicate = await save('001234', 'Medicamento local', null, true);
  await assert.rejects(() => save('BAD!', 'Inválido'), /check constraint/); checks++;
  await assert.rejects(() => save('000002', 'Cantidad inválida', null, false, 0), /check constraint/); checks++;
  await rejected("select public.save_record($1,'000002','Fecha','L1','1999-01-01',1)", [folio], /check constraint/);
  await sql("select public.annul_record($1,'Duplicado anulado en prueba local')", [duplicate]);
  await rejected("select public.annul_record($1,'x')", [rec], /motivo/);
  await sql("select public.save_folio_notes($1,'Observaciones publicadas')", [folio]);
  await rejected('select public.save_folio_notes($1,$2)', [folio, 'x'.repeat(501)], /check constraint/);
  await as('authenticated', dt);
  await rejected("select public.save_record($1,'000003','Sin permiso','L1','2027-01-01',1)", [folio], /Perfil sin permiso/);
  await rejected('select public.close_folio($1)', [folio], /Perfil sin permiso/);
  await as('authenticated', aux);
  equal(await scalar('select public.close_folio($1)', [folio]), 1);
  await rejected('select public.close_folio($1)', [folio], /ya cerrado/);
  await rejected("select public.reopen_folio($1,'Corrección solicitada')", [folio], /Perfil sin permiso/);
  await rejected("select public.save_folio_notes($1,'No permitido')", [folio], /cerrado/);
  await assert.rejects(() => save('001234', 'Medicamento local', rec), /cerrado/); checks++;
  equal(await scalar('select count(*)::integer from public.folios'), 0);
  equal(await scalar('select count(*)::integer from public.medication_records'), 0);
  equal(await scalar('select count(*)::integer from public.published_reports'), 0);
  equal(await scalar('select count(*)::integer from public.audit_events'), 0);
  await as('authenticated', dt);
  const snapshot = await scalar('select records from public.published_reports where folio_id=$1', [folio]);
  const dashboardBefore = await scalar('select public.dashboard_publication()');
  equal(dashboardBefore.summary.count, 1);
  equal(dashboardBefore.summary.units, 3);
  equal(snapshot.length, 1);
  equal(snapshot[0].quantity, 3);
  equal(await scalar('select count(*)::integer from public.notifications'), 1);
  await rejected("select public.reopen_folio($1,'corto')", [folio], /motivo/);
  await sql("select public.reopen_folio($1,'Corrección de cantidad local')", [folio]);
  await as('authenticated', aux);
  await save('001234', 'Medicamento local', rec, false, 7);
  await sql("select public.save_folio_notes($1,'Cambio pendiente')", [folio]);
  await as('authenticated', dt);
  equal(await scalar('select records from public.published_reports where folio_id=$1', [folio]), snapshot);
  const dashboardDuring = await scalar('select public.dashboard_publication()');
  equal(dashboardDuring.summary, dashboardBefore.summary);
  equal(dashboardDuring.upcoming, dashboardBefore.upcoming);
  equal(await scalar('select notes from public.published_reports where folio_id=$1', [folio]), 'Observaciones publicadas');
  await as('authenticated', aux);
  equal(await scalar('select public.close_folio($1)', [folio]), 2);
  await as('authenticated', dt);
  equal(await scalar('select count(*)::integer from public.notifications'), 2);
  equal(await scalar("select (records->0->>'quantity')::integer from public.published_reports where folio_id=$1", [folio]), 7);

  // La reapertura de un folio histórico no puede coexistir con otro editable.
  await as('authenticated', aux);
  const next = await scalar('select public.start_folio(1,2027)');
  await as('authenticated', dt);
  await rejected("select public.reopen_folio($1,'Corrección histórica local')", [folio], /unique constraint/);
  await as('authenticated', aux);
  // Conflicto dentro del folio: cierre atómico sin catálogo, reporte ni notificación parcial.
  const add = (barcode, description, lot) => scalar("select public.save_record($1,$2,$3,$4,'2027-04-01',1)", [next, barcode, description, lot]);
  await add('009999', 'Descripción A', 'A');
  const conflict = await add('009999', 'Descripción B', 'B');
  await rejected('select public.close_folio($1)', [next], /Conflicto de descripción.*009999/);
  equal(await scalar("select status from public.folios where id=$1", [next]), 'abierta');
  equal(await scalar("select count(*)::integer from public.medications where barcode='009999'"), 0);
  await sql("select public.annul_record($1,'Resolver conflicto de descripción')", [conflict]);
  // Conflicto con catálogo publicado, sin sobrescritura silenciosa.
  const existing = await add('001234', 'Descripción conflictiva', 'C');
  await rejected('select public.close_folio($1)', [next], /Conflicto de descripción.*001234/);
  equal(await scalar("select description from public.medications where barcode='001234'"), 'Medicamento local');
  await sql("select public.annul_record($1,'Resolver conflicto con catálogo')", [existing]);
  await as('authenticated', dt);
  equal(await scalar('select count(*)::integer from public.notifications'), 2);
  equal(await scalar('select count(*)::integer from public.published_reports'), 1);
  await as('authenticated', aux);
  equal(await scalar('select public.close_folio($1)', [next]), 1);
  await rejected('select public.start_folio(12,2026)', [], /unique constraint/);
  const empty = await scalar('select public.start_folio(2,2027)');
  await as('postgres');
  await db.exec('update public.app_config set dt_email=null');
  await as('authenticated', aux);
  await rejected('select public.close_folio($1)', [empty], /Configure el correo/);
  await as('authenticated', dt);
  equal(await scalar('select count(*)::integer from public.published_reports where folio_id=$1', [empty]), 0);
  await sql("select public.set_dt_email('dt@example.test')");
  await as('authenticated', aux);
  equal(await scalar('select public.close_folio($1)', [empty]), 1);
  await as('authenticated', dt);
  equal(await scalar('select records from public.published_reports where folio_id=$1', [empty]), []);
  const emptyDashboard = await scalar('select public.dashboard_publication()');
  equal(emptyDashboard.summary.count, 0);
  equal(emptyDashboard.summary.by.vencido.count, 0);
  await as('authenticated', aux);
  equal(await scalar("select count(*)::integer from public.user_directory() where email is not null"), 0);

  for (const [expiration, expected] of [
    ['2026-12-10', 'vencido'], ['2026-12-11', 'vencido'], ['2026-12-12', 'mes'],
    ['2027-01-01', 'critico'], ['2027-02-28', 'critico'], ['2027-03-01', 'precaucion'],
    ['2027-04-30', 'precaucion'], ['2027-05-01', 'preventivo'], ['2027-06-30', 'preventivo'], ['2027-07-01', 'fuera'],
  ]) equal(await scalar("select public.classify_expiration($1,'2026-12-11')", [expiration]), expected);

  await as('authenticated', inactive);
  await rejected('select public.dashboard_publication()', [], /Perfil sin permiso/);
  for (const table of tables) equal(await scalar(`select count(*)::integer from public.${table}`), 0);
  await rejected('select public.close_folio($1)', [next], /Perfil sin permiso/);
  await as('postgres');
  await db.exec(readFileSync(new URL('../migrations/20261214000000_notification_delivery.sql', import.meta.url), 'utf8'));
  equal(await scalar('select count(*)::integer from public.notifications where delivery_enabled'), 0);
  const oldId = await scalar('select id from public.notifications limit 1');
  await as('service_role');
  await rejected('select public.claim_notification($1,$2)', [oldId, aux], /antigua|vigente/);
  await as('anon');
  await rejected('select public.notification_status()', [], /permission denied/);
  await rejected('select public.claim_notification($1,$2)', [oldId, aux], /permission denied/);
  await as('authenticated', aux);
  await rejected('select public.claim_notification($1,$2)', [oldId, aux], /permission denied/);
  const mailFolio = await scalar('select public.start_folio(12,2099)');
  equal(await scalar('select public.close_folio($1)', [mailFolio]), 1);
  const mailId = await scalar('select id from public.notification_status() where folio_id=$1', [mailFolio]);
  const otherAux = '00000000-0000-4000-8000-000000000005';
  await as('postgres');
  await sql('insert into auth.users(id) values ($1)', [otherAux]);
  await sql("insert into public.profiles(id,name,role) values ($1,'Otro auxiliar','aux')", [otherAux]);
  await as('authenticated', otherAux);
  equal(await scalar('select count(*)::integer from public.notification_status()'), 0);
  await as('service_role');
  await rejected('select public.claim_notification($1,$2)', [mailId, otherAux], /no autorizada/);
  await rejected('select public.claim_notification($1,$2)', [mailId, outsider], /Perfil sin permiso/);
  await rejected('select public.claim_notification($1,$2)', [mailId, inactive], /Perfil sin permiso/);
  const claim = await scalar('select public.claim_notification($1,$2)', [mailId, aux]);
  equal(claim.records, []);
  await rejected('select public.claim_notification($1,$2)', [mailId, aux], /bloqueado/);
  await sql("select public.finish_notification($1,$2,'fallida','dev@example.test',null,'HTTP 429')", [mailId, claim.attempt_id]);
  await rejected('select public.claim_notification($1,$2)', [mailId, aux], /bloqueado/);
  await as('postgres');
  equal(await scalar('select status from public.folios where id=$1', [mailFolio]), 'cerrada');
  equal(await scalar('select version from public.published_reports where folio_id=$1', [mailFolio]), 1);
  await sql("update public.notifications set attempted_at=now()-interval '61 seconds' where id=$1", [mailId]);
  await as('service_role');
  const retry = await scalar('select public.claim_notification($1,$2)', [mailId, dt]);
  await rejected("select public.finish_notification($1,$2,'enviada','dev@example.test','id',null)", [mailId, claim.attempt_id], /Intento inexistente/);
  await sql("select public.finish_notification($1,$2,'enviada','dev@example.test','brevo-id',null)", [mailId, retry.attempt_id]);
  await rejected('select public.claim_notification($1,$2)', [mailId, aux], /bloqueado/);
  await as('authenticated', dt);
  await sql("select public.reopen_folio($1,'Corrección local para probar nuevo cierre')", [mailFolio]);
  await as('authenticated', aux);
  equal(await scalar('select public.close_folio($1)', [mailFolio]), 2);
  const mailId2 = await scalar('select id from public.notification_status() where folio_id=$1', [mailFolio]);
  equal(mailId2 !== mailId, true);
  await as('service_role');
  await rejected('select public.claim_notification($1,$2)', [mailId, aux], /antigua/);
  const uncertain = await scalar('select public.claim_notification($1,$2)', [mailId2, aux]);
  await sql("select public.finish_notification($1,$2,'incierta','dev@example.test',null,'timeout')", [mailId2, uncertain.attempt_id]);
  await rejected('select public.claim_notification($1,$2)', [mailId2, aux], /bloqueado/);
  await as('postgres');
  await sql("update public.notifications set status='fallida',attempts=3,attempted_at=now()-interval '61 seconds' where id=$1", [mailId2]);
  await as('service_role');
  await rejected('select public.claim_notification($1,$2)', [mailId2, dt], /bloqueado/);
  await as('authenticated', aux);
  await rejected("select public.finish_notification($1,$2,'enviada','dev@example.test','fake',null)", [mailId2, uncertain.attempt_id], /permission denied/);
  await as('postgres');
  equal(await scalar("select count(*)::integer from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and c.relrowsecurity"), 8);
  const policiesBefore = await sql("select * from pg_policies where schemaname='public' order by tablename,policyname");
  await db.exec(readFileSync(new URL('../migrations/20261214010000_close_both_profiles.sql', import.meta.url), 'utf8'));
  equal(await sql("select * from pg_policies where schemaname='public' order by tablename,policyname"), policiesBefore);
  await as('authenticated', aux);
  const dtCloseFolio = await scalar('select public.start_folio(11,2099)');
  await as('authenticated', dt);
  equal(await scalar('select public.close_folio($1)', [dtCloseFolio]), 1);
  await as('authenticated', aux);
  await rejected("select public.reopen_folio($1,'No permitido al Auxiliar')", [dtCloseFolio], /Perfil sin permiso/);
  await as('authenticated', inactive);
  await rejected('select public.close_folio($1)', [dtCloseFolio], /Perfil sin permiso/);
  console.log(`OK: ${checks} comprobaciones SQL; migraciones y RPC ejecutadas solo en PostgreSQL en memoria.`);
} finally {
  await db.close();
}
