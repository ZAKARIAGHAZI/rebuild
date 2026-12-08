import { Client, credentials } from '@grpc/grpc-js';
import { connect, signers, type Contract, type Gateway } from '@hyperledger/fabric-gateway';
import type { LoadedConfig } from './config.js';
import type { UserId } from './identity.js';
import { ApiError, translateFabric, type Phase } from './errors.js';

export interface Ledger {
  evaluate(user: UserId, method: string, args: string[]): Promise<unknown>;
  submit(user: UserId, method: string, args: string[]): Promise<{ data: unknown; transactionId: string }>;
  close(): void;
}
export type ContractProvider = (user: UserId) => Contract;
function decode(bytes: Uint8Array): unknown { return JSON.parse(Buffer.from(bytes).toString('utf8')); }

// The provider seam allows tests to exercise the actual commit-aware flow.
export class GatewayLedger implements Ledger {
  constructor(private readonly contract: ContractProvider, private readonly dispose: () => void = () => {}) {}
  async evaluate(user: UserId, method: string, args: string[]) {
    try { return decode(await this.contract(user).evaluateTransaction(method, ...args)); }
    catch (error) { throw translateFabric(error, 'evaluate'); }
  }
  async submit(user: UserId, method: string, args: string[]) {
    let phase: Phase = 'endorse', transactionId: string | undefined;
    try {
      const proposal = this.contract(user).newProposal(method, { arguments: args });
      transactionId = proposal.getTransactionId();
      const transaction = await proposal.endorse();
      phase = 'submit';
      const commit = await transaction.submit();
      phase = 'commit';
      const status = await commit.getStatus();
      if (!status.successful) {
        throw new ApiError('TRANSACTION_CONFLICT', 'The transaction failed ledger validation. Refresh the lot before retrying.', transactionId);
      }
      if (status.transactionId !== transactionId) throw new ApiError('INTERNAL_ERROR', 'Fabric returned an inconsistent transaction ID.', transactionId);
      // Return the endorsed snapshot only after validating its commit; never
      // re-read state here because another transaction could already modify it.
      let data: unknown;
      try { data = decode(transaction.getResult()); }
      catch { throw new ApiError('INTERNAL_ERROR', 'The transaction committed but its result is invalid. Read the lot and history before retrying.', transactionId); }
      if (!data || typeof data !== 'object' || (data as { lastTxId?: unknown }).lastTxId !== transactionId) {
        throw new ApiError('INTERNAL_ERROR', 'Fabric returned an inconsistent lot transaction ID.', transactionId);
      }
      return { data, transactionId };
    } catch (error) { throw translateFabric(error, phase, transactionId); }
  }
  close() { this.dispose(); }
}
export function createLedger(config: LoadedConfig, timeoutMs: number): Ledger {
  const clients: Client[] = [], gateways: Gateway[] = [];
  const contracts = new Map<UserId, Contract>();
  const close = () => { gateways.splice(0).forEach(g => g.close()); clients.splice(0).forEach(c => c.close()); };
  try {
    const peers = new Map<string, Client>();
    for (const [userId, user] of Object.entries(config.users)) {
      const org = config.organizations[user.mspId];
      let client = peers.get(user.mspId);
      if (!client) {
        client = new Client(org.peerEndpoint, credentials.createSsl(org.tlsCaCert), {
          'grpc.ssl_target_name_override': org.peerHostAlias,
          'grpc.default_authority': org.peerHostAlias,
        });
        clients.push(client); peers.set(user.mspId, client);
      }
      const options = () => ({ deadline: Date.now() + timeoutMs });
      const gateway = connect({ client, identity: { mspId: user.mspId, credentials: user.certificate },
        signer: signers.newPrivateKeySigner(user.privateKey), evaluateOptions: options,
        endorseOptions: options, submitOptions: options, commitStatusOptions: options });
      gateways.push(gateway);
      contracts.set(userId as UserId, gateway.getNetwork(config.channelName).getContract(config.chaincodeName, config.contractName));
    }
    return new GatewayLedger(user => {
      const contract = contracts.get(user);
      if (!contract) throw new ApiError('INVALID_DEMO_USER', 'Select a valid demo user.');
      return contract;
    }, close);
  } catch (error) { close(); throw error; }
}
