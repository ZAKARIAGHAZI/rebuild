import test from 'node:test';
import assert from 'node:assert/strict';
import { GatewayLedger } from '../dist/gateway.js';
import { translateFabric } from '../dist/errors.js';

const bytes = value => Buffer.from(JSON.stringify(value));
function fixture(options = {}) {
  const calls = [];
  const contract = {
    async evaluateTransaction(...args) { calls.push(['evaluate', ...args]); return bytes([{ id: 'LOT' }]); },
    newProposal(...args) {
      calls.push(['proposal', ...args]);
      return { getTransactionId: () => 'tx-real', async endorse() {
        calls.push(['endorse']); if (options.endorseError) throw options.endorseError;
        return { getResult: () => { calls.push(['result']); return options.result ?? bytes({ id: 'LOT', lastTxId: 'tx-real', quantity: 20, reservedByOrg: null }); },
          async submit() {
            calls.push(['submit']); if (options.submitError) throw options.submitError;
            return { async getStatus() {
              calls.push(['status']); if (options.commitError) throw options.commitError;
              if (options.status) return options.status();
              return { successful: true, transactionId: 'tx-real', code: 0 };
            } };
          } };
      } };
    },
  };
  return { calls, ledger: new GatewayLedger(user => { calls.push(['user', user]); return contract; }) };
}
test('reads evaluate without submitting', async () => {
  const f = fixture();
  assert.deepEqual(await f.ledger.evaluate('atlas-amine', 'ListLots', []), [{ id: 'LOT' }]);
  assert.deepEqual(f.calls, [['user', 'atlas-amine'], ['evaluate', 'ListLots']]);
});
test('returns endorsed snapshot and actual transaction ID after successful commit', async () => {
  const f = fixture();
  const r = await f.ledger.submit('jadida-hiba', 'ConfirmPickup', ['LOT']);
  assert.equal(r.transactionId, 'tx-real'); assert.equal(r.data.lastTxId, r.transactionId);
  assert.deepEqual(f.calls, [['user', 'jadida-hiba'], ['proposal', 'ConfirmPickup', { arguments: ['LOT'] }], ['endorse'], ['submit'], ['status'], ['result']]);
});
test('success stays pending until commit validation completes', async () => {
  let resolveStatus, settled = false;
  const status = new Promise(resolve => { resolveStatus = resolve; });
  const f = fixture({ status: () => status });
  const pending = f.ledger.submit('atlas-amine', 'CreateLot', ['{}']).then(r => { settled = true; return r; });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(settled, false); assert.ok(!f.calls.some(c => c[0] === 'result'));
  resolveStatus({ successful: true, transactionId: 'tx-real', code: 0 });
  await pending; assert.equal(settled, true);
});
test('invalid commit including MVCC returns conflict, never snapshot success', async () => {
  for (const code of [11, 12, 10]) {
    const f = fixture({ status: async () => ({ successful: false, transactionId: 'tx-real', code }) });
    await assert.rejects(f.ledger.submit('jadida-hiba', 'ReserveLot', ['LOT']), { code: 'TRANSACTION_CONFLICT', transactionId: 'tx-real' });
    assert.ok(!f.calls.some(c => c[0] === 'result'));
  }
});
test('submission or commit transport failures are uncertain and never retried', async () => {
  for (const phase of ['submitError', 'commitError']) {
    for (const code of [4, 14, 1]) {
      const f = fixture({ [phase]: Object.assign(new Error('timeout'), { code }) });
      await assert.rejects(f.ledger.submit('atlas-amine', 'CreateLot', ['{}']), { code: 'TRANSACTION_OUTCOME_UNKNOWN', transactionId: 'tx-real' });
      assert.equal(f.calls.filter(c => c[0] === 'submit').length, 1);
    }
  }
});
test('wrapped endorsement business errors map every agreed prefix', async () => {
  for (const code of ['VALIDATION_ERROR', 'FORBIDDEN', 'NOT_FOUND', 'ALREADY_EXISTS', 'INVALID_STATE']) {
    const f = fixture({ endorseError: { code: 10, message: 'endorsement failed', details: [{ message: `chaincode response 500: ${code}: secret-path` }] } });
    await assert.rejects(f.ledger.submit('atlas-amine', 'CreateLot', ['{}']), error => {
      assert.equal(error.code, code); assert.ok(!error.message.includes('secret-path')); return true;
    });
    assert.ok(!f.calls.some(c => c[0] === 'submit'));
  }
});
test('pre-submission unavailable and deadline failures are not uncertain writes', async () => {
  const f = fixture({ endorseError: { code: 4 } });
  await assert.rejects(f.ledger.submit('atlas-amine', 'CreateLot', ['{}']), { code: 'FABRIC_UNAVAILABLE' });
  assert.equal(translateFabric({ code: 14 }, 'evaluate').code, 'FABRIC_UNAVAILABLE');
  assert.equal(translateFabric(new Error('unexpected'), 'evaluate').code, 'INTERNAL_ERROR');
});
test('inconsistent committed result never reports success', async () => {
  for (const result of [bytes({ lastTxId: 'wrong' }), Buffer.from('not json')]) {
    const f = fixture({ result });
    await assert.rejects(f.ledger.submit('atlas-amine', 'CreateLot', ['{}']), { code: 'INTERNAL_ERROR' });
  }
});
