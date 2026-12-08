import { useCallback, useState } from 'react'
import { ApiError } from '../api/errors'
import type { MaterialLot, Mutation } from '../api/types'
import { useIdentity } from '../identity/IdentityContext'

export type ActionKind = 'reserve' | 'confirm'
export type ActionState =
  | { status: 'idle' }
  | { status: 'pending'; kind: ActionKind }
  | { status: 'done'; kind: ActionKind; result: Mutation }
  | { status: 'error'; kind: ActionKind; error: ApiError }

/** Reserve / confirm-pickup with duplicate-submit protection and refresh afterwards. */
export function useLotAction(onSettled: (lot?: MaterialLot) => void) {
  const { api, trackWrite, isCurrent, userId } = useIdentity()
  const [state, setState] = useState<ActionState>({ status: 'idle' })

  const run = useCallback(async (kind: ActionKind, lotId: string) => {
    if (state.status === 'pending') return
    setState({ status: 'pending', kind })
    const owner = userId
    try {
      const result = await trackWrite(kind === 'reserve' ? api.reserveLot(lotId) : api.confirmPickup(lotId))
      if (!isCurrent(owner)) return
      setState({ status: 'done', kind, result })
      onSettled(result.data)
    } catch (error) {
      if (!isCurrent(owner)) return
      setState({ status: 'error', kind, error: error instanceof ApiError ? error : new ApiError('INTERNAL_ERROR', String(error), null, true) })
      // Permissions, state or the outcome may have changed: always re-read the ledger.
      onSettled()
    }
  }, [api, trackWrite, isCurrent, userId, onSettled, state.status])

  const reset = useCallback(() => setState({ status: 'idle' }), [])
  return { state, run, reset }
}

export function availableAction(lot: MaterialLot, myOrg: string | undefined): ActionKind | null {
  if (!myOrg) return null
  if (lot.status === 'AVAILABLE' && lot.ownerOrg !== myOrg) return 'reserve'
  if (lot.status === 'RESERVED' && lot.reservedByOrg === myOrg) return 'confirm'
  return null
}
