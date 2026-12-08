export const LOT_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/

/** New contract-valid lot ID, e.g. LOT-20261208-7K3QX2. Generated once per submission attempt. */
export function generateLotId(now = new Date()): string {
  const date = now.toISOString().slice(0, 10).replaceAll('-', '')
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const random = Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => alphabet[b % alphabet.length]).join('')
  return `LOT-${date}-${random}`
}
