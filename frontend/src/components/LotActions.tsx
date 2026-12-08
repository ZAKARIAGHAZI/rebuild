import type { MaterialLot } from '../api/types'
import { availableAction, useLotAction } from '../hooks/useLotAction'
import { useIdentity } from '../identity/IdentityContext'
import { STATUS_LABEL } from '../lib/labels'
import { ErrorNotice } from './ErrorNotice'
import { TxId } from './TxId'

const LABEL = { reserve: 'Réserver le lot', confirm: 'Confirmer le retrait' } as const
const PENDING = { reserve: 'Réservation en cours…', confirm: 'Confirmation en cours…' } as const

/** The single action this identity may take on the lot, plus its outcome. */
export function LotActions({ lot, onSettled, compact = false }: { lot: MaterialLot; onSettled: (lot?: MaterialLot) => void; compact?: boolean }) {
  const { me } = useIdentity()
  const myOrg = me.status === 'ok' ? me.me.orgId : undefined
  const { state, run } = useLotAction(onSettled)
  const kind = availableAction(lot, myOrg)
  const pending = state.status === 'pending'
  const shownKind = pending ? state.kind : kind

  return (
    <div className="lot-actions">
      {shownKind ? (
        <button
          type="button"
          className={`rb-button ${shownKind === 'reserve' ? 'rb-button--primary' : 'rb-button--secondary'}${compact ? ' rb-button--block' : ''}`}
          disabled={pending}
          aria-busy={pending}
          onClick={() => run(shownKind, lot.id)}
        >
          {pending ? PENDING[shownKind] : LABEL[shownKind]}
        </button>
      ) : !compact ? (
        <p className="rb-muted lot-actions__none">{noActionReason(lot, myOrg)}</p>
      ) : null}

      <div aria-live="polite" role="status" className="lot-actions__status">
        {state.status === 'done' ? (
          <div className="notice notice--success">
            <p className="notice__title">
              {state.kind === 'reserve' ? 'Réservation validée par Fabric' : 'Retrait enregistré sur le registre'} — statut : {STATUS_LABEL[state.result.data.status]}
            </p>
            <TxId value={state.result.transactionId} label="Transaction validée" />
          </div>
        ) : null}
      </div>
      {state.status === 'error' ? <ErrorNotice error={state.error} /> : null}
    </div>
  )
}

function noActionReason(lot: MaterialLot, myOrg: string | undefined): string {
  if (!myOrg) return 'Identité en cours de vérification.'
  if (lot.status === 'AVAILABLE') return 'Votre entreprise a publié ce lot : une autre entreprise peut le réserver.'
  if (lot.status === 'RESERVED') return 'Ce lot est réservé par une autre entreprise. Elle seule peut confirmer le retrait.'
  return 'Lot retiré : aucune action possible. L’historique reste consultable.'
}
