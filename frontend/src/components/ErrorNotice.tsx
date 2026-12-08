import type { ReactNode } from 'react'
import { describeError, type ApiError } from '../api/errors'

export function ErrorNotice({ error, action, children }: { error: ApiError; action?: ReactNode; children?: ReactNode }) {
  const { title, hint } = describeError(error.code)
  const tone = error.code === 'TRANSACTION_OUTCOME_UNKNOWN' || error.uncertain ? 'warning' : 'error'
  return (
    <div className={`notice notice--${tone}`} role="alert">
      <p className="notice__title">{title}</p>
      <p className="notice__hint">{hint}</p>
      {children}
      <p className="notice__detail">
        <code>{error.code}</code>
        {error.status ? <span> · HTTP {error.status}</span> : null}
        <span> · {error.message}</span>
      </p>
      {action ? <div className="notice__action">{action}</div> : null}
    </div>
  )
}
