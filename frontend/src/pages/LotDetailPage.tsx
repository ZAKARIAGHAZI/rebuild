import { useCallback } from 'react'
import { Link, useParams } from 'react-router-dom'
import type { LotHistoryEntry, MaterialLot } from '../api/types'
import { ErrorNotice } from '../components/ErrorNotice'
import { CategoryIcon, IconBack, IconPin, IconRefresh } from '../components/Icons'
import { LotActions } from '../components/LotActions'
import { StatusBadge } from '../components/StatusBadge'
import { TxId } from '../components/TxId'
import { useResource } from '../hooks/useResource'
import { CATEGORY_LABEL, HISTORY_ACTION, formatDate, formatQuantity, historyActor, orgLabel, userLabel } from '../lib/labels'

export function LotDetailPage() {
  const { id = '' } = useParams()
  const [lot, reloadLot] = useResource((api, signal) => api.readLot(id, signal), `lot:${id}`)
  const [history, reloadHistory] = useResource((api, signal) => api.lotHistory(id, signal), `history:${id}`)
  const reloadAll = useCallback(() => { reloadLot(); reloadHistory() }, [reloadLot, reloadHistory])

  return (
    <>
      <Link to="/lots" className="rb-link back-link"><IconBack /> Retour aux lots</Link>

      {lot.status === 'error' && !lot.data ? (
        <ErrorNotice error={lot.error} action={<button type="button" className="rb-button rb-button--outline" onClick={reloadLot}>Réessayer</button>} />
      ) : null}
      {lot.status === 'loading' && !lot.data ? <div className="rb-card skeleton skeleton--tall" aria-busy="true" aria-label="Chargement du lot" /> : null}

      {lot.data ? (
        <div className="detail">
          <section className="rb-card detail__main" aria-labelledby="lot-title">
            <div className="lot-card__top">
              <span className="lot-card__category">
                <span className="lot-card__icon"><CategoryIcon category={lot.data.category} /></span>
                {CATEGORY_LABEL[lot.data.category]}
              </span>
              <StatusBadge status={lot.data.status} />
            </div>
            <h1 id="lot-title" className="rb-section-title detail__title">{lot.data.title}</h1>
            <p className="detail__qty">{formatQuantity(lot.data.quantity, lot.data.unit)}</p>
            <p className="detail__loc"><IconPin /> {lot.data.location}</p>
            {lot.data.description ? <p className="detail__desc">{lot.data.description}</p> : <p className="rb-muted">Aucune description.</p>}
            <LotFacts lot={lot.data} />
            {lot.status === 'error' ? <ErrorNotice error={lot.error} /> : null}
          </section>

          <aside className="rb-card detail__side" aria-label="Action disponible">
            <h2 className="side-title">Action</h2>
            <LotActions lot={lot.data} onSettled={reloadAll} />
            <button type="button" className="rb-button rb-button--outline rb-button--block" onClick={reloadAll} disabled={lot.status === 'loading'}>
              <IconRefresh /> {lot.status === 'loading' ? 'Lecture du registre…' : 'Relire le registre'}
            </button>
          </aside>

          <section className="rb-card detail__history" aria-labelledby="history-title">
            <h2 id="history-title" className="side-title">Transactions enregistrées</h2>
            <p className="rb-muted">
              Chaque ligne est une transaction validée par les peers des deux organisations et lue avec l’historique du registre
              (<code>GetLotHistory</code>). Seules les actions réussies y figurent.
            </p>
            <HistoryList history={history.data} />
            {history.status === 'loading' && !history.data ? <p className="rb-muted">Lecture de l’historique…</p> : null}
            {history.status === 'error' ? <ErrorNotice error={history.error} action={<button type="button" className="rb-button rb-button--outline" onClick={reloadHistory}>Réessayer</button>} /> : null}
          </section>
        </div>
      ) : null}
    </>
  )
}

function LotFacts({ lot }: { lot: MaterialLot }) {
  return (
    <dl className="facts">
      <div><dt>Entreprise</dt><dd>{orgLabel(lot.ownerOrg)} <span className="rb-muted">({lot.ownerOrg})</span></dd></div>
      <div><dt>Publié par</dt><dd>{userLabel(lot.createdBy)}</dd></div>
      <div><dt>Réservé par</dt><dd>{lot.reservedByUser ? <>{userLabel(lot.reservedByUser)}</> : '—'}</dd></div>
      <div><dt>Retrait confirmé par</dt><dd>{userLabel(lot.confirmedBy)}</dd></div>
      <div><dt>Créé le</dt><dd>{formatDate(lot.createdAt)}</dd></div>
      <div><dt>Mis à jour le</dt><dd>{formatDate(lot.updatedAt)}</dd></div>
      <div className="facts__wide"><dt>Identifiant</dt><dd><code>{lot.id}</code></dd></div>
      <div className="facts__wide"><dt>Dernière transaction</dt><dd><TxId value={lot.lastTxId} label="" /></dd></div>
    </dl>
  )
}

function HistoryList({ history }: { history?: LotHistoryEntry[] }) {
  if (!history) return null
  if (history.length === 0) return <p className="rb-muted">Aucune transaction enregistrée.</p>
  return (
    <ol className="timeline">
      {history.map((entry, i) => {
        const v = entry.value
        return (
          <li key={entry.txId + i} className="timeline__item">
            <span className={`timeline__dot timeline__dot--${v?.status.toLowerCase() ?? 'deleted'}`} aria-hidden="true" />
            <div className="timeline__body">
              <p className="timeline__head">
                <strong>{entry.isDelete || !v ? 'Suppression' : HISTORY_ACTION[v.status]}</strong>
                {v ? <StatusBadge status={v.status} /> : null}
              </p>
              <p className="timeline__meta">
                <span>Par {userLabel(historyActor(entry))}</span>
                <span aria-hidden="true">·</span>
                <time dateTime={entry.timestamp}>{formatDate(entry.timestamp)}</time>
              </p>
              <TxId value={entry.txId} />
            </div>
          </li>
        )
      })}
    </ol>
  )
}
