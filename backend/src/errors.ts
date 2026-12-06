export const statusCodes = {
  VALIDATION_ERROR: 400, INVALID_DEMO_USER: 401, FORBIDDEN: 403, NOT_FOUND: 404,
  ALREADY_EXISTS: 409, INVALID_STATE: 409, TRANSACTION_CONFLICT: 409,
  FABRIC_UNAVAILABLE: 503, TRANSACTION_OUTCOME_UNKNOWN: 504, INTERNAL_ERROR: 500,
} as const;
export type ErrorCode = keyof typeof statusCodes;
export class ApiError extends Error {
  constructor(public readonly code: ErrorCode, message: string, public readonly transactionId?: string) {
    super(message);
  }
}
export type Phase = 'evaluate' | 'endorse' | 'submit' | 'commit';

// Read structured peer details as well as the outer Gateway error. Never echo
// arbitrary peer messages: they can contain certificate paths or request data.
function messages(error: unknown, seen = new Set<object>()): string[] {
  if (!error || typeof error !== 'object' || seen.has(error)) return [];
  seen.add(error);
  const e = error as Record<string, unknown>;
  return [typeof e.message === 'string' ? e.message : '',
    ...(Array.isArray(e.details) ? e.details.flatMap(d => messages(d, seen)) : []),
    ...messages(e.cause, seen)];
}
const businessMessages = {
  VALIDATION_ERROR: 'The lot input is invalid.', FORBIDDEN: 'Your company cannot perform this action.',
  NOT_FOUND: 'The lot does not exist.', ALREADY_EXISTS: 'A lot with this ID already exists.',
  INVALID_STATE: 'The lot is not in the required state for this action.',
} as const;
export function translateFabric(error: unknown, phase: Phase, transactionId?: string): ApiError {
  if (error instanceof ApiError) return error;
  // Submission errors may occur after the orderer accepted the transaction.
  // Once submitted, only a valid commit status can establish the outcome.
  if (phase === 'submit' || phase === 'commit') {
    return new ApiError('TRANSACTION_OUTCOME_UNKNOWN',
      'The transaction outcome is unknown. Read the lot and its history before retrying.', transactionId);
  }
  for (const message of messages(error)) {
    const match = /(?:^|[\s:"'])\b(VALIDATION_ERROR|FORBIDDEN|NOT_FOUND|ALREADY_EXISTS|INVALID_STATE)\b(?=[:\s]|$)/.exec(message);
    if (match) {
      const code = match[1] as keyof typeof businessMessages;
      return new ApiError(code, businessMessages[code], transactionId);
    }
  }
  const code = (error as { code?: unknown } | null)?.code;
  if ([4, 14, 1, 2, 13].includes(Number(code))) {
    return new ApiError('FABRIC_UNAVAILABLE', 'Fabric is unavailable. Try a ledger read again later.', transactionId);
  }
  return new ApiError('INTERNAL_ERROR', 'The Fabric request could not be completed.', transactionId);
}
