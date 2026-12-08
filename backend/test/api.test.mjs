import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApp } from '../dist/app.js';
import { ApiError, statusCodes } from '../dist/errors.js';

const lot = { docType: 'materialLot', id: 'LOT-1', title: 'Tiles', description: '', category: 'tiles',
  quantity: 20, unit: 'box', location: 'El Jadida', ownerOrg: 'Org1MSP', createdBy: 'atlas-amine',
  reservedByOrg: null, reservedByUser: null, confirmedBy: null, status: 'AVAILABLE',
  createdAt: '2026-12-03T10:00:00.000Z', updatedAt: '2026-12-03T10:00:00.000Z', lastTxId: 'tx-1' };
const input = { id: 'LOT-1', title: ' Tiles ', quantity: 20, unit: 'box', category: 'tiles', location: ' El Jadida ' };
async function fixture(t, overrides = {}) {
  const calls = [], logs = [];
  const ledger = {
    async evaluate(...args) { calls.push(args); return args[1] === 'ListLots' ? [lot] : args[1] === 'GetLotHistory' ? [] : lot; },
    async submit(...args) { calls.push(args); return { data: lot, transactionId: lot.lastTxId }; },
    close() {}, ...overrides,
  };
  const server = createApp(ledger, entry => logs.push(entry)).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }));
  const url = `http://127.0.0.1:${server.address().port}`;
  const request = async (path, options = {}) => {
    const { user = 'atlas-amine', body, headers, ...rest } = options;
    const response = await fetch(url + path, { ...rest, headers: {
      ...(user === null ? {} : { 'X-Demo-User': user }), ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...headers,
    }, ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }) });
    return { status: response.status, headers: response.headers, body: response.status === 204 ? null : await response.json() };
  };
  return { request, calls, logs };
}
test('process health requires no identity and does not query Fabric', async t => {
  const f = await fixture(t);
  assert.deepEqual((await f.request('/health', { user: null })).body, { status: 'ok' });
  assert.equal(f.calls.length, 0);
});
test('every API route allowlists identity before parsing bodies', async t => {
  const f = await fixture(t);
  for (const user of [null, 'unknown', 'constructor', 'toString', 'atlas-amine, jadida-hiba']) {
    for (const path of ['/api/me', '/api/lots', '/api/lots/LOT-1', '/api/lots/LOT-1/history', '/api/missing']) {
      const response = await f.request(path, { user });
      assert.equal(response.status, 401);
      assert.equal(response.body.error.code, 'INVALID_DEMO_USER');
    }
    assert.equal((await f.request('/api/lots', { user, method: 'POST', body: '{broken' })).status, 401);
  }
  assert.equal(f.calls.length, 0);
});
test('all four fixed company profiles', async t => {
  const f = await fixture(t);
  for (const [userId, orgId, organizationName] of [
    ['atlas-amine', 'Org1MSP', 'Atlas Construction'], ['atlas-salma', 'Org1MSP', 'Atlas Construction'],
    ['jadida-youssef', 'Org2MSP', 'Jadida Bâtiment'], ['jadida-hiba', 'Org2MSP', 'Jadida Bâtiment'],
  ]) assert.deepEqual((await f.request('/api/me', { user: userId })).body, { data: { userId, orgId, organizationName } });
});
test('read routes evaluate exact methods and retain JSON nulls/numbers', async t => {
  const f = await fixture(t);
  for (const [path, method, args, data] of [
    ['/api/lots', 'ListLots', [], [lot]], ['/api/lots/LOT-1', 'ReadLot', ['LOT-1'], lot],
    ['/api/lots/LOT-1/history', 'GetLotHistory', ['LOT-1'], []],
  ]) {
    const response = await f.request(path, { user: 'jadida-hiba' });
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /application\/json/);
    assert.deepEqual(response.body, { data });
    assert.deepEqual(f.calls.at(-1), ['jadida-hiba', method, args]);
  }
});
test('mutation routes forward exact normalized arguments and transaction envelopes', async t => {
  const f = await fixture(t);
  const created = await f.request('/api/lots', { method: 'POST', body: input });
  assert.equal(created.status, 201);
  assert.deepEqual(created.body, { data: lot, transactionId: 'tx-1' });
  assert.deepEqual(JSON.parse(f.calls[0][2][0]), { ...input, title: 'Tiles', location: 'El Jadida', description: '' });
  assert.equal(f.calls[0][1], 'CreateLot');
  for (const [route, method] of [['reserve', 'ReserveLot'], ['confirm-pickup', 'ConfirmPickup']]) {
    assert.equal((await f.request(`/api/lots/LOT-1/${route}`, { method: 'POST', body: {}, user: 'jadida-youssef' })).status, 200);
    assert.deepEqual(f.calls.at(-1), ['jadida-youssef', method, ['LOT-1']]);
  }
});
test('reject invalid quantities, fields, IDs, bodies, JSON, media, and excessive size before Gateway', async t => {
  const f = await fixture(t);
  const badInputs = [null, [], {}, { ...input, id: '' }, { ...input, id: 'a'.repeat(65) }, { ...input, id: 'a/b' },
    ...[0, -1, 1.5, '20', Number.MAX_SAFE_INTEGER + 1].map(quantity => ({ ...input, quantity })),
    ...['ownerOrg', 'createdBy', 'privateKey', '__proto__'].map(key => JSON.parse(JSON.stringify(input).slice(0, -1) + `,"${key}":"bad"}`)),
    { ...input, category: 'stone' }, { ...input, unit: 'ton' }, { ...input, title: '  ' },
    { ...input, location: 'a'.repeat(121) }, { ...input, description: null }, { ...input, description: 'a'.repeat(1001) }];
  for (const body of badInputs) {
    const response = await f.request('/api/lots', { method: 'POST', body });
    assert.equal(response.status, 400, JSON.stringify(body));
    assert.equal(response.body.error.code, 'VALIDATION_ERROR');
  }
  for (const body of [undefined, '{broken', 'x'.repeat(17000)]) {
    assert.equal((await f.request('/api/lots', { method: 'POST', body })).status, 400);
  }
  assert.equal((await f.request('/api/lots', { method: 'POST', body: '{}', headers: { 'Content-Type': 'text/plain' } })).status, 400);
  for (const path of ['/api/lots/bad.id', '/api/lots/bad.id/history', '/api/lots/%E0%A4%A']) {
    assert.equal((await f.request(path)).status, 400);
  }
  for (const route of ['reserve', 'confirm-pickup']) {
    for (const body of [undefined, [], { ownerOrg: 'Org2MSP' }]) {
      assert.equal((await f.request(`/api/lots/LOT-1/${route}`, { method: 'POST', body })).status, 400);
    }
  }
  assert.equal(f.calls.length, 0);
});
test('CORS permits local frontend preflight with demo header', async t => {
  const f = await fixture(t);
  const r = await f.request('/api/lots', { method: 'OPTIONS', user: null, headers: { Origin: 'http://localhost:5173', 'Access-Control-Request-Headers': 'X-Demo-User, Content-Type' } });
  assert.equal(r.status, 204);
  assert.equal(r.headers.get('access-control-allow-origin'), 'http://localhost:5173');
  assert.match(r.headers.get('access-control-allow-headers'), /X-Demo-User/);
  const blocked = await f.request('/api/me', { headers: { Origin: 'https://other.example' } });
  assert.equal(blocked.headers.get('access-control-allow-origin'), null);
});
test('all agreed error envelopes and safe transaction logging', async t => {
  let failure;
  const f = await fixture(t, { async evaluate() { throw failure; } });
  for (const [code, status] of Object.entries(statusCodes)) {
    failure = new ApiError(code, 'Safe explanation.', 'tx-failed');
    const response = await f.request('/api/lots');
    assert.equal(response.status, status);
    assert.deepEqual(response.body, { error: { code, message: 'Safe explanation.' } });
    assert.deepEqual(f.logs.at(-1), { code, transactionId: 'tx-failed' });
  }
  failure = new Error('PRIVATE KEY SECRET');
  const response = await f.request('/api/lots');
  assert.equal(response.status, 500);
  assert.ok(!JSON.stringify([response.body, f.logs]).includes('PRIVATE KEY'));
});
