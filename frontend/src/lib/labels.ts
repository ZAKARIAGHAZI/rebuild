import type { Category, LotHistoryEntry, LotStatus, OrgId, Unit, UserId } from '../api/types'

export const ORGS: Record<OrgId, { company: string; short: string }> = {
  Org1MSP: { company: 'Atlas Construction', short: 'Atlas' },
  Org2MSP: { company: 'Jadida Bâtiment', short: 'Jadida' },
}

export const USERS: Record<UserId, { name: string; orgId: OrgId; company: string }> = {
  'atlas-amine': { name: 'Amine', orgId: 'Org1MSP', company: ORGS.Org1MSP.company },
  'atlas-salma': { name: 'Salma', orgId: 'Org1MSP', company: ORGS.Org1MSP.company },
  'jadida-youssef': { name: 'Youssef', orgId: 'Org2MSP', company: ORGS.Org2MSP.company },
  'jadida-hiba': { name: 'Hiba', orgId: 'Org2MSP', company: ORGS.Org2MSP.company },
}

export const STATUS_LABEL: Record<LotStatus, string> = {
  AVAILABLE: 'Disponible',
  RESERVED: 'Réservé',
  HANDED_OVER: 'Retiré',
}

export const CATEGORY_LABEL: Record<Category, string> = {
  tiles: 'Carrelage',
  wood: 'Bois',
  metal: 'Métal',
  other: 'Autre',
}

const UNIT_LABEL: Record<Unit, [string, string]> = {
  box: ['boîte', 'boîtes'],
  piece: ['pièce', 'pièces'],
  kg: ['kg', 'kg'],
  m2: ['m²', 'm²'],
}
export const UNIT_OPTION: Record<Unit, string> = { box: 'Boîtes', piece: 'Pièces', kg: 'Kilogrammes (kg)', m2: 'Mètres carrés (m²)' }

const numberFormat = new Intl.NumberFormat('fr-FR')
export function formatQuantity(quantity: number, unit: Unit): string {
  return `${numberFormat.format(quantity)} ${UNIT_LABEL[unit][quantity > 1 ? 1 : 0]}`
}

const dateFormat = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'medium' })
export function formatDate(iso: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? iso : dateFormat.format(d)
}

export function userLabel(userId: string | null): string {
  if (!userId) return '—'
  const u = USERS[userId as UserId]
  return u ? `${u.name} (${u.company})` : userId
}

export function orgLabel(org: string | null): string {
  if (!org) return '—'
  return ORGS[org as OrgId]?.company ?? org
}

/** Who performed the recorded transaction, as far as the snapshot tells. */
export function historyActor(entry: LotHistoryEntry): string | null {
  const v = entry.value
  if (!v) return null
  if (v.status === 'HANDED_OVER') return v.confirmedBy
  if (v.status === 'RESERVED') return v.reservedByUser
  return v.createdBy
}

export const HISTORY_ACTION: Record<LotStatus, string> = {
  AVAILABLE: 'Lot publié',
  RESERVED: 'Lot réservé',
  HANDED_OVER: 'Retrait confirmé',
}
