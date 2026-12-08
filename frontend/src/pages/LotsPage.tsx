import { useCallback, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import type { Category, LotStatus } from '../api/types'
import { ErrorNotice } from '../components/ErrorNotice'
import { IconPlus, IconRefresh } from '../components/Icons'
import { LotCard } from '../components/LotCard'
import { useResource } from '../hooks/useResource'
import { useIdentity } from '../identity/IdentityContext'
import { CATEGORY_LABEL, STATUS_LABEL } from '../lib/labels'

type Scope = 'all' | 'mine' | 'others'

export function LotsPage() {
  const { me } = useIdentity()
  const [lots, reload] = useResource((api, signal) => api.listLots(signal), 'lots')
  const [status, setStatus] = useState<LotStatus | 'all'>('all')
  const [category, setCategory] = useState<Category | 'all'>('all')
  const [scope, setScope] = useState<Scope>('all')
  const myOrg = me.status === 'ok' ? me.me.orgId : undefined
  const onSettled = useCallback(() => reload(), [reload])

  const visible = useMemo(() => (lots.data ?? []).filter((l) =>
    (status === 'all' || l.status === status) &&
    (category === 'all' || l.category === category) &&
    (scope === 'all' || (scope === 'mine' ? l.ownerOrg === myOrg : l.ownerOrg !== myOrg))), [lots.data, status, category, scope, myOrg])

  const counts = useMemo(() => {
    const c = { AVAILABLE: 0, RESERVED: 0, HANDED_OVER: 0 }
    for (const l of lots.data ?? []) c[l.status]++
    return c
  }, [lots.data])

  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">Registre partagé · reuse-channel</p>
          <h1 className="rb-section-title">Lots de matériaux</h1>
          <p className="rb-muted page-head__lead">
            Les deux entreprises lisent les mêmes lots, directement depuis le registre Fabric.
          </p>
        </div>
        <div className="page-head__actions">
          <button type="button" className="rb-button rb-button--outline" onClick={reload} disabled={lots.status === 'loading'}>
            <IconRefresh /> {lots.status === 'loading' ? 'Chargement…' : 'Actualiser'}
          </button>
          <Link to="/lots/nouveau" className="rb-button rb-button--primary"><IconPlus /> Proposer un lot</Link>
        </div>
      </div>

      {lots.data ? (
        <dl className="stats" aria-label="Répartition par statut">
          {(Object.keys(counts) as LotStatus[]).map((s) => (
            <div key={s} className={`stats__item stats__item--${s.toLowerCase()}`}>
              <dt>{STATUS_LABEL[s]}</dt><dd>{counts[s]}</dd>
            </div>
          ))}
        </dl>
      ) : null}

      <form className="filters" aria-label="Filtrer les lots" onSubmit={(e) => e.preventDefault()}>
        <label className="filters__field">
          <span>Statut</span>
          <select className="rb-input" value={status} onChange={(e) => setStatus(e.target.value as LotStatus | 'all')}>
            <option value="all">Tous</option>
            {(Object.keys(STATUS_LABEL) as LotStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
          </select>
        </label>
        <label className="filters__field">
          <span>Catégorie</span>
          <select className="rb-input" value={category} onChange={(e) => setCategory(e.target.value as Category | 'all')}>
            <option value="all">Toutes</option>
            {(Object.keys(CATEGORY_LABEL) as Category[]).map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
          </select>
        </label>
        <label className="filters__field">
          <span>Entreprise</span>
          <select className="rb-input" value={scope} onChange={(e) => setScope(e.target.value as Scope)}>
            <option value="all">Toutes</option>
            <option value="mine">Mes lots</option>
            <option value="others">Autres entreprises</option>
          </select>
        </label>
      </form>

      {lots.status === 'error' ? (
        <ErrorNotice error={lots.error} action={<button type="button" className="rb-button rb-button--outline" onClick={reload}>Réessayer</button>} />
      ) : null}

      {lots.status === 'loading' && !lots.data ? (
        <div className="lot-grid" aria-busy="true" aria-label="Chargement des lots">
          {[0, 1, 2].map((i) => <div key={i} className="rb-card skeleton" />)}
        </div>
      ) : null}

      {lots.data && lots.data.length === 0 ? (
        <div className="empty rb-card">
          <h2>Aucun lot sur le registre</h2>
          <p className="rb-muted">Publiez le premier surplus de votre entreprise : il sera visible par les deux organisations.</p>
          <Link to="/lots/nouveau" className="rb-button rb-button--primary">Proposer un lot</Link>
        </div>
      ) : null}

      {lots.data && lots.data.length > 0 && visible.length === 0 ? (
        <p className="empty-filter rb-muted">Aucun lot ne correspond à ces filtres.</p>
      ) : null}

      {visible.length > 0 ? (
        <ul className="lot-grid" aria-label={`${visible.length} lot(s)`}>
          {visible.map((lot) => (
            <li key={lot.id}><LotCard lot={lot} mine={lot.ownerOrg === myOrg} onSettled={onSettled} /></li>
          ))}
        </ul>
      ) : null}
    </>
  )
}
