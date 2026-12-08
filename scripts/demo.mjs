#!/usr/bin/env node
// ReBuild — shared acceptance scenario against the real API (docs/contracts.md).
// Usage: node scripts/demo.mjs [--api http://127.0.0.1:3001] [--evidence docs/evidence/demo-run.md]
// Needs Node >= 22 (global fetch). No dependencies. Generates fresh lot IDs on every run,
// so it can be repeated without resetting the ledger. Exit code 0 only if every check passed.

import { writeFileSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { randomBytes } from 'node:crypto'

const args = process.argv.slice(2)
const arg = (name, fallback) => {
  const i = args.indexOf(name)
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback
}
const API = arg('--api', process.env.API_BASE_URL ?? 'http://127.0.0.1:3001').replace(/\/+$/, '')
const EVIDENCE = arg('--evidence', null)

const USERS = {
  'atlas-amine': 'Org1MSP', 'atlas-salma': 'Org1MSP',
  'jadida-youssef': 'Org2MSP', 'jadida-hiba': 'Org2MSP',
}
const log = []
let failures = 0
const out = (line) => { console.log(line); log.push(line) }

function check(name, ok, detail = '') {
  if (!ok) failures++
  out(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`)
  return ok
}

async function call(user, method, path, body) {
  const headers = { Accept: 'application/json' }
  if (user) headers['X-Demo-User'] = user
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  const res = await fetch(API + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
  let json = null
  try { json = await res.json() } catch { /* empty body */ }
  return { status: res.status, json }
}
const get = (user, path) => call(user, 'GET', path)
const post = (user, path, body = {}) => call(user, 'POST', path, body)
const freshId = (tag) => `LOT-DEMO-${new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '')}-${tag}-${randomBytes(3).toString('hex')}`
const errCode = (r) => r.json?.error?.code
const TX = /^[0-9a-f]{64}$/

const sameLot = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const input = (id) => ({ id, title: '20 unopened boxes of tiles', description: 'White tiles, unopened boxes', category: 'tiles', quantity: 20, unit: 'box', location: 'El Jadida' })

async function smoke(round) {
  out(`\n## Scénario principal (passage ${round})`)
  const id = freshId(`R${round}`)
  out(`Lot : ${id}`)

  // 2. Create as atlas-amine
  const created = await post('atlas-amine', '/api/lots', input(id))
  check('2. atlas-amine crée le lot → 201 AVAILABLE', created.status === 201 && created.json?.data?.status === 'AVAILABLE', `HTTP ${created.status}`)
  check('   transactionId réel et égal à lastTxId', TX.test(created.json?.transactionId ?? '') && created.json?.data?.lastTxId === created.json?.transactionId, `tx ${created.json?.transactionId}`)
  check('   ownerOrg/createdBy dérivés du certificat', created.json?.data?.ownerOrg === 'Org1MSP' && created.json?.data?.createdBy === 'atlas-amine')

  // 3. Read as jadida-youssef
  const read = await get('jadida-youssef', `/api/lots/${id}`)
  check('3. jadida-youssef lit des données identiques', read.status === 200 && sameLot(read.json?.data, created.json?.data))

  // 4. Own-company reservation refused
  const own = await post('atlas-salma', `/api/lots/${id}/reserve`)
  const afterOwn = await get('atlas-salma', `/api/lots/${id}`)
  check('4. atlas-salma réserve son propre lot → 403 FORBIDDEN', own.status === 403 && errCode(own) === 'FORBIDDEN', `HTTP ${own.status} ${errCode(own)}`)
  check('   lot inchangé', afterOwn.json?.data?.status === 'AVAILABLE' && afterOwn.json?.data?.lastTxId === created.json?.transactionId)

  // 5. Reserve as jadida-youssef
  const reserved = await post('jadida-youssef', `/api/lots/${id}/reserve`)
  check('5. jadida-youssef réserve → 200 RESERVED', reserved.status === 200 && reserved.json?.data?.status === 'RESERVED', `tx ${reserved.json?.transactionId}`)
  check('   reservedByOrg/User enregistrés, tx réelle', reserved.json?.data?.reservedByOrg === 'Org2MSP' && reserved.json?.data?.reservedByUser === 'jadida-youssef' && TX.test(reserved.json?.transactionId ?? ''))

  // 6. Second reservation refused
  const again = await post('jadida-hiba', `/api/lots/${id}/reserve`)
  const afterAgain = await get('jadida-hiba', `/api/lots/${id}`)
  check('6. jadida-hiba réserve à nouveau → 409 INVALID_STATE', again.status === 409 && errCode(again) === 'INVALID_STATE', `HTTP ${again.status} ${errCode(again)}`)
  check('   réservation inchangée', afterAgain.json?.data?.reservedByUser === 'jadida-youssef' && afterAgain.json?.data?.lastTxId === reserved.json?.transactionId)

  // 7. Owner confirmation refused
  const ownerConfirm = await post('atlas-amine', `/api/lots/${id}/confirm-pickup`)
  check('7. atlas-amine confirme le retrait → 403 FORBIDDEN', ownerConfirm.status === 403 && errCode(ownerConfirm) === 'FORBIDDEN', `HTTP ${ownerConfirm.status} ${errCode(ownerConfirm)}`)

  // 8. Colleague of the reserving company confirms
  const confirmed = await post('jadida-hiba', `/api/lots/${id}/confirm-pickup`)
  check('8. jadida-hiba confirme → 200 HANDED_OVER', confirmed.status === 200 && confirmed.json?.data?.status === 'HANDED_OVER' && confirmed.json?.data?.confirmedBy === 'jadida-hiba', `tx ${confirmed.json?.transactionId}`)
  check('   quantité et createdAt préservés', confirmed.json?.data?.quantity === 20 && confirmed.json?.data?.createdAt === created.json?.data?.createdAt)

  // 9. Same final lot and 3-entry history from both organizations
  const views = []
  for (const user of Object.keys(USERS)) {
    // Allow a short catch-up for the other organization's peer; reads only, never writes.
    let lot, hist
    for (let attempt = 0; attempt < 5; attempt++) {
      lot = await get(user, `/api/lots/${id}`)
      hist = await get(user, `/api/lots/${id}/history`)
      if (lot.json?.data?.status === 'HANDED_OVER' && hist.json?.data?.length === 3) break
      await new Promise((r) => setTimeout(r, 500))
    }
    views.push({ user, lot: lot.json?.data, hist: hist.json?.data })
  }
  const ref = views[0]
  check('9. les 4 utilisateurs (2 organisations) voient le même lot final', views.every((v) => sameLot(v.lot, ref.lot)) && ref.lot?.status === 'HANDED_OVER')
  const statuses = ref.hist?.map((e) => e.value?.status)
  check('   historique = 3 changements réussis (AVAILABLE → RESERVED → HANDED_OVER)', JSON.stringify(statuses) === JSON.stringify(['AVAILABLE', 'RESERVED', 'HANDED_OVER']), JSON.stringify(statuses))
  check('   historique identique pour les deux organisations', views.every((v) => JSON.stringify(v.hist) === JSON.stringify(ref.hist)))
  const txs = ref.hist?.map((e) => e.txId) ?? []
  check('   txIds de l’historique = transactions validées', JSON.stringify(txs) === JSON.stringify([created.json?.transactionId, reserved.json?.transactionId, confirmed.json?.transactionId]))
  out(`Transactions : create ${created.json?.transactionId} · reserve ${reserved.json?.transactionId} · confirm ${confirmed.json?.transactionId}`)
}

async function concurrency() {
  out('\n## 10. Réservations concurrentes')
  const id = freshId('RACE')
  const created = await post('atlas-salma', '/api/lots', { ...input(id), title: 'Race test lot' })
  check('lot de test créé', created.status === 201, `${id}`)
  const [a, b] = await Promise.all([
    post('jadida-youssef', `/api/lots/${id}/reserve`),
    post('jadida-hiba', `/api/lots/${id}/reserve`),
  ])
  const ok = [a, b].filter((r) => r.status === 200)
  const rejected = [a, b].filter((r) => r.status === 409 && ['TRANSACTION_CONFLICT', 'INVALID_STATE'].includes(errCode(r)))
  check('exactement une réservation validée', ok.length === 1, `HTTP ${a.status}/${b.status}`)
  check('l’autre reçoit TRANSACTION_CONFLICT ou INVALID_STATE', rejected.length === 1, [a, b].map(errCode).filter(Boolean).join(', '))
  const hist = await get('atlas-amine', `/api/lots/${id}/history`)
  check('historique : 2 entrées (création + réservation gagnante)', hist.json?.data?.length === 2 && hist.json.data[1].txId === ok[0]?.json?.transactionId)
}

async function negatives() {
  out('\n## 11. Validations et identités')
  const bad = [
    ['quantité 0', { ...input(freshId('Q0')), quantity: 0 }],
    ['quantité négative', { ...input(freshId('QN')), quantity: -5 }],
    ['quantité décimale', { ...input(freshId('QD')), quantity: 2.5 }],
    ['quantité texte', { ...input(freshId('QS')), quantity: '20' }],
    ['id manquant', (({ id: _omit, ...rest }) => rest)(input('x'))],
    ['propriété en trop (ownerOrg)', { ...input(freshId('EX')), ownerOrg: 'Org2MSP' }],
  ]
  for (const [name, body] of bad) {
    const r = await post('atlas-amine', '/api/lots', body)
    check(`${name} → 400 VALIDATION_ERROR`, r.status === 400 && errCode(r) === 'VALIDATION_ERROR', `HTTP ${r.status} ${errCode(r)}`)
  }
  const id = freshId('DUP')
  const first = await post('jadida-hiba', '/api/lots', input(id))
  const dup = await post('jadida-hiba', '/api/lots', input(id))
  check('création en double → 409 ALREADY_EXISTS', first.status === 201 && dup.status === 409 && errCode(dup) === 'ALREADY_EXISTS', `HTTP ${dup.status} ${errCode(dup)}`)
  const unknown = await get('mallory', '/api/lots')
  check('utilisateur inconnu → 401 INVALID_DEMO_USER', unknown.status === 401 && errCode(unknown) === 'INVALID_DEMO_USER')
  const missing = await get(null, '/api/lots')
  check('en-tête X-Demo-User absent → 401 INVALID_DEMO_USER', missing.status === 401 && errCode(missing) === 'INVALID_DEMO_USER')
  const notFound = await get('atlas-amine', `/api/lots/${freshId('NONE')}`)
  check('lot inexistant → 404 NOT_FOUND', notFound.status === 404 && errCode(notFound) === 'NOT_FOUND')
}

async function main() {
  out(`# ReBuild — exécution du scénario d’acceptation`)
  out(`Date : ${new Date().toISOString()} · API : ${API}`)
  const health = await fetch(`${API}/health`).then((r) => r.json()).catch(() => null)
  if (!check('GET /health → {status:"ok"}', health?.status === 'ok')) {
    out('API injoignable : démarrez le backend (voir README).')
    return finish()
  }
  for (const user of Object.keys(USERS)) {
    const me = await get(user, '/api/me')
    check(`/api/me ${user}`, me.status === 200 && me.json?.data?.orgId === USERS[user], me.json?.data?.organizationName)
  }
  const list = await get('atlas-amine', '/api/lots')
  if (!check('connexion Fabric réelle (GET /api/lots)', list.status === 200, `HTTP ${list.status} ${errCode(list) ?? ''}`)) return finish()

  await smoke(1)
  await concurrency()
  await negatives()
  await smoke(2) // 12. repeat with fresh IDs, no ledger reset
  finish()
}

function finish() {
  out(`\nRésultat : ${failures === 0 ? 'TOUS LES CONTRÔLES RÉUSSIS' : `${failures} contrôle(s) en échec`}`)
  if (EVIDENCE) {
    mkdirSync(dirname(EVIDENCE), { recursive: true })
    writeFileSync(EVIDENCE, '```text\n' + log.join('\n') + '\n```\n')
    console.log(`Preuve écrite dans ${EVIDENCE}`)
  }
  process.exitCode = failures === 0 ? 0 : 1
}

main().catch((e) => { out(`ERREUR : ${e?.message ?? e}`); failures++; finish() })
