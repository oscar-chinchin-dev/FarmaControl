import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHandler, message } from '../functions/send-notification/handler.mjs';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const id = '00000000-0000-4000-8000-000000000010';
const notification = { id, attempt_id: id, recipient: 'direcciontecnica.farmaurrutia@gmail.com', folio: id,
  month: 12, year: 2026, closed_by: 'Auxiliar', closed_at: '2026-12-14T16:00:00Z',
  records: [{ barcode: '0001', quantity: 3 }, { barcode: '0001', quantity: 2 }] };
function fixture(options = {}) {
  const calls = [], sent = [];
  const config = { SUPABASE_URL: 'https://example.supabase.co', SUPABASE_ANON_KEY: 'public', SUPABASE_SERVICE_ROLE_KEY: 'server-only', BREVO_API_KEY: 'server-only', SENDER_EMAIL: 'sender@example.test', SENDER_NAME: 'FarmaControl', NOTIFICATION_TEST_EMAIL: 'developer@example.test', ...options.config };
  const handler = createHandler({ env: n => config[n], createClient: () => ({
    auth: { getUser: async () => ({ data: options.unauth ? null : { user: { id } }, error: null }) },
    rpc: async (name, params) => {
      calls.push({ name, params });
      if (name === 'claim_notification') return options.claimError ? { error: { code: options.claimError } } : { data: notification };
      return { error: options.finishError ? {} : null };
    },
  }), fetch: async (url, init) => {
    sent.push({ url, body: JSON.parse(init.body) });
    if (options.network) throw new Error('network');
    return new Response(JSON.stringify(options.result || { messageId: 'brevo-id' }), { status: options.http || 201 });
  } });
  const invoke = (body = { notification_id: id }, auth = true) => handler(new Request('https://edge.test', { method: 'POST', headers: auth ? { authorization: 'Bearer session' } : {}, body: JSON.stringify(body) }));
  return { invoke, calls, sent };
}
test('rechaza sin sesión, sesión inválida y campos arbitrarios antes de reclamar', async () => {
  for (const [opts, body, auth, status] of [[{}, undefined, false, 401], [{ unauth: true }, undefined, true, 401], [{}, { notification_id: id, to: 'other@test.cl' }, true, 400], [{}, { notification_id: 'wrong' }, true, 400]]) {
    const f = fixture(opts); assert.equal((await f.invoke(body, auth)).status, status); assert.equal(f.calls.length, 0); assert.equal(f.sent.length, 0);
  }
});
test('configuración ausente y DT como destinatario de prueba bloquean envíos', async () => {
  for (const address of ['', 'direcciontecnica.farmaurrutia@gmail.com']) {
    const f = fixture({ config: { NOTIFICATION_TEST_EMAIL: address } });
    assert.equal((await f.invoke()).status, 503); assert.equal(f.calls.length, 0);
  }
});
test('autorización y bloqueo de duplicados impiden llamar a Brevo', async () => {
  for (const code of ['42501', 'P0001']) {
    const f = fixture({ claimError: code }); assert.equal((await f.invoke()).status, code === '42501' ? 403 : 409); assert.equal(f.sent.length, 0);
  }
});
test('envía exclusivamente a prueba y registra aceptación, no recepción', async () => {
  const f = fixture(); const response = await f.invoke(); assert.equal(response.status, 200);
  assert.equal((await response.json()).status, 'enviada');
  assert.deepEqual(f.sent[0].body.to, [{ email: 'developer@example.test' }]);
  assert.equal(f.sent[0].body.headers.idempotencyKey, id);
  assert.equal(f.calls[1].params.p_message_id, 'brevo-id');
  assert.equal(f.calls[0].params.p_actor, id);
  assert.match(f.sent[0].body.textContent, /https:\/\/farmacontrol-urrutia\.netlify\.app\//);
});
test('rechazos confirmados son fallidos; timeout, 5xx y duplicados quedan inciertos', async () => {
  for (const [opts, status] of [[{ http: 429, result: { code: 'rate_limit' } }, 'fallida'], [{ http: 400, result: { code: 'invalid_parameter' } }, 'fallida'], [{ http: 500 }, 'incierta'], [{ network: true }, 'incierta'], [{ http: 400, result: { code: 'duplicate_parameter' } }, 'incierta']]) {
    const f = fixture(opts); await f.invoke(); assert.equal(f.calls[1].params.p_status, status);
    assert.doesNotMatch(f.calls[1].params.p_error, /server-only/);
  }
});
test('fallo al persistir exige conciliación y no repite el envío', async () => {
  const f = fixture({ finishError: true }); assert.equal((await f.invoke()).status, 503); assert.equal(f.sent.length, 1);
});
test('contenido usa snapshot, totales y enlace; sin adjuntos', () => {
  const m = message(notification, 'https://farma.example');
  assert.match(m.subject, /Revisión mensual de vencimientos finalizada/);
  for (const text of ['Registros: 2', 'Medicamentos distintos: 1', 'Total de unidades: 5', 'https://farma.example', 'Auxiliar']) assert.ok(m.textContent.includes(text));
  assert.equal(m.attachment, undefined);
});
test('CORS admite únicamente el origen definitivo y rechaza otros sitios y loopback', async () => {
  for (const origin of ['https://farmacontrol-urrutia.netlify.app']) {
    const response = await createHandler({env:()=>'',createClient:()=>{},fetch:()=>{}})(new Request('https://edge.test', {method:'OPTIONS',headers:{origin}}));
    assert.equal(response.status, 204);
    assert.equal(response.headers.get('Access-Control-Allow-Origin'), origin);
  }
  for (const origin of ['https://untrusted.example', 'http://127.0.0.1:8000', 'http://localhost:49152']) {
    const response = await createHandler({env:()=>'',createClient:()=>{},fetch:()=>{}})(new Request('https://edge.test', {method:'OPTIONS',headers:{origin}}));
    assert.equal(response.status, 403);
    assert.equal(response.headers.get('Access-Control-Allow-Origin'), null);
  }
});
test('fallo de correo conserva cierre; invoca solo notificación de la versión nueva', async () => {
  const calls = []; let version = 0;
  const api = { rpc: async name => {
    if (name === 'close_folio') { version++; calls.push('close'); return { data: version }; }
    if (name === 'notification_status') return { data: Array.from({ length: version }, (_, i) => ({ id: id.slice(0, -1) + i, folio_id: id, report_version: i + 1, delivery_enabled: true, status: 'no_enviada' })) };
    return { data: [] };
  }, from: table => {
    const query = { select: () => query, eq: () => query, maybeSingle: async () => ({ data: { id, role: 'aux', active: true } }), order: () => query, range: async () => ({ data: [] }) }; return query;
  }, functions: { invoke: async (name, args) => { calls.push(args.body.notification_id); throw new Error('network'); } } };
  const FC = { mapFolio: x => x, mapRecord: x => x, mapAudit: x => x };
  const source = readFileSync(new URL('../../index/js/store.js', import.meta.url), 'utf8').replace("(await import('./supabase-client.js')).supabase", 'testApi');
  vm.runInNewContext(source, { window: { FC }, testApi: api }); await FC.connect(); FC.session.user = { id };
  for (let i = 0; i < 2; i++) { const result = await FC.actions.closeRevision(id); assert.ok(result.error); assert.equal(version, i + 1); }
  assert.deepEqual(calls, ['close', id.slice(0, -1) + '0', 'close', id.slice(0, -1) + '1']);
});
