import { CATEGORIES, UNITS, type Category, type CreateLotInput, type Unit } from '../api/types'

export interface LotForm {
  title: string
  description: string
  category: Category | ''
  quantity: string
  unit: Unit | ''
  location: string
}
export type FormErrors = Partial<Record<keyof LotForm, string>>

export const EMPTY_FORM: LotForm = { title: '', description: '', category: '', quantity: '', unit: '', location: '' }

/** Mirrors the contract rules so mistakes are caught before a Fabric round trip. */
export function validateLotForm(form: LotForm): FormErrors {
  const errors: FormErrors = {}
  const title = form.title.trim()
  if (!title) errors.title = 'Indiquez un titre.'
  else if (title.length > 120) errors.title = '120 caractères au maximum.'
  if (form.description.length > 1000) errors.description = '1 000 caractères au maximum.'
  if (!CATEGORIES.includes(form.category as Category)) errors.category = 'Choisissez une catégorie.'
  if (!UNITS.includes(form.unit as Unit)) errors.unit = 'Choisissez une unité.'
  const q = form.quantity.trim()
  if (!/^\d+$/.test(q) || !Number.isSafeInteger(Number(q)) || Number(q) < 1) errors.quantity = 'Entrez un nombre entier positif.'
  const location = form.location.trim()
  if (!location) errors.location = 'Indiquez la ville ou le chantier.'
  else if (location.length > 120) errors.location = '120 caractères au maximum.'
  return errors
}

export function toCreateInput(id: string, form: LotForm): CreateLotInput {
  return {
    id,
    title: form.title.trim(),
    description: form.description,
    category: form.category as Category,
    quantity: Number(form.quantity.trim()),
    unit: form.unit as Unit,
    location: form.location.trim(),
  }
}
