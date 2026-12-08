import { describe, expect, it, vi } from 'vitest'
import { ApiError } from './errors'
import { createHttpApi } from './http'

const lot = { docType: 'materialLot', id: 'LOT-1', status: 'AVAILABLE' }
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

describe('createHttpApi', () => {
  it('sends X-Demo-User on every request and JSON {} on actions', async () => {
    const fetchMock = vi.fn(async () => json(200, { data: lot, transactionId: 'tx1' }))
    const api = createHttpApi('http://localhost:3001/api/', 'jadida-hiba', fetchMock as unknown as typeof fetch)
    await api.reserveLot('LOT-1')
    await api.readLot('LOT/2')
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('http://localhost:3001/api/lots/LOT-1/reserve')
    expect(init.method).toBe('POST')
    expect(init.body).toBe('{}')
    expect((init.headers as Record<string, string>)['X-Demo-User']).toBe('jadida-hiba')
    expect((init.headers as Record<string, string>)['Content-Type']).toBe('application/json')
    const [readUrl, readInit] = fetchMock.mock.calls[1] as unknown as [string, RequestInit]
    expect(readUrl).toBe('http://localhost:3001/api/lots/LOT%2F2')
    expect((readInit.headers as Record<string, string>)['X-Demo-User']).toBe('jadida-hiba')
  })

  it('maps the contract error envelope', async () => {
    const api = createHttpApi('/api', 'atlas-salma', (async () => json(403, { error: { code: 'FORBIDDEN', message: 'Your company cannot perform this action.' } })) as unknown as typeof fetch)
    const error = await api.reserveLot('LOT-1').catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ code: 'FORBIDDEN', status: 403, uncertain: false })
  })

  it('marks 504 TRANSACTION_OUTCOME_UNKNOWN writes as uncertain', async () => {
    const api = createHttpApi('/api', 'jadida-youssef', (async () => json(504, { error: { code: 'TRANSACTION_OUTCOME_UNKNOWN', message: 'unknown' } })) as unknown as typeof fetch)
    await expect(api.confirmPickup('LOT-1')).rejects.toMatchObject({ code: 'TRANSACTION_OUTCOME_UNKNOWN', uncertain: true })
  })

  it('treats a lost write response as uncertain but a lost read as a plain network error', async () => {
    const failing = (async () => { throw new TypeError('Failed to fetch') }) as unknown as typeof fetch
    const api = createHttpApi('/api', 'atlas-amine', failing)
    await expect(api.createLot({ id: 'X', title: 't', category: 'tiles', quantity: 1, unit: 'box', location: 'l' }))
      .rejects.toMatchObject({ code: 'NETWORK_ERROR', uncertain: true })
    await expect(api.listLots()).rejects.toMatchObject({ code: 'NETWORK_ERROR', uncertain: false })
  })

  it('rejects a mutation response without a transaction ID', async () => {
    const api = createHttpApi('/api', 'atlas-amine', (async () => json(201, { data: lot })) as unknown as typeof fetch)
    await expect(api.createLot({ id: 'X', title: 't', category: 'tiles', quantity: 1, unit: 'box', location: 'l' }))
      .rejects.toMatchObject({ code: 'UNEXPECTED_RESPONSE' })
  })

  it('maps 409 TRANSACTION_CONFLICT as a definite (not uncertain) failure', async () => {
    const api = createHttpApi('/api', 'jadida-hiba', (async () => json(409, { error: { code: 'TRANSACTION_CONFLICT', message: 'MVCC' } })) as unknown as typeof fetch)
    await expect(api.reserveLot('LOT-1')).rejects.toMatchObject({ code: 'TRANSACTION_CONFLICT', status: 409, uncertain: false })
  })
})
