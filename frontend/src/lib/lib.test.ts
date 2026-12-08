import { describe, expect, it } from 'vitest'
import type { MaterialLot } from '../api/types'
import { availableAction } from '../hooks/useLotAction'
import { STATUS_LABEL, formatQuantity, historyActor } from './labels'
import { LOT_ID_PATTERN, generateLotId } from './lotId'
import { EMPTY_FORM, toCreateInput, validateLotForm } from './validation'

const base: MaterialLot = {
  docType: 'materialLot', id: 'LOT-1', title: 't', description: '', category: 'tiles', quantity: 20, unit: 'box',
  location: 'El Jadida', ownerOrg: 'Org1MSP', createdBy: 'atlas-amine', reservedByOrg: null, reservedByUser: null,
  confirmedBy: null, status: 'AVAILABLE', createdAt: '', updatedAt: '', lastTxId: 'tx',
}

describe('lot IDs', () => {
  it('generates contract-valid, distinct IDs', () => {
    const ids = new Set(Array.from({ length: 200 }, () => generateLotId()))
    expect(ids.size).toBe(200)
    for (const id of ids) expect(id).toMatch(LOT_ID_PATTERN)
  })
})

describe('form validation', () => {
  const valid = { ...EMPTY_FORM, title: ' Tuiles ', category: 'tiles' as const, quantity: '20', unit: 'box' as const, location: ' El Jadida ' }
  it('accepts a valid form and trims fields', () => {
    expect(validateLotForm(valid)).toEqual({})
    expect(toCreateInput('LOT-1', valid)).toEqual({ id: 'LOT-1', title: 'Tuiles', description: '', category: 'tiles', quantity: 20, unit: 'box', location: 'El Jadida' })
  })
  it.each(['0', '-3', '2.5', 'abc', '', '9007199254740993'])('rejects quantity %j', (quantity) => {
    expect(validateLotForm({ ...valid, quantity }).quantity).toBeDefined()
  })
  it('rejects blank or too long text', () => {
    expect(validateLotForm({ ...valid, title: '   ' }).title).toBeDefined()
    expect(validateLotForm({ ...valid, title: 'x'.repeat(121) }).title).toBeDefined()
    expect(validateLotForm({ ...valid, description: 'x'.repeat(1001) }).description).toBeDefined()
    expect(validateLotForm({ ...valid, location: '' }).location).toBeDefined()
  })
})

describe('labels and permissions', () => {
  it('uses the required French status labels', () => {
    expect(STATUS_LABEL).toEqual({ AVAILABLE: 'Disponible', RESERVED: 'Réservé', HANDED_OVER: 'Retiré' })
  })
  it('formats quantities', () => {
    expect(formatQuantity(1, 'box')).toBe('1 boîte')
    expect(formatQuantity(1200, 'kg')).toMatch(/^1\s200 kg$/)
  })
  it('offers reserve only to the other company and confirm only to the reserving company', () => {
    expect(availableAction(base, 'Org1MSP')).toBeNull()
    expect(availableAction(base, 'Org2MSP')).toBe('reserve')
    const reserved = { ...base, status: 'RESERVED' as const, reservedByOrg: 'Org2MSP' as const, reservedByUser: 'jadida-youssef' }
    expect(availableAction(reserved, 'Org1MSP')).toBeNull()
    expect(availableAction(reserved, 'Org2MSP')).toBe('confirm')
    expect(availableAction({ ...reserved, status: 'HANDED_OVER' }, 'Org2MSP')).toBeNull()
  })
  it('names the acting user of each history snapshot', () => {
    const entry = (value: MaterialLot) => ({ txId: 't', timestamp: '', isDelete: false, value })
    expect(historyActor(entry(base))).toBe('atlas-amine')
    expect(historyActor(entry({ ...base, status: 'RESERVED', reservedByUser: 'jadida-youssef' }))).toBe('jadida-youssef')
    expect(historyActor(entry({ ...base, status: 'HANDED_OVER', reservedByUser: 'jadida-youssef', confirmedBy: 'jadida-hiba' }))).toBe('jadida-hiba')
  })
})
