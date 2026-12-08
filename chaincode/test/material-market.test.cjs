const assert = require('node:assert/strict');
const { test } = require('node:test');
const { Context } = require('fabric-contract-api');
const { contracts, MaterialMarketContract } = require('..');

const AMINE = ['Org1MSP', 'atlas-amine'];
const SALMA = ['Org1MSP', 'atlas-salma'];
const YOUSSEF = ['Org2MSP', 'jadida-youssef'];
const HIBA = ['Org2MSP', 'jadida-hiba'];
const DEFAULT_SECONDS = Date.parse('2026-12-03T10:00:00.000Z') / 1000;
const INPUT = {
  id: 'LOT-DEMO-001',
  title: '  20 unopened boxes of tiles ',
  description: ' White tiles, unopened boxes ',
  category: 'tiles',
  quantity: 20,
  unit: 'box',
  location: ' El Jadida ',
};

function fakeIterator(entries, onClose) {
  let index = 0;
  return {
    next: async () => index < entries.length ? { done: false, value: entries[index++] } : { done: true },
    close: async () => { onClose(); },
  };
}

// Simulates committed snapshots and Fabric's iterator ordering for unit tests.
// Endorsement, certificate validation, and MVCC are exercised by the live acceptance suite.
function mockLedger() {
  const state = new Map();
  const history = new Map();
  const trace = [];
  let nextTx = 0;

  function context([mspId, appUserId], { seconds = DEFAULT_SECONDS, nanos = 987_654_321 } = {}) {
    const txId = `tx-${++nextTx}`;
    const timestamp = { seconds, nanos };
    const ctx = new Context();
    ctx.setClientIdentity({
      getMSPID: () => mspId,
      getAttributeValue: name => name === 'appUserId' ? appUserId : null,
    });
    ctx.setChaincodeStub({
      getTxID: () => txId,
      getTxTimestamp: () => ({ ...timestamp, seconds: { toString: () => String(seconds) } }),
      getState: async key => {
        trace.push(['getState', key]);
        return state.get(key) ?? Buffer.alloc(0);
      },
      putState: async (key, value) => {
        trace.push(['putState', key]);
        state.set(key, Buffer.from(value));
        history.set(key, [{ txId, timestamp, value: Buffer.from(value), isDelete: false }, ...(history.get(key) ?? [])]);
      },
      getStateByRange: async (start, end) => {
        trace.push(['range', start, end]);
        const entries = [...state.keys()].filter(key => key >= start && key < end).sort()
          .map(key => ({ key, value: state.get(key) }));
        return fakeIterator(entries, () => trace.push(['closeRange']));
      },
      getHistoryForKey: async key => {
        trace.push(['history', key]);
        return fakeIterator(history.get(key) ?? [], () => trace.push(['closeHistory']));
      },
    });
    return ctx;
  }

  return { context, state, history, trace };
}

function createFixture() {
  const contract = new MaterialMarketContract();
  const ledger = mockLedger();
  return {
    contract,
    ...ledger,
    async create(caller = AMINE, input = INPUT, timestamp) {
      return JSON.parse(await contract.CreateLot(ledger.context(caller, timestamp), JSON.stringify(input)));
    },
  };
}

function rejectsWith(promise, code) {
  return assert.rejects(promise, { message: new RegExp(`^${code}: `) });
}

test('exports the named contract and exposes only the six business transactions', () => {
  assert.deepEqual(contracts, [MaterialMarketContract]);
  assert.equal(new MaterialMarketContract().getName(), 'MaterialMarketContract');
  assert.deepEqual(Object.getOwnPropertyNames(MaterialMarketContract.prototype).sort(), [
    'ConfirmPickup', 'CreateLot', 'GetLotHistory', 'ListLots', 'ReadLot', 'ReserveLot', 'constructor',
  ]);
});

