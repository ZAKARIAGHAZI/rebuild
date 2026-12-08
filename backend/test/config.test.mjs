import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { rootCertificates } from 'node:tls';
import { execFileSync } from 'node:child_process';
import { loadConfig, settings } from '../dist/config.js';
import { createLedger } from '../dist/gateway.js';

test('startup environment requires config and validates numeric settings', () => {
  assert.throws(() => settings({}));
  const env = { FABRIC_CONNECTION_CONFIG: '../.local/fabric-connection.json' };
  assert.deepEqual(settings(env), { configPath: env.FABRIC_CONNECTION_CONFIG, host: '127.0.0.1', port: 3001, timeoutMs: 15000 });
  for (const [key, values] of [['PORT', ['0', '65536', '3.5', '', 'NaN']], ['FABRIC_TIMEOUT_MS', ['-1', '120001', '']]]) {
    for (const value of values) assert.throws(() => settings({ ...env, [key]: value }));
  }
});
test('startup rejects wrong contract, users, organizations, paths, certificates and keys', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'rebuild-config-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const template = JSON.parse(await readFile(new URL('../../network/connection.example.json', import.meta.url), 'utf8'));
  const file = join(dir, 'connection.json'), ca = join(dir, 'ca.txt');
  // A public root certificate is sufficient to test config validation; no keys
  // or enrolled identities are committed as test fixtures.
  await writeFile(ca, rootCertificates[0]);
  const base = structuredClone(template);
  for (const org of Object.values(base.organizations)) org.tlsCaCertPath = ca;
  for (const user of Object.values(base.users)) { user.certificatePath = ca; user.privateKeyPath = ca; }
  for (const mutate of [
    c => { c.channelName = 'wrong'; }, c => { c.users.extra = c.users['atlas-amine']; },
    c => { c.users['atlas-amine'].mspId = 'Org2MSP'; }, c => { delete c.users['jadida-hiba']; },
    c => { c.organizations.Org3MSP = c.organizations.Org1MSP; },
    c => { c.organizations.Org1MSP.peerEndpoint = 'https://localhost:7051'; },
    c => { c.organizations.Org1MSP.peerEndpoint = 'localhost:70000'; },
    c => { c.organizations.Org1MSP.tlsCaCertPath = 'relative.pem'; },
    c => { c.organizations.Org1MSP.tlsCaCertPath = join(dir, 'missing'); },
    c => { c.users['atlas-amine'].privateKeyPath = ca; },
  ]) {
    const config = structuredClone(base); mutate(config);
    await writeFile(file, JSON.stringify(config));
    await assert.rejects(loadConfig(file));
  }
  await writeFile(ca, 'not a certificate');
  await writeFile(file, JSON.stringify(base));
  await assert.rejects(loadConfig(file));
});

test('valid temporary credentials load, create real Gateway resources, and reject a mismatched key', async t => {
  const openssl = process.platform === 'win32' ? join(process.env.ProgramFiles ?? 'C:\\Program Files', 'Git', 'usr', 'bin', 'openssl.exe') : 'openssl';
  try { execFileSync(openssl, ['version'], { stdio: 'ignore' }); }
  catch { t.skip('OpenSSL is required for temporary credential generation (a network setup prerequisite).'); return; }
  const dir = await mkdtemp(join(tmpdir(), 'rebuild-credentials-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const ca = join(dir, 'ca.pem'), cert = join(dir, 'client.pem'), key = join(dir, 'client.key'), wrongKey = join(dir, 'wrong.key');
  await writeFile(ca, rootCertificates[0]);
  execFileSync(openssl, ['req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:P-256', '-nodes',
    '-keyout', key, '-out', cert, '-days', '1', '-subj', '/CN=temporary-test-only', '-addext', 'basicConstraints=critical,CA:FALSE'], { stdio: 'ignore' });
  execFileSync(openssl, ['genpkey', '-algorithm', 'EC', '-pkeyopt', 'ec_paramgen_curve:P-256', '-out', wrongKey], { stdio: 'ignore' });
  const config = JSON.parse(await readFile(new URL('../../network/connection.example.json', import.meta.url), 'utf8'));
  for (const org of Object.values(config.organizations)) org.tlsCaCertPath = ca;
  for (const user of Object.values(config.users)) { user.certificatePath = cert; user.privateKeyPath = key; }
  const path = join(dir, 'connection.json');
  await writeFile(path, JSON.stringify(config));
  const loaded = await loadConfig(path);
  assert.equal(Object.keys(loaded.users).length, 4);
  assert.equal(loaded.users['jadida-hiba'].mspId, 'Org2MSP');
  const ledger = createLedger(loaded, 1000);
  ledger.close(); ledger.close(); // Idempotent cleanup, no ledger RPC performed.
  config.users['atlas-amine'].privateKeyPath = wrongKey;
  await writeFile(path, JSON.stringify(config));
  await assert.rejects(loadConfig(path), /do not match/);
});
