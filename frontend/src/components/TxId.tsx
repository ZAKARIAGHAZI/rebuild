import { useState } from 'react'
import { IconCheck, IconCopy } from './Icons'

/** Fabric transaction ID: shortened for reading, full value in title, copy button, and selectable. */
export function TxId({ value, label = 'Transaction' }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false)
  const short = value.length > 20 ? `${value.slice(0, 10)}…${value.slice(-8)}` : value
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch { /* clipboard unavailable: the ID stays selectable */ }
  }
  return (
    <span className="txid">
      <span className="txid__label">{label}</span>
      <code className="txid__value" title={value}>
        <span className="txid__short" aria-hidden="true">{short}</span>
        <span className="sr-only">{value}</span>
      </code>
      <button type="button" className="txid__copy" onClick={copy} aria-label={copied ? 'Identifiant copié' : `Copier l’identifiant de transaction ${value}`}>
        {copied ? <IconCheck /> : <IconCopy />}
      </button>
    </span>
  )
}