test('creates, reserves and confirms from the reserving company with a different colleague', async () => {
  const { contract, context, create, trace } = createFixture();
  const created = await create();
  assert.deepEqual(created, {
    ...INPUT, title: '20 unopened boxes of tiles', location: 'El Jadida',
    docType: 'materialLot', ownerOrg: 'Org1MSP', createdBy: 'atlas-amine',
    reservedByOrg: null, reservedByUser: null, confirmedBy: null, status: 'AVAILABLE',
    createdAt: '2026-12-03T10:00:00.987Z', updatedAt: '2026-12-03T10:00:00.987Z', lastTxId: 'tx-1',
  });
  const reserved = JSON.parse(await contract.ReserveLot(context(YOUSSEF, { seconds: DEFAULT_SECONDS + 1 }), INPUT.id));
  assert.deepEqual(reserved, {
    ...created, status: 'RESERVED', reservedByOrg: 'Org2MSP', reservedByUser: 'jadida-youssef',
    updatedAt: '2026-12-03T10:00:01.987Z', lastTxId: 'tx-2',
  });
  const confirmed = JSON.parse(await contract.ConfirmPickup(context(HIBA, { seconds: DEFAULT_SECONDS + 2 }), INPUT.id));
  assert.deepEqual(confirmed, {
    ...reserved, status: 'HANDED_OVER', confirmedBy: 'jadida-hiba',
    updatedAt: '2026-12-03T10:00:02.987Z', lastTxId: 'tx-3',
  });
  const key = `lot:${INPUT.id}`;
  assert.deepEqual(trace, [
    ['getState', key], ['putState', key], ['getState', key], ['putState', key], ['getState', key], ['putState', key],
  ]);
  for (const user of [AMINE, SALMA, YOUSSEF, HIBA]) {
    assert.deepEqual(JSON.parse(await contract.ReadLot(context(user), INPUT.id)), confirmed);
  }
});

test('supports the other trade direction and defaults the description', async () => {
  const { contract, context, create } = createFixture();
  const created = await create(HIBA, { ...INPUT, description: undefined, quantity: Number.MAX_SAFE_INTEGER });
  assert.equal(created.ownerOrg, 'Org2MSP');
  assert.equal(created.createdBy, 'jadida-hiba');
  assert.equal(created.description, '');
  const reserved = JSON.parse(await contract.ReserveLot(context(SALMA), INPUT.id));
  const confirmed = JSON.parse(await contract.ConfirmPickup(context(AMINE), INPUT.id));
  assert.equal(reserved.reservedByOrg, 'Org1MSP');
  assert.equal(confirmed.confirmedBy, 'atlas-amine');
  assert.equal(confirmed.quantity, Number.MAX_SAFE_INTEGER);
});

test('rejects duplicate, forbidden and repeated mutations without writing to the lot', async () => {
  const { contract, context, create, state, trace } = createFixture();
  const key = `lot:${INPUT.id}`;
  await create();
  const available = state.get(key);
  await rejectsWith(contract.CreateLot(context(YOUSSEF), JSON.stringify(INPUT)), 'ALREADY_EXISTS');
  await rejectsWith(contract.ReserveLot(context(SALMA), INPUT.id), 'FORBIDDEN');
  await rejectsWith(contract.ConfirmPickup(context(YOUSSEF), INPUT.id), 'INVALID_STATE');
  assert.equal(state.get(key), available);

  await contract.ReserveLot(context(YOUSSEF), INPUT.id);
  const reserved = state.get(key);
  await rejectsWith(contract.ReserveLot(context(HIBA), INPUT.id), 'INVALID_STATE');
  await rejectsWith(contract.ConfirmPickup(context(AMINE), INPUT.id), 'FORBIDDEN');
  assert.equal(state.get(key), reserved);

  await contract.ConfirmPickup(context(HIBA), INPUT.id);
  const confirmed = state.get(key);
  await rejectsWith(contract.ConfirmPickup(context(YOUSSEF), INPUT.id), 'INVALID_STATE');
  await rejectsWith(contract.ReserveLot(context(AMINE), INPUT.id), 'INVALID_STATE');
  assert.equal(state.get(key), confirmed);
  assert.equal(trace.filter(([action]) => action === 'putState').length, 3);
});

