import { ApiError } from './errors'
import type { Api, CreateLotInput, ErrorCode, LotHistoryEntry, MaterialLot, Me, Mutation, UserId } from './types'

const KNOWN_CODES = new Set<ErrorCode>([
  'VALIDATION_ERROR', 'INVALID_DEMO_USER', 'FORBIDDEN', 'NOT_FOUND', 'ALREADY_EXISTS', 'INVALID_STATE',
  'TRANSACTION_CONFLICT', 'FABRIC_UNAVAILABLE', 'TRANSACTION_OUTCOME_UNKNOWN', 'INTERNAL_ERROR',
])

type Fetch = typeof fetch

/** Real backend client. Every request carries X-Demo-User for the given identity. */
export function createHttpApi(baseUrl: string, userId: UserId, fetchImpl: Fetch = fetch): Api {
  const base = baseUrl.replace(/\/+$/, '')

  async function request<T>(method: 'GET' | 'POST', path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
    const write = method === 'POST'
    let response: Response
    try {
      response = await fetchImpl(base + path, {
        method,
        signal,
        headers: write
          ? { 'X-Demo-User': userId, 'Content-Type': 'application/json', Accept: 'application/json' }
          : { 'X-Demo-User': userId, Accept: 'application/json' },
        body: write ? JSON.stringify(body ?? {}) : undefined,
      })
    } catch (error) {
      if (signal?.aborted) throw error
      // A write that never received a response may still have reached the peers.
      throw new ApiError('NETWORK_ERROR', 'Aucune réponse du backend.', null, write)
    }

    let payload: unknown = null
    try {
      payload = await response.json()
    } catch {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
    }

    if (!response.ok) {
      const err = (payload as { error?: { code?: string; message?: string } } | null)?.error
      const code = err?.code && KNOWN_CODES.has(err.code as ErrorCode) ? (err.code as ErrorCode) : response.status >= 500 ? 'INTERNAL_ERROR' : 'UNEXPECTED_RESPONSE'
      const uncertain = write && (code === 'TRANSACTION_OUTCOME_UNKNOWN' || code === 'INTERNAL_ERROR')
      throw new ApiError(code, err?.message ?? `HTTP ${response.status}`, response.status, uncertain)
    }
    if (payload === null || typeof payload !== 'object' || !('data' in payload)) {
      throw new ApiError('UNEXPECTED_RESPONSE', 'Réponse sans champ data.', response.status, write)
    }
    return payload as T
  }

  const id = (value: string) => encodeURIComponent(value)
  const mutation = async (path: string, body: unknown): Promise<Mutation> => {
    const result = await request<Mutation>('POST', path, body)
    if (typeof result.transactionId !== 'string' || !result.transactionId) {
      throw new ApiError('UNEXPECTED_RESPONSE', 'Réponse sans identifiant de transaction.', 200, true)
    }
    return { data: result.data, transactionId: result.transactionId }
  }

  return {
    me: async (signal) => (await request<{ data: Me }>('GET', '/me', undefined, signal)).data,
    listLots: async (signal) => (await request<{ data: MaterialLot[] }>('GET', '/lots', undefined, signal)).data,
    readLot: async (lotId, signal) => (await request<{ data: MaterialLot }>('GET', `/lots/${id(lotId)}`, undefined, signal)).data,
    lotHistory: async (lotId, signal) =>
      (await request<{ data: LotHistoryEntry[] }>('GET', `/lots/${id(lotId)}/history`, undefined, signal)).data,
    createLot: (input: CreateLotInput) => mutation('/lots', input),
    reserveLot: (lotId) => mutation(`/lots/${id(lotId)}/reserve`, {}),
    confirmPickup: (lotId) => mutation(`/lots/${id(lotId)}/confirm-pickup`, {}),
  }
}
