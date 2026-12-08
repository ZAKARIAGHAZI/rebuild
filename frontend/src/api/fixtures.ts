// DEVELOPMENT FIXTURES ONLY — enabled by VITE_USE_FIXTURES=true and labelled in the UI.
// Mimics the chaincode rules in memory so the interface can be built without Fabric.
// Transaction IDs here are random and are NOT ledger evidence.
import { ApiError } from './errors'
import type { Api, CreateLotInput, LotHistoryEntry, MaterialLot, Me, OrgId, UserId } from './types'
import { USERS } from '../lib/labels'

const store = new Map<string, LotHistoryEntry[]>()
let seeded = false

function fakeTxId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}
const wait = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms)
    signal?.addEventListener('abort', () => { clearTimeout(t); reject(new DOMException('Aborted', 'AbortError')) }, { once: true })
  })
const clone = <T,>(v: T): T => structuredClone(v)

function write(lot: MaterialLot) {
  const txId = fakeTxId()
  const now = new Date().toISOString()
  const value: MaterialLot = { ...lot, updatedAt: now, lastTxId: txId }
  if (!store.has(lot.id)) value.createdAt = now
  store.set(lot.id, [...(store.get(lot.id) ?? []), { txId, timestamp: now, isDelete: false, value }])
  return { data: clone(value), transactionId: txId }
}
const current = (id: string) => {
  const h = store.get(id)
  if (!h) throw new ApiError('NOT_FOUND', `Lot ${id} was not found.`, 404)
  return clone(h[h.length - 1].value!)
}

function seed() {
  if (seeded) return
  seeded = true
  const base = { docType: 'materialLot' as const, description: '', reservedByOrg: null, reservedByUser: null, confirmedBy: null, createdAt: '', updatedAt: '', lastTxId: '' }
  write({ ...base, id: 'LOT-FIX-001', title: '20 boîtes de carrelage blanc', description: 'Carreaux 30×30, boîtes non ouvertes', category: 'tiles', quantity: 20, unit: 'box', location: 'El Jadida', ownerOrg: 'Org1MSP', createdBy: 'atlas-amine', status: 'AVAILABLE' })
  write({ ...base, id: 'LOT-FIX-002', title: 'Chutes de bois de coffrage', category: 'wood', quantity: 35, unit: 'piece', location: 'Azemmour', ownerOrg: 'Org2MSP', createdBy: 'jadida-youssef', status: 'AVAILABLE' })
  const r = write({ ...base, id: 'LOT-FIX-003', title: 'Fers à béton HA12', description: 'Barres de 6 m', category: 'metal', quantity: 400, unit: 'kg', location: 'Casablanca', ownerOrg: 'Org1MSP', createdBy: 'atlas-salma', status: 'AVAILABLE' })
  write({ ...r.data, status: 'RESERVED', reservedByOrg: 'Org2MSP', reservedByUser: 'jadida-hiba' })
}

export function createFixtureApi(userId: UserId): Api {
  seed()
  const me: Me = { userId, orgId: USERS[userId].orgId, organizationName: USERS[userId].company }
  const org: OrgId = me.orgId
  return {
    async me(signal) { await wait(120, signal); return me },
    async listLots(signal) {
      await wait(350, signal)
      return [...store.keys()].sort().map(current)
    },
    async readLot(id, signal) { await wait(200, signal); return current(id) },
    async lotHistory(id, signal) {
      await wait(250, signal)
      if (!store.has(id)) throw new ApiError('NOT_FOUND', `Lot ${id} was not found.`, 404)
      return clone(store.get(id)!)
    },
    async createLot(input: CreateLotInput) {
      await wait(900)
      if (store.has(input.id)) throw new ApiError('ALREADY_EXISTS', `Lot ${input.id} already exists.`, 409)
      return write({ docType: 'materialLot', ...input, description: input.description ?? '', ownerOrg: org, createdBy: userId,
        reservedByOrg: null, reservedByUser: null, confirmedBy: null, status: 'AVAILABLE', createdAt: '', updatedAt: '', lastTxId: '' })
    },
    async reserveLot(id) {
      await wait(1100)
      const lot = current(id)
      if (lot.ownerOrg === org) throw new ApiError('FORBIDDEN', 'Your company cannot perform this action.', 403)
      if (lot.status !== 'AVAILABLE') throw new ApiError('INVALID_STATE', 'Only an AVAILABLE lot can be reserved.', 409)
      return write({ ...lot, status: 'RESERVED', reservedByOrg: org, reservedByUser: userId })
    },
    async confirmPickup(id) {
      await wait(1100)
      const lot = current(id)
      if (lot.reservedByOrg !== org) throw new ApiError('FORBIDDEN', 'Your company cannot perform this action.', 403)
      if (lot.status !== 'RESERVED') throw new ApiError('INVALID_STATE', 'Only a RESERVED lot can be handed over.', 409)
      return write({ ...lot, status: 'HANDED_OVER', confirmedBy: userId })
    },
  }
}