test('rejects identities with a missing, unknown, or mismatched certificate attribute on every transaction', async () => {
  const { contract, context, trace } = createFixture();
  for (const caller of [ ['Org1MSP', null], ['Org1MSP', 'unknown'], ['Org1MSP', 'toString'],
    ['Org2MSP', 'atlas-salma'], ['Org1MSP', 'jadida-hiba'], ['OtherMSP', 'atlas-amine'] ]) {
    await rejectsWith(contract.CreateLot(context(caller), JSON.stringify(INPUT)), 'FORBIDDEN');
    await rejectsWith(contract.ListLots(context(caller)), 'FORBIDDEN');
    for (const action of ['ReadLot', 'ReserveLot', 'ConfirmPickup', 'GetLotHistory']) {
      await rejectsWith(contract[action](context(caller), INPUT.id), 'FORBIDDEN');
    }
  }
  assert.deepEqual(trace, []);
});

test('rejects invalid CreateLot JSON, values and unexpected properties before accessing the ledger', async () => {
  const { contract, context, trace } = createFixture();
  const invalidFields = {
    id: [undefined, '', '_LOT', 'x y', 'x\n', 'x'.repeat(65), 1],
    title: [undefined, 1, '   ', 'x'.repeat(121)],
    description: [null, 1, 'x'.repeat(1001)],
    category: [undefined, 'Tiles', 'plastic'],
    quantity: [undefined, null, '20', 0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1],
    unit: [undefined, 'm²', 'boxes'],
    location: [undefined, false, '\t', 'x'.repeat(121)],
  };
  for (const [field, values] of Object.entries(invalidFields)) {
    for (const value of values) {
      await rejectsWith(contract.CreateLot(context(AMINE), JSON.stringify({ ...INPUT, [field]: value })), 'VALIDATION_ERROR');
    }
  }
  for (const field of ['ownerOrg', 'createdBy', 'updatedAt', 'unexpected', '__proto__']) {
    await rejectsWith(contract.CreateLot(context(AMINE), JSON.stringify({ ...INPUT, [field]: 'spoof' })), 'VALIDATION_ERROR');
  }
  for (const payload of [undefined, {}, '', '{', 'null', '[]', '"text"', '{"quantity":1e400}']) {
    await rejectsWith(contract.CreateLot(context(AMINE), payload), 'VALIDATION_ERROR');
  }
  assert.deepEqual(trace, []);
});

test('accepts the exact ID, title, description and location size boundaries', async () => {
  const { create } = createFixture();
  const input = {
    ...INPUT, id: '0-_'.repeat(21) + 'a', title: ' ' + 't'.repeat(120) + ' ',
    description: 'd'.repeat(1000), location: 'l'.repeat(120),
  };
  const lot = await create(AMINE, input);
  assert.equal(lot.id.length, 64);
  assert.equal(lot.title.length, 120);
  assert.equal(lot.description.length, 1000);
  assert.equal(lot.location.length, 120);
});

test('rejects missing and extra transaction arguments as business validation errors', async () => {
  const { contract, context, trace } = createFixture();
  await rejectsWith(contract.ListLots(context(AMINE), 'extra'), 'VALIDATION_ERROR');
  for (const action of ['CreateLot', 'ReadLot', 'ReserveLot', 'ConfirmPickup', 'GetLotHistory']) {
    await rejectsWith(contract[action](context(AMINE)), 'VALIDATION_ERROR');
    await rejectsWith(contract[action](context(AMINE), INPUT.id, 'extra'), 'VALIDATION_ERROR');
  }
  assert.deepEqual(trace, []);
});

