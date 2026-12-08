import { useId } from 'react'
import { USER_IDS, type UserId } from '../api/types'
import { useIdentity } from '../identity/IdentityContext'
import { ORGS, USERS } from '../lib/labels'

export function IdentitySelector() {
  const { userId, setUserId, me, writing } = useIdentity()
  const id = useId()
  const confirmed = me.status === 'ok' && me.me.userId === userId
  return (
    <div className="identity">
      <label htmlFor={id} className="identity__label">
        Identité de démo <span className="identity__tag">locale</span>
      </label>
      <select
        id={id}
        className="rb-input identity__select"
        value={userId}
        disabled={writing}
        aria-describedby={`${id}-status`}
        onChange={(e) => setUserId(e.target.value as UserId)}
      >
        {(['Org1MSP', 'Org2MSP'] as const).map((org) => (
          <optgroup key={org} label={`${ORGS[org].company} · ${org}`}>
            {USER_IDS.filter((u) => USERS[u].orgId === org).map((u) => (
              <option key={u} value={u}>{USERS[u].name} — {USERS[u].company}</option>
            ))}
          </optgroup>
        ))}
      </select>
      <p id={`${id}-status`} className="identity__status" aria-live="polite">
        {writing ? 'Transaction en cours : changement d’identité bloqué.'
          : me.status === 'loading' ? 'Vérification de l’identité…'
          : me.status === 'error' ? `Identité non confirmée (${me.error.code})`
          : confirmed ? <>Confirmé par l’API : <code>{me.me.userId}</code> · {me.me.orgId}</> : null}
      </p>
    </div>
  )
}
