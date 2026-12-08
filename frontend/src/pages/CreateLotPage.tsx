import { useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../api/errors'
import { CATEGORIES, UNITS, type MaterialLot } from '../api/types'
import { ErrorNotice } from '../components/ErrorNotice'
import { IconBack } from '../components/Icons'
import { StatusBadge } from '../components/StatusBadge'
import { TxId } from '../components/TxId'
import { useIdentity } from '../identity/IdentityContext'
import { CATEGORY_LABEL, UNIT_OPTION, formatQuantity } from '../lib/labels'
import { generateLotId } from '../lib/lotId'
import { EMPTY_FORM, toCreateInput, validateLotForm, type FormErrors, type LotForm } from '../lib/validation'

type Outcome =
  | { kind: 'none' }
  | { kind: 'created'; lot: MaterialLot; transactionId: string }
  /** An earlier uncertain attempt turned out to have committed; txId read back from the ledger. */
  | { kind: 'recovered'; lot: MaterialLot }
  | { kind: 'error'; error: ApiError; note?: string }

const FIELD_ORDER: (keyof LotForm)[] = ['title', 'category', 'quantity', 'unit', 'location', 'description']

export function CreateLotPage() {
  const { api, me, trackWrite, isCurrent, userId } = useIdentity()
  const [form, setForm] = useState<LotForm>(EMPTY_FORM)
  const [errors, setErrors] = useState<FormErrors>({})
  const [pending, setPending] = useState(false)
  const [attemptId, setAttemptId] = useState<string | null>(null)
  const [outcome, setOutcome] = useState<Outcome>({ kind: 'none' })
  const formRef = useRef<HTMLFormElement>(null)
  const company = me.status === 'ok' ? me.me.organizationName : '…'

  const update = <K extends keyof LotForm>(key: K, value: LotForm[K]) => {
    setForm((f) => ({ ...f, [key]: value }))
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }))
  }

  /** Look the attempted ID up on the ledger to settle an uncertain or repeated create. */
  async function settleFromLedger(id: string, error: ApiError): Promise<Outcome> {
    try {
      const lot = await api.readLot(id)
      if (lot.createdBy === userId) return { kind: 'recovered', lot }
      return { kind: 'error', error, note: `L’identifiant ${id} appartient à un autre lot.` }
    } catch (readError) {
      if (readError instanceof ApiError && readError.code === 'NOT_FOUND') {
        return { kind: 'error', error, note: `Aucun lot ${id} sur le registre pour l’instant. Réessayer réutilise le même identifiant : aucun doublon ne peut être créé.` }
      }
      return { kind: 'error', error, note: 'Impossible de relire le lot. Réessayez plus tard avec le même identifiant.' }
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (pending) return
    const found = validateLotForm(form)
    setErrors(found)
    const firstInvalid = FIELD_ORDER.find((k) => found[k])
    if (firstInvalid) {
      formRef.current?.querySelector<HTMLElement>(`[name="${firstInvalid}"]`)?.focus()
      return
    }
    // One ID per submission attempt, retained across retries until the create is settled.
    const id = attemptId ?? generateLotId()
    setAttemptId(id)
    setPending(true)
    setOutcome({ kind: 'none' })
    const owner = userId
    try {
      const result = await trackWrite(api.createLot(toCreateInput(id, form)))
      if (!isCurrent(owner)) return
      setOutcome({ kind: 'created', lot: result.data, transactionId: result.transactionId })
      setAttemptId(null)
    } catch (e) {
      if (!isCurrent(owner)) return
      const error = e instanceof ApiError ? e : new ApiError('INTERNAL_ERROR', String(e), null, true)
      const retried = attemptId !== null
      if (error.uncertain || (error.code === 'ALREADY_EXISTS' && retried)) {
        const settled = await settleFromLedger(id, error)
        if (!isCurrent(owner)) return
        setOutcome(settled)
        if (settled.kind === 'recovered') setAttemptId(null)
      } else {
        setOutcome({ kind: 'error', error })
      }
    } finally {
      if (isCurrent(owner)) setPending(false)
    }
  }

  function reset() {
    setForm(EMPTY_FORM); setErrors({}); setAttemptId(null); setOutcome({ kind: 'none' })
  }

  if (outcome.kind === 'created' || outcome.kind === 'recovered') {
    const lot = outcome.lot
    return (
      <section className="narrow" aria-labelledby="created-title">
        <div className="rb-card created" role="status">
          <StatusBadge status={lot.status} />
          <h1 id="created-title" className="rb-section-title">Lot publié sur le registre</h1>
          <p className="created__lot"><strong>{lot.title}</strong> — {formatQuantity(lot.quantity, lot.unit)} · {lot.location}</p>
          <p className="rb-muted">Identifiant du lot : <code>{lot.id}</code></p>
          {outcome.kind === 'created' ? (
            <TxId value={outcome.transactionId} label="Transaction validée" />
          ) : (
            <>
              <p className="notice notice--warning">La tentative précédente avait bien été enregistrée. Transaction relue sur le registre :</p>
              <TxId value={lot.lastTxId} label="Dernière transaction (lue)" />
            </>
          )}
          <div className="created__actions">
            <Link to={`/lots/${encodeURIComponent(lot.id)}`} className="rb-button rb-button--secondary">Voir le lot et son historique</Link>
            <button type="button" className="rb-button rb-button--outline" onClick={reset}>Proposer un autre lot</button>
          </div>
        </div>
      </section>
    )
  }

  const field = (key: keyof LotForm) => ({
    id: `f-${key}`, name: key, 'aria-invalid': errors[key] ? true : undefined,
    'aria-describedby': errors[key] ? `f-${key}-error` : `f-${key}-help`,
  })
  const err = (key: keyof LotForm) => errors[key] ? <p id={`f-${key}-error`} className="rb-field-error">{errors[key]}</p> : null

  return (
    <section className="narrow" aria-labelledby="create-title">
      <Link to="/lots" className="rb-link back-link"><IconBack /> Retour aux lots</Link>
      <h1 id="create-title" className="rb-section-title">Proposer un lot</h1>
      <p className="rb-muted">Le lot sera publié au nom de <strong>{company}</strong>. L’entreprise et l’auteur sont déduits de votre certificat Fabric, pas du formulaire.</p>

      <form ref={formRef} className="rb-card form" noValidate onSubmit={submit} aria-busy={pending}>
        <div className="form__row">
          <label htmlFor="f-title">Titre</label>
          <input {...field('title')} className="rb-input" maxLength={120} value={form.title} placeholder="Ex. 20 boîtes de carrelage blanc" onChange={(e) => update('title', e.target.value)} />
          <p id="f-title-help" className="rb-muted help">120 caractères maximum.</p>
          {err('title')}
        </div>

        <div className="form__grid">
          <div className="form__row">
            <label htmlFor="f-category">Catégorie</label>
            <select {...field('category')} className="rb-input" value={form.category} onChange={(e) => update('category', e.target.value as LotForm['category'])}>
              <option value="">Choisir…</option>
              {CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
            </select>
            <p id="f-category-help" className="sr-only">Carrelage, bois, métal ou autre.</p>
            {err('category')}
          </div>
          <div className="form__row">
            <label htmlFor="f-location">Localisation</label>
            <input {...field('location')} className="rb-input" maxLength={120} value={form.location} placeholder="Ex. El Jadida" onChange={(e) => update('location', e.target.value)} />
            <p id="f-location-help" className="sr-only">Ville ou chantier, 120 caractères maximum.</p>
            {err('location')}
          </div>
          <div className="form__row">
            <label htmlFor="f-quantity">Quantité</label>
            <input {...field('quantity')} className="rb-input" inputMode="numeric" pattern="[0-9]*" value={form.quantity} placeholder="Ex. 20" onChange={(e) => update('quantity', e.target.value)} />
            <p id="f-quantity-help" className="rb-muted help">Nombre entier positif. Le lot est réservé en entier.</p>
            {err('quantity')}
          </div>
          <div className="form__row">
            <label htmlFor="f-unit">Unité</label>
            <select {...field('unit')} className="rb-input" value={form.unit} onChange={(e) => update('unit', e.target.value as LotForm['unit'])}>
              <option value="">Choisir…</option>
              {UNITS.map((u) => <option key={u} value={u}>{UNIT_OPTION[u]}</option>)}
            </select>
            <p id="f-unit-help" className="sr-only">Boîtes, pièces, kilogrammes ou mètres carrés.</p>
            {err('unit')}
          </div>
        </div>

        <div className="form__row">
          <label htmlFor="f-description">Description <span className="rb-muted">(facultatif)</span></label>
          <textarea {...field('description')} className="rb-input" rows={4} maxLength={1000} value={form.description} placeholder="État, conditionnement, accès au chantier…" onChange={(e) => update('description', e.target.value)} />
          <p id="f-description-help" className="rb-muted help">{form.description.length} / 1 000 caractères.</p>
          {err('description')}
        </div>

        {attemptId ? (
          <p className="attempt rb-muted">Identifiant de cette tentative : <code>{attemptId}</code> — conservé si vous réessayez.</p>
        ) : null}

        <div aria-live="polite">
          {outcome.kind === 'error' ? (
            <ErrorNotice error={outcome.error}>{outcome.note ? <p className="notice__hint"><strong>{outcome.note}</strong></p> : null}</ErrorNotice>
          ) : null}
        </div>

        <div className="form__actions">
          <button type="submit" className="rb-button rb-button--primary" disabled={pending} aria-busy={pending}>
            {pending ? 'Publication en cours…' : outcome.kind === 'error' ? 'Réessayer la publication' : 'Publier le lot'}
          </button>
          {outcome.kind === 'error' && attemptId && outcome.error.code === 'ALREADY_EXISTS' ? (
            <button type="button" className="rb-button rb-button--outline" onClick={() => { setAttemptId(null); setOutcome({ kind: 'none' }) }}>
              Utiliser un nouvel identifiant
            </button>
          ) : null}
        </div>
      </form>
    </section>
  )
}