test('validates each ID and reports missing lots for reads, writes and history', async () => {
  const { contract, context, trace } = createFixture();
  for (const action of ['ReadLot', 'ReserveLot', 'ConfirmPickup', 'GetLotHistory']) {
    await rejectsWith(contract[action](context(AMINE), 'lot:bad'), 'VALIDATION_ERROR');
  }
  assert.deepEqual(trace, []);
  for (const action of ['ReadLot', 'ReserveLot', 'ConfirmPickup', 'GetLotHistory']) {
    await rejectsWith(contract[action](context(AMINE), INPUT.id), 'NOT_FOUND');
  }
  assert.deepEqual(trace.at(-1), ['closeHistory']);
});

test('lists only lot keys in lexical ID order and closes empty and populated iterators', async () => {
  const { contract, context, create, state, trace } = createFixture();
  assert.equal(await contract.ListLots(context(AMINE)), '[]');
  for (const id of ['z', 'L_a', 'L-a', 'L', 'A']) await create(AMINE, { ...INPUT, id });
  state.set('settings:network', Buffer.from('unrelated'));
  state.set('lot;other', Buffer.from('unrelated'));
  const lots = JSON.parse(await contract.ListLots(context(HIBA)));
  assert.deepEqual(lots.map(lot => lot.id), ['A', 'L', 'L-a', 'L_a', 'z']);
  assert.deepEqual(trace.filter(([action]) => action === 'range'), [['range', 'lot:', 'lot;'], ['range', 'lot:', 'lot;']]);
  assert.equal(trace.filter(([action]) => action === 'closeRange').length, 2);
});

test('serializes equal lot content identically even when input fields have different orders', async () => {
  const first = createFixture();
  const second = createFixture();
  const reordered = Object.fromEntries(Object.entries(INPUT).reverse());
  const canonicalJson = await first.contract.CreateLot(first.context(AMINE), JSON.stringify(INPUT));
  assert.equal(await second.contract.CreateLot(second.context(AMINE), JSON.stringify(reordered)), canonicalJson);
  assert.equal(first.state.get(`lot:${INPUT.id}`).toString(), canonicalJson);
  assert.equal(await first.contract.ReadLot(first.context(YOUSSEF), INPUT.id), canonicalJson);
});

test('returns full snapshots in commit order despite out-of-order proposal timestamps', async () => {
  const { contract, context, create, trace } = createFixture();
  const created = await create(AMINE, INPUT, { seconds: DEFAULT_SECONDS + 1 });
  const reserved = JSON.parse(await contract.ReserveLot(context(YOUSSEF), INPUT.id));
  const handedOver = JSON.parse(await contract.ConfirmPickup(context(HIBA, { nanos: 1 }), INPUT.id));
  const expected = [created, reserved, handedOver].map(value => ({
    txId: value.lastTxId, timestamp: value.updatedAt, isDelete: false, value,
  }));
  for (const caller of [AMINE, YOUSSEF]) {
    assert.deepEqual(JSON.parse(await contract.GetLotHistory(context(caller), INPUT.id)), expected);
  }
  assert.equal(trace.filter(([action]) => action === 'closeHistory').length, 2);
});

test('closes both ledger iterators when decoding fails', async () => {
  const { contract, context, state, history, trace } = createFixture();
  const key = `lot:${INPUT.id}`;
  const value = Buffer.from('not JSON');
  state.set(key, value);
  history.set(key, [{ value, txId: 'corrupt', timestamp: { seconds: DEFAULT_SECONDS, nanos: 0 }, isDelete: false }]);
  await assert.rejects(contract.ListLots(context(AMINE)), SyntaxError);
  await assert.rejects(contract.GetLotHistory(context(AMINE), INPUT.id), SyntaxError);
  assert.deepEqual(trace, [['range', 'lot:', 'lot;'], ['closeRange'], ['history', key], ['closeHistory']]);
});
