import { Context, Contract } from 'fabric-contract-api';
import type { Timestamp } from 'fabric-shim';
import {
  type LotHistoryEntry,
  type MaterialLot,
  type OrgId,
  parseCreateLot,
  requireArgumentCount,
  validateId,
} from './material-lot';

const LOT_PREFIX = 'lot:';
const LOT_RANGE_END = 'lot;';
const DEMO_USERS = new Map<string, OrgId>([
  ['atlas-amine', 'Org1MSP'],
  ['atlas-salma', 'Org1MSP'],
  ['jadida-youssef', 'Org2MSP'],
  ['jadida-hiba', 'Org2MSP'],
]);

function demoIdentity(ctx: Context): { org: OrgId; userId: string } {
  const mspId = ctx.clientIdentity.getMSPID();
  const userId = ctx.clientIdentity.getAttributeValue('appUserId');
  const org = userId === null ? undefined : DEMO_USERS.get(userId);
  if (userId === null || !org || mspId !== org) {
    throw new Error('FORBIDDEN: An enrolled ReBuild demo identity is required.');
  }
  return { org, userId };
}

// Fabric returns Long seconds for proposals and numeric seconds for history records.
function toIsoTimestamp({ seconds, nanos }: Timestamp | { seconds: number; nanos: number }): string {
  return new Date(Number(seconds) * 1000 + Math.floor(nanos / 1_000_000)).toISOString();
}

function readLotValue(value: Uint8Array): MaterialLot {
  return JSON.parse(Buffer.from(value).toString('utf8')) as MaterialLot;
}

// Lots contain only scalar values. The explicit order makes their bytes stable across peers.
function serializeLot(lot: MaterialLot): string {
  return JSON.stringify(lot, Object.keys(lot).sort());
}

function missingLot(id: string): never {
  throw new Error(`NOT_FOUND: Lot ${id} does not exist.`);
}

async function loadLot(ctx: Context, id: string): Promise<MaterialLot> {
  const value = await ctx.stub.getState(LOT_PREFIX + id);
  if (value.length === 0) missingLot(id);
  return readLotValue(value);
}

async function storeLot(ctx: Context, lot: MaterialLot): Promise<string> {
  const json = serializeLot(lot);
  await ctx.stub.putState(LOT_PREFIX + lot.id, Buffer.from(json, 'utf8'));
  return json;
}

export class MaterialMarketContract extends Contract {
  constructor() {
    super('MaterialMarketContract');
  }

  // Rest tuples let the transactions validate argument counts with business error codes
  // instead of having Fabric infer and reject argument counts before calling them.
  async CreateLot(ctx: Context, ...args: [inputJson: string]): Promise<string> {
    const { org, userId } = demoIdentity(ctx);
    requireArgumentCount(args, 1);
    const input = parseCreateLot(args[0]);
    const existing = await ctx.stub.getState(LOT_PREFIX + input.id);
    if (existing.length > 0) throw new Error(`ALREADY_EXISTS: Lot ${input.id} already exists.`);

    const timestamp = toIsoTimestamp(ctx.stub.getTxTimestamp());
    return storeLot(ctx, {
      ...input,
      docType: 'materialLot',
      ownerOrg: org,
      createdBy: userId,
      reservedByOrg: null,
      reservedByUser: null,
      confirmedBy: null,
      status: 'AVAILABLE',
      createdAt: timestamp,
      updatedAt: timestamp,
      lastTxId: ctx.stub.getTxID(),
    });
  }

  async ListLots(ctx: Context, ...args: []): Promise<string> {
    demoIdentity(ctx);
    requireArgumentCount(args, 0);
    const iterator = await ctx.stub.getStateByRange(LOT_PREFIX, LOT_RANGE_END);
    const lots: MaterialLot[] = [];
    try {
      // Fabric range queries return lexical key order, which is also ID order here.
      for (let result = await iterator.next(); !result.done; result = await iterator.next()) {
        lots.push(readLotValue(result.value.value));
      }
    } finally {
      await iterator.close();
    }
    return JSON.stringify(lots);
  }

  async ReadLot(ctx: Context, ...args: [id: string]): Promise<string> {
    demoIdentity(ctx);
    requireArgumentCount(args, 1);
    return serializeLot(await loadLot(ctx, validateId(args[0])));
  }

  async ReserveLot(ctx: Context, ...args: [id: string]): Promise<string> {
    const { org, userId } = demoIdentity(ctx);
    requireArgumentCount(args, 1);
    const lot = await loadLot(ctx, validateId(args[0]));
    if (lot.status !== 'AVAILABLE') throw new Error('INVALID_STATE: Only available lots can be reserved.');
    if (lot.ownerOrg === org) throw new Error('FORBIDDEN: A company cannot reserve its own lot.');

    // Reading and writing the same key adds its version to Fabric's MVCC validation.
    return storeLot(ctx, {
      ...lot,
      reservedByOrg: org,
      reservedByUser: userId,
      status: 'RESERVED',
      updatedAt: toIsoTimestamp(ctx.stub.getTxTimestamp()),
      lastTxId: ctx.stub.getTxID(),
    });
  }

  async ConfirmPickup(ctx: Context, ...args: [id: string]): Promise<string> {
    const { org, userId } = demoIdentity(ctx);
    requireArgumentCount(args, 1);
    const lot = await loadLot(ctx, validateId(args[0]));
    if (lot.status !== 'RESERVED') throw new Error('INVALID_STATE: Only reserved lots can be collected.');
    if (lot.reservedByOrg !== org) throw new Error('FORBIDDEN: Only the reserving company can confirm pickup.');

    return storeLot(ctx, {
      ...lot,
      confirmedBy: userId,
      status: 'HANDED_OVER',
      updatedAt: toIsoTimestamp(ctx.stub.getTxTimestamp()),
      lastTxId: ctx.stub.getTxID(),
    });
  }

  async GetLotHistory(ctx: Context, ...args: [id: string]): Promise<string> {
    demoIdentity(ctx);
    requireArgumentCount(args, 1);
    const id = validateId(args[0]);
    const iterator = await ctx.stub.getHistoryForKey(LOT_PREFIX + id);
    const history: LotHistoryEntry[] = [];
    try {
      for (let result = await iterator.next(); !result.done; result = await iterator.next()) {
        const { txId, timestamp, isDelete, value } = result.value;
        if (isDelete) throw new Error(`Unexpected deletion in the history for lot ${id}.`);
        history.push({ txId, timestamp: toIsoTimestamp(timestamp), isDelete, value: readLotValue(value) });
      }
    } finally {
      await iterator.close();
    }

    if (history.length === 0) missingLot(id);
    // Fabric 2.5 returns newest first. Reverse by commit order, even for out-of-order timestamps.
    return JSON.stringify(history.reverse());
  }
}
