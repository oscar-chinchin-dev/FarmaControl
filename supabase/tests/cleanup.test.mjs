// node supabase/tests/cleanup.test.mjs <PGlite existente> <respaldo privado>
// Solo copia efímera: nunca conecta con Supabase ni elimina archivos.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const { PGlite } = createRequire(resolve(process.argv[2], 'package.json'))('@electric-sql/pglite');
const backup = JSON.parse(readFileSync(resolve(process.argv[3], 'application-data.json'), 'utf8'));
const db = new PGlite();
const query = async (s, p=[]) => (await db.query(s,p)).rows;
try {
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create schema auth; create table auth.users(id uuid primary key,email text);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    grant usage on schema auth to public;`);
  for (const name of ['20261211000000_initial.sql','20261211010000_frontend_reads.sql','20261214000000_notification_delivery.sql','20261214010000_close_both_profiles.sql'])
    await db.exec(readFileSync(new URL('../migrations/'+name,import.meta.url),'utf8'));
  for (const profile of backup.profiles) await query('insert into auth.users(id) values($1)',[profile.id]);
  for (const table of ['profiles','medications','folios','medication_records','published_reports','audit_events','notifications'])
    await query(`insert into public.${table} select * from jsonb_populate_recordset(null::public.${table},$1::jsonb)`,[JSON.stringify(backup[table])]);
  // Fila ajena al inventario, solo en esta copia: debe sobrevivir exactamente.
  const sentinel = '00000010-0000-4000-8000-000000000099';
  await query("insert into public.folios(id,month,year,status,opened_by,closed_by,closed_at,notes) values($1,1,2090,'cerrada',$2,$2,now(),'CONTROL_REAL_NO_BORRAR')",[sentinel,backup.profiles[0].id]);
  const protectedRow = (await query('select to_jsonb(f) as row from public.folios f where id=$1',[sentinel]))[0].row;
  const snapshot = async () => query("select (select jsonb_agg(to_jsonb(f) order by id) from public.folios f) as folios,(select jsonb_agg(to_jsonb(r) order by id) from public.medication_records r) as records,(select count(*) from public.notifications) as notifications");
  const before = await snapshot();
  const sql = readFileSync(new URL('../maintenance/cleanup-test-data.sql',import.meta.url),'utf8');
  await assert.rejects(db.exec(sql),/Limpieza no autorizada/);
  await db.exec('rollback');
  assert.deepEqual(await snapshot(),before);
  const approved = sql.replace("= 'NO'", "= 'HANDOFF10_APPROVED'");
  await db.exec(approved);
  assert.deepEqual(await snapshot(),before); // ROLLBACK por defecto conserva la copia.
  await db.exec(approved.replace('\nrollback;', '\ncommit;'));
  assert.equal((await query('select count(*)::int as count from public.folios'))[0].count,1);
  assert.equal((await query('select count(*)::int as count from public.medication_records'))[0].count,0);
  assert.equal((await query('select count(*)::int as count from public.profiles'))[0].count,2);
  assert.equal((await query('select count(*)::int as count from public.medications'))[0].count,0);
  for (const table of ['notifications','published_reports']) assert.equal((await query(`select count(*)::int as count from public.${table}`))[0].count,0);
  assert.equal((await query('select count(*)::int as count from public.audit_events'))[0].count,0);
  const kept = (await query('select to_jsonb(f) as row from public.folios f'))[0].row;
  assert.deepEqual(kept,protectedRow);
  console.log('OK: limpieza ensayada solo en copia local; bloqueada sin autorización, ROLLBACK conserva datos y COMMIT local elimina solo los 5 folios ficticios y su catálogo, conservando una fila ajena al inventario.');
} finally { await db.close(); }
