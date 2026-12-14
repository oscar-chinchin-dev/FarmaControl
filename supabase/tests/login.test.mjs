import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

test('alias sin distinguir mayúsculas resuelven cuentas Auth existentes', async () => {
  const calls = [];
  const api = { auth: { signInWithPassword: async args => { calls.push(args); return { data: { session: null } }; } } };
  const FC = {};
  const source = readFileSync(new URL('../../index/js/store.js', import.meta.url), 'utf8')
    .replace("(await import('./supabase-client.js')).supabase", 'testApi');
  vm.runInNewContext(source, { window: { FC }, testApi: api });
  await FC.connect(); FC.loadSession = async () => {};
  const password = 'test-value-' + Date.now();
  await FC.signIn(' AuXiLiAr ', password);
  await FC.signIn('qUiMiCo', password);
  assert.equal(calls[0].email, 'auxiliar@farmacontrol.example');
  assert.equal(calls[1].email, 'dt@farmacontrol.example');
  assert.equal(calls[1].password, password);
  for (const username of ['unknown', 'toString', '__proto__', 'dt@farmacontrol.example']) {
    await assert.rejects(FC.signIn(username, password), /Usuario o contraseña incorrectos/);
  }
  assert.equal(calls.length, 2);
});
