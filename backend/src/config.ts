import { readFile } from 'node:fs/promises';
import { isAbsolute } from 'node:path';
import { createPrivateKey, X509Certificate, type KeyObject } from 'node:crypto';
import { demoUsers, type MspId, type UserId } from './identity.js';

export interface LoadedConfig {
  channelName: string; chaincodeName: string; contractName: string;
  organizations: Record<MspId, { peerEndpoint: string; peerHostAlias: string; tlsCaCert: Buffer }>;
  users: Record<UserId, { mspId: MspId; certificate: Buffer; privateKey: KeyObject }>;
}
function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid connection configuration object.');
  return value as Record<string, unknown>;
}
function text(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) throw new Error('Missing connection configuration string.');
  return value;
}
function exactKeys(value: Record<string, unknown>, keys: string[]): void {
  if (Object.keys(value).length !== keys.length || keys.some(key => !Object.hasOwn(value, key))) {
    throw new Error('Connection configuration has missing or unexpected keys.');
  }
}
async function credential(path: unknown): Promise<Buffer> {
  const name = text(path);
  if (!isAbsolute(name)) throw new Error('Credential paths must be absolute; generate configuration on this machine.');
  try { return await readFile(name); }
  catch { throw new Error('A configured credential file is unreadable. Run network-enroll.sh.'); }
}
function certificate(bytes: Buffer): X509Certificate {
  const cert = new X509Certificate(bytes);
  if (Date.now() < Date.parse(cert.validFrom) || Date.now() >= Date.parse(cert.validTo)) {
    throw new Error('A configured certificate is outside its validity period.');
  }
  return cert;
}
export async function loadConfig(path: string): Promise<LoadedConfig> {
  const config = record(JSON.parse(await readFile(path, 'utf8')));
  exactKeys(config, ['channelName', 'chaincodeName', 'contractName', 'organizations', 'users']);
  if (config.channelName !== 'reuse-channel' || config.chaincodeName !== 'material-market' || config.contractName !== 'MaterialMarketContract') {
    throw new Error('Fabric channel, chaincode, or contract differs from docs/contracts.md.');
  }
  const organizations = record(config.organizations), users = record(config.users);
  exactKeys(organizations, ['Org1MSP', 'Org2MSP']);
  exactKeys(users, Object.keys(demoUsers));
  const result: LoadedConfig = { channelName: config.channelName, chaincodeName: config.chaincodeName,
    contractName: config.contractName, organizations: {} as LoadedConfig['organizations'], users: {} as LoadedConfig['users'] };
  for (const mspId of ['Org1MSP', 'Org2MSP'] as const) {
    const org = record(organizations[mspId]);
    exactKeys(org, ['peerEndpoint', 'peerHostAlias', 'tlsCaCertPath']);
    const peerEndpoint = text(org.peerEndpoint), peerHostAlias = text(org.peerHostAlias);
    if (!/^(?:[a-zA-Z0-9.-]+|\[[a-fA-F0-9:]+\]):[0-9]+$/.test(peerEndpoint) ||
      Number(peerEndpoint.slice(peerEndpoint.lastIndexOf(':') + 1)) < 1 ||
      Number(peerEndpoint.slice(peerEndpoint.lastIndexOf(':') + 1)) > 65535 ||
      !/^[a-zA-Z0-9.-]+$/.test(peerHostAlias)) throw new Error('Invalid peer endpoint or TLS host alias.');
    const tlsCaCert = await credential(org.tlsCaCertPath);
    if (!certificate(tlsCaCert).ca) throw new Error('Peer TLS trust must be a CA certificate.');
    result.organizations[mspId] = { peerEndpoint, peerHostAlias, tlsCaCert };
  }
  for (const userId of Object.keys(demoUsers) as UserId[]) {
    const user = record(users[userId]);
    exactKeys(user, ['mspId', 'certificatePath', 'privateKeyPath']);
    if (user.mspId !== demoUsers[userId]) throw new Error('Demo user/MSP mapping differs from the fixed allowlist.');
    const certBytes = await credential(user.certificatePath), keyBytes = await credential(user.privateKeyPath);
    const cert = certificate(certBytes), privateKey = createPrivateKey(keyBytes);
    if (privateKey.asymmetricKeyType !== 'ec' || !cert.checkPrivateKey(privateKey)) throw new Error('Client certificate and EC signing key do not match.');
    result.users[userId] = { mspId: demoUsers[userId], certificate: certBytes, privateKey };
  }
  return result;
}
export function settings(env: NodeJS.ProcessEnv = process.env) {
  if (!env.FABRIC_CONNECTION_CONFIG) throw new Error('FABRIC_CONNECTION_CONFIG is required.');
  const number = (value: string | undefined, fallback: number, max: number) => {
    if (value !== undefined && !/^\d+$/.test(value)) throw new Error('Invalid numeric startup setting.');
    const parsed = value === undefined ? fallback : Number(value);
    if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > max) throw new Error('Startup setting is out of range.');
    return parsed;
  };
  const host = env.HOST ?? '127.0.0.1';
  if (!host.trim()) throw new Error('HOST must not be empty.');
  return { configPath: env.FABRIC_CONNECTION_CONFIG, host, port: number(env.PORT, 3001, 65535),
    timeoutMs: number(env.FABRIC_TIMEOUT_MS, 15000, 120000) };
}
