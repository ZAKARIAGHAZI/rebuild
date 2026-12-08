// Shapes fixed by docs/contracts.md. Do not change without updating the contract.

export const USER_IDS = ['atlas-amine', 'atlas-salma', 'jadida-youssef', 'jadida-hiba'] as const
export type UserId = (typeof USER_IDS)[number]

export type OrgId = 'Org1MSP' | 'Org2MSP'
export const CATEGORIES = ['tiles', 'wood', 'metal', 'other'] as const
export type Category = (typeof CATEGORIES)[number]
export const UNITS = ['box', 'piece', 'kg', 'm2'] as const
export type Unit = (typeof UNITS)[number]
export type LotStatus = 'AVAILABLE' | 'RESERVED' | 'HANDED_OVER'

export interface MaterialLot {
  docType: 'materialLot'
  id: string
  title: string
  description: string
  category: Category
  quantity: number
  unit: Unit
  location: string
  ownerOrg: OrgId
  createdBy: string
  reservedByOrg: OrgId | null
  reservedByUser: string | null
  confirmedBy: string | null
  status: LotStatus
  createdAt: string
  updatedAt: string
  lastTxId: string
}

export interface LotHistoryEntry {
  txId: string
  timestamp: string
  isDelete: boolean
  value: MaterialLot | null
}

export interface Me {
  userId: UserId
  orgId: OrgId
  organizationName: string
}

export interface CreateLotInput {
  id: string
  title: string
  description?: string
  category: Category
  quantity: number
  unit: Unit
  location: string
}

export interface Mutation {
  data: MaterialLot
  transactionId: string
}

/** Server codes from the contract plus two client-side codes. */
export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'INVALID_DEMO_USER'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'ALREADY_EXISTS'
  | 'INVALID_STATE'
  | 'TRANSACTION_CONFLICT'
  | 'FABRIC_UNAVAILABLE'
  | 'TRANSACTION_OUTCOME_UNKNOWN'
  | 'INTERNAL_ERROR'
  | 'NETWORK_ERROR'
  | 'UNEXPECTED_RESPONSE'

export interface Api {
  me(signal?: AbortSignal): Promise<Me>
  listLots(signal?: AbortSignal): Promise<MaterialLot[]>
  readLot(id: string, signal?: AbortSignal): Promise<MaterialLot>
  lotHistory(id: string, signal?: AbortSignal): Promise<LotHistoryEntry[]>
  createLot(input: CreateLotInput): Promise<Mutation>
  reserveLot(id: string): Promise<Mutation>
  confirmPickup(id: string): Promise<Mutation>
}
