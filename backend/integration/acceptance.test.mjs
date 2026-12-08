import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

// Explicit opt-in: this writes fresh lots to a real running Fabric ledger.
const enabled = process.env.RUN_FABRIC_INTEGRATION === '1';
const base = process.env.API_BASE_URL ?? 'http://127.0.0.1:3001';
const users = ['atlas-amine', 'atlas-salma', 'jadida-youssef', 'jadida-hiba'];
async function request(path, user, body) {
  const r = await fetch(base + path, { method: body === undefined ? 'GET' : 'POST',
    headers: { ...(user ? { 'X-Demo-User': user } : {}), ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(65000) });
  assert.match(r.headers.get('content-type'), /application\/json/);
  return { status: r.status, body: await r.json() };
}
function error(response, status, code) {
  assert.equal(response.status, status, JSON.stringify(response.body));
  assert.equal(response.body.error.code, code);
}
function committed(response, status, state) {
  assert.equal(response.status, status, JSON.stringify(response.body));
  assert.match(response.body.transactionId, /^[0-9a-f]{64}$/i);
  assert.equal(response.body.data.lastTxId, response.body.transactionId);
  assert.equal(response.body.data.status, state);
  assert.equal(response.body.data.quantity, 20);
  return response.body.data;
}
async function visible(id, user, expected) {
  // Peers in different organizations can catch up at different times. Retry
  // read-only observations, never a write with an uncertain outcome.
  let result;
  for (let i = 0; i < 40; i++) {
    result = await request(`/api/lots/${id}`, user);
    if (result.status === 200 && result.body.data.lastTxId === expected.lastTxId) break;
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  assert.equal(result.status, 200);
  assert.deepEqual(result.body.data, expected);
}
test('real Fabric HTTP acceptance: four identities, histories, errors, concurrency and repeatability', {
  skip: enabled ? false : 'Set RUN_FABRIC_INTEGRATION=1 with a running API, enrolled network and deployed chaincode.',
  timeout: 300000,
}, async () => {
  assert.deepEqual((await request('/health')).body, { status: 'ok' });
  for (const user of users) assert.equal((await request('/api/me', user)).body.data.userId, user);
  error(await request('/api/lots', 'unknown'), 401, 'INVALID_DEMO_USER');
  const fresh = () => `LOT-API-${randomUUID()}`;
  const input = id => ({ id, title: '20 unopened boxes of tiles', description: 'White tiles, unopened boxes',
    category: 'tiles', quantity: 20, unit: 'box', location: 'El Jadida' });
  for (let run = 0; run < 2; run++) {
    const id = fresh(), url = `/api/lots/${id}`;
    const created = committed(await request('/api/lots', 'atlas-amine', input(id)), 201, 'AVAILABLE');
    assert.equal(created.ownerOrg, 'Org1MSP'); assert.equal(created.createdBy, 'atlas-amine');
    assert.equal(created.reservedByOrg, null); assert.equal(created.reservedByUser, null); assert.equal(created.confirmedBy, null);
    await visible(id, 'jadida-youssef', created);
    error(await request(url + '/reserve', 'atlas-salma', {}), 403, 'FORBIDDEN');
    await visible(id, 'atlas-amine', created);
    const reserved = committed(await request(url + '/reserve', 'jadida-youssef', {}), 200, 'RESERVED');
    assert.equal(reserved.reservedByOrg, 'Org2MSP'); assert.equal(reserved.reservedByUser, 'jadida-youssef');
    assert.equal(reserved.createdAt, created.createdAt);
    error(await request(url + '/reserve', 'jadida-hiba', {}), 409, 'INVALID_STATE');
    await visible(id, 'jadida-hiba', reserved);
    await visible(id, 'atlas-amine', reserved);
    error(await request(url + '/confirm-pickup', 'atlas-amine', {}), 403, 'FORBIDDEN');
    await visible(id, 'atlas-amine', reserved);
    const final = committed(await request(url + '/confirm-pickup', 'jadida-hiba', {}), 200, 'HANDED_OVER');
    assert.equal(final.confirmedBy, 'jadida-hiba'); assert.equal(final.createdAt, created.createdAt);
    assert.equal(final.reservedByUser, reserved.reservedByUser);
    for (const user of users) {
      await visible(id, user, final);
      const history = await request(url + '/history', user);
      assert.equal(history.status, 200);
      assert.equal(history.body.data.length, 3);
      assert.deepEqual(history.body.data.map(h => h.value), [created, reserved, final]);
      for (const entry of history.body.data) {
        assert.equal(entry.txId, entry.value.lastTxId); assert.equal(entry.isDelete, false);
        assert.ok(Number.isFinite(Date.parse(entry.timestamp)));
      }
    }
    error(await request('/api/lots', 'atlas-amine', input(id)), 409, 'ALREADY_EXISTS');
    for (const quantity of [0, -1, 1.5, '20']) error(await request('/api/lots', 'atlas-amine', { ...input(fresh()), quantity }), 400, 'VALIDATION_ERROR');
    const { id: omitted, ...missingId } = input(fresh());
    error(await request('/api/lots', 'atlas-amine', missingId), 400, 'VALIDATION_ERROR');
    error(await request(`/api/lots/${fresh()}`, 'atlas-amine'), 404, 'NOT_FOUND');
    const raceId = fresh();
    const raceLot = committed(await request('/api/lots', 'atlas-amine', input(raceId)), 201, 'AVAILABLE');
    await visible(raceId, 'jadida-youssef', raceLot);
    const competitors = await Promise.all(['jadida-youssef', 'jadida-hiba'].map(user => request(`/api/lots/${raceId}/reserve`, user, {})));
    const winner = competitors.filter(r => r.status === 200), loser = competitors.filter(r => r.status !== 200);
    assert.equal(winner.length, 1, JSON.stringify(competitors)); assert.equal(loser.length, 1);
    assert.equal(loser[0].status, 409);
    assert.ok(['TRANSACTION_CONFLICT', 'INVALID_STATE'].includes(loser[0].body.error.code));
    const won = committed(winner[0], 200, 'RESERVED');
    for (const user of ['atlas-amine', 'jadida-hiba']) await visible(raceId, user, won);
    for (const user of ['atlas-amine', 'jadida-youssef']) {
      const lots = await request('/api/lots', user);
      assert.equal(lots.status, 200);
      const ids = lots.body.data.map(lot => lot.id);
      assert.deepEqual(ids, [...ids].sort());
      assert.ok(ids.includes(id)); assert.ok(ids.includes(raceId));
    }
    console.log(JSON.stringify({ run: run + 1, id, transactionIds: [created.lastTxId, reserved.lastTxId, final.lastTxId], raceId, winningTransactionId: won.lastTxId }));
  }
});
