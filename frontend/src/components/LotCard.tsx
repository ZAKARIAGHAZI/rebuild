import { Link } from 'react-router-dom'
import type { MaterialLot } from '../api/types'
import { CATEGORY_LABEL, formatQuantity, orgLabel } from '../lib/labels'
import { CategoryIcon, IconBuilding, IconPin } from './Icons'
import { LotActions } from './LotActions'
import { StatusBadge } from './StatusBadge'

export function LotCard({ lot, mine, onSettled }: { lot: MaterialLot; mine: boolean; onSettled: () => void }) {
  return (
    <article className={`rb-card rb-card--interactive lot-card cat-${lot.category}`} aria-labelledby={`lot-${lot.id}-title`}>
      <div className="lot-card__top">
        <span className="lot-card__category">
          <span className="lot-card__icon"><CategoryIcon category={lot.category} /></span>
          {CATEGORY_LABEL[lot.category]}
        </span>
        <StatusBadge status={lot.status} />
      </div>
      <h3 id={`lot-${lot.id}-title`} className="lot-card__title">
        <Link to={`/lots/${encodeURIComponent(lot.id)}`} className="lot-card__link">{lot.title}</Link>
      </h3>
      <p className="lot-card__qty">{formatQuantity(lot.quantity, lot.unit)}</p>
      <ul className="lot-card__meta">
        <li><IconBuilding /> {orgLabel(lot.ownerOrg)}{mine ? <span className="pill">Votre entreprise</span> : null}</li>
        <li><IconPin /> {lot.location}</li>
      </ul>
      <p className="lot-card__id rb-muted">{lot.id}</p>
      <div className="lot-card__footer">
        <LotActions lot={lot} onSettled={onSettled} compact />
      </div>
    </article>
  )
}
