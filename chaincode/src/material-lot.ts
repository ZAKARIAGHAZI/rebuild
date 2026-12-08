const CATEGORIES = ['tiles', 'wood', 'metal', 'other'] as const;
const UNITS = ['box', 'piece', 'kg', 'm2'] as const;
const CREATE_FIELDS = new Set(['id', 'title', 'description', 'category', 'quantity', 'unit', 'location']);

export type OrgId = 'Org1MSP' | 'Org2MSP';

interface CreateLotInput {
  id: string;
  title: string;
  description: string;
  category: typeof CATEGORIES[number];
  quantity: number;
  unit: typeof UNITS[number];
  location: string;
}

export interface MaterialLot extends CreateLotInput {
  docType: 'materialLot';
  ownerOrg: OrgId;
  createdBy: string;
  reservedByOrg: OrgId | null;
  reservedByUser: string | null;
  confirmedBy: string | null;
  status: 'AVAILABLE' | 'RESERVED' | 'HANDED_OVER';
  createdAt: string;
  updatedAt: string;
  lastTxId: string;
}

export interface LotHistoryEntry {
  txId: string;
  timestamp: string;
  isDelete: false;
  value: MaterialLot;
}

function validationError(message: string): never {
  throw new Error(`VALIDATION_ERROR: ${message}`);
}

export function requireArgumentCount(args: readonly unknown[], count: number): void {
  if (args.length !== count) {
    validationError(`Expected ${count} transaction argument(s).`);
  }
}

export function validateId(value: unknown): string {
  if (typeof value !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(value)) {
    validationError('Invalid lot ID.');
  }
  return value;
}

function readTrimmed(value: unknown, name: string): string {
  if (typeof value !== 'string') validationError(`${name} must be a string.`);
  const trimmed = value.trim();
  if (trimmed.length < 1 || trimmed.length > 120) {
    validationError(`${name} must contain 1–120 characters.`);
  }
  return trimmed;
}

function readChoice<T extends string>(value: unknown, choices: readonly T[], name: string): T {
  const choice = choices.find(option => option === value);
  if (!choice) validationError(`Invalid ${name}.`);
  return choice;
}

export function parseCreateLot(inputJson: string): CreateLotInput {
  if (typeof inputJson !== 'string') validationError('Expected a JSON string.');

  let parsed: unknown;
  try {
    parsed = JSON.parse(inputJson);
  } catch {
    validationError('Invalid lot JSON.');
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    validationError('Expected a JSON object.');
  }

  const input = parsed as Record<string, unknown>;
  if (Object.keys(input).some(key => !CREATE_FIELDS.has(key))) {
    validationError('Unknown lot input property.');
  }
  const description = input.description === undefined ? '' : input.description;
  if (typeof description !== 'string' || description.length > 1000) {
    validationError('description must be a string of at most 1000 characters.');
  }
  const { quantity } = input;
  if (typeof quantity !== 'number' || !Number.isSafeInteger(quantity) || quantity <= 0) {
    validationError('quantity must be a positive safe integer.');
  }

  return {
    id: validateId(input.id),
    title: readTrimmed(input.title, 'title'),
    description,
    category: readChoice(input.category, CATEGORIES, 'category'),
    quantity,
    unit: readChoice(input.unit, UNITS, 'unit'),
    location: readTrimmed(input.location, 'location'),
  };
}
