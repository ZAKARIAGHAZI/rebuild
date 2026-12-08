import type { LotStatus } from '../api/types'
import { STATUS_LABEL } from '../lib/labels'

const CLASS: Record<LotStatus, string> = {
  AVAILABLE: 'rb-badge--available',
  RESERVED: 'rb-badge--reserved',
  HANDED_OVER: 'rb-badge--handed-over',
}

export function StatusBadge({ status }: { status: LotStatus }) {
  return (
    <span className={`rb-badge ${CLASS[status]}`}>
      <span className="rb-badge__dot" aria-hidden="true" />
      {STATUS_LABEL[status]}
    </span>
  )
}
