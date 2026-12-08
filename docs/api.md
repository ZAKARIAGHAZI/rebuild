# ReBuild backend API

The API implements the fixed contract in [contracts.md](contracts.md). It uses real
Fabric Gateway calls; the production server has no in-memory ledger or fallback.
The `X-Demo-User` header is a **local classroom demo identity selector**. It selects
one of four already-enrolled server identities, and is not production authentication.
Fabric chaincode must enforce the certificate's `appUserId` and organization permissions.
Collection confirmation records a participant declaration, not proof of physical delivery.

## Start in WSL2

Use Ubuntu and Docker Desktop integration as described in [network.md](network.md),
with the checkout on the Linux filesystem and the runtime in [versions.md](versions.md).
Person 1 must bootstrap/start the network and run `scripts/network-enroll.sh`.
Person 2 must provide and deploy `MaterialMarketContract` before ledger requests work.
The API does not start, reset, enroll, or deploy the network itself.

```bash
cd backend
npm ci
cp .env.example .env
# Check .env points at the generated ../.local/fabric-connection.json.
npm run build
npm start
```

`npm run dev` builds then starts the API. There is no file watcher.
`npm test` compiles and runs HTTP, configuration and Gateway adapter tests.
Keep `.env`, generated credentials, connection configuration, dependencies and build
outputs out of Git. Each package has its own lockfile; there is no root workspace.

| Setting | Default | Meaning |
| --- | --- | --- |
| `FABRIC_CONNECTION_CONFIG` | required | Path to Person 1's generated JSON, relative to the process working directory or absolute |
| `HOST` | `127.0.0.1` | Bind address; retain loopback for the demo identity switcher |
| `PORT` | `3001` | Integer 1–65535 |
| `FABRIC_TIMEOUT_MS` | `15000` | Per-RPC deadline, integer 1–120000; not an overall HTTP deadline |

The file's exact schema is in [connection.example.json](../network/connection.example.json).
Startup rejects a wrong channel/chaincode/contract, missing or extra organizations/users,
wrong user/MSP mappings, malformed peer endpoints, relative or unreadable credential paths,
invalid/expired certificates, non-CA TLS trust, unsupported signing keys and mismatched
client certificate/key pairs. Paths inside the generated configuration must be absolute
and readable on the API host. Regenerate the file after moving the checkout. No certificate
or key is accepted through HTTP, and raw crypto or peer errors are never logged or returned.

Each organization has one reused TLS gRPC client. Each enrolled user has a separate
Gateway identity and signer, connected through their own organization's peer. SIGINT
and SIGTERM stop accepting requests, drain ongoing HTTP requests, then close Gateways
and gRPC clients. Shutdown is bounded at 10 seconds.

## Versions

The shared contract pins Node `22.23.5`, npm `10.9.9`, and
`@hyperledger/fabric-gateway` `1.13.0`. Backend-specific exact direct pins are
`@grpc/grpc-js` `1.14.7`, Express `5.3.0`, TypeScript `5.9.3`,
`@types/express` `5.0.6`, and `@types/node` `22.20.7`; see
[package.json](../backend/package.json) and its committed lockfile. Person 1 can
incorporate these additional package choices in the shared versions inventory.
No shared interface was changed.

The implementation follows the official [Gateway transaction flow](https://hyperledger.github.io/fabric-gateway/main/api/node/interfaces/Contract.html)
and [transaction API](https://hyperledger.github.io/fabric-gateway/main/api/node/interfaces/Transaction.html).

## HTTP interface

All `/api` application requests require one of these exact header values:

| User | Organization | Display name |
| --- | --- | --- |
| `atlas-amine` | `Org1MSP` | Atlas Construction |
| `atlas-salma` | `Org1MSP` | Atlas Construction |
| `jadida-youssef` | `Org2MSP` | Jadida Bâtiment |
| `jadida-hiba` | `Org2MSP` | Jadida Bâtiment |

Browser CORS permits `http://localhost:5173` and `http://127.0.0.1:5173`, including
`Content-Type` and `X-Demo-User`. Their OPTIONS preflights require no identity.
Unknown application routes still require identity when under `/api`.
Use `Content-Type: application/json` on POST, with an explicit `{}` for actions.
Bodies are limited to 16 KiB. Unknown business properties are rejected.

| Method/path | Chaincode operation | Success |
| --- | --- | --- |
| `GET /health` | none | 200 `{ "status": "ok" }` |
| `GET /api/me` | none | 200 `{ "data": { "userId": "atlas-amine", "orgId": "Org1MSP", "organizationName": "Atlas Construction" } }` |
| `GET /api/lots` | evaluate `ListLots` | 200 `{ "data": [MaterialLot] }` |
| `GET /api/lots/:id` | evaluate `ReadLot` | 200 `{ "data": MaterialLot }` |
| `GET /api/lots/:id/history` | evaluate `GetLotHistory` | 200 `{ "data": [LotHistoryEntry] }` |
| `POST /api/lots` | submit `CreateLot` with one JSON string argument | 201 `{ "data": MaterialLot, "transactionId": "..." }` |
| `POST /api/lots/:id/reserve` | submit `ReserveLot` | 200 same mutation envelope |
| `POST /api/lots/:id/confirm-pickup` | submit `ConfirmPickup` | 200 same mutation envelope |

`/health` reports API process readiness only. A 200 from `GET /api/lots` is the
separate real connectivity check; `/api/me` also performs no Fabric RPC.

Create input: `id`, `title`, optional `description`, `category`, `quantity`, `unit`,
`location`. IDs match `^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$`. Title/location are trimmed
and must contain 1–120 characters. Description is at most 1000 characters and defaults
to `""`. Quantity must be a positive safe JSON integer. Categories are
`tiles|wood|metal|other`; units are `box|piece|kg|m2`. Ownership and acting identity
come from the enrolled certificate, never the request body.

## Commit and retry semantics

Writes create a proposal, record its transaction ID, endorse, submit, then await
commit status. Only `successful` status permits a success response. The response
uses the endorsed snapshot and checks that `lastTxId` matches the actual committed
transaction ID. It does not re-read potentially newer state to construct the response.
Any failed ledger validation, including an MVCC race, returns `TRANSACTION_CONFLICT`.

A failed endorsement occurs before submission. Wrapped peer business prefixes map
to their agreed codes. Transport unavailability/deadlines before submission return
`FABRIC_UNAVAILABLE`. A lost submission response or failed commit-status query returns
`TRANSACTION_OUTCOME_UNKNOWN`: the transaction may already have committed. The API
never blindly resubmits. The frontend must refresh the lot and history, explain the
uncertainty, and retain the original create ID across a retry. A malformed result
after a confirmed commit returns `INTERNAL_ERROR` with instructions to check the lot.
Errors are logged as a code and transaction ID when available, without raw peer details.

All errors use `{ "error": { "code": "...", "message": "..." } }`:

| HTTP | Codes |
| --- | --- |
| 400 | `VALIDATION_ERROR` |
| 401 | `INVALID_DEMO_USER` |
| 403 | `FORBIDDEN` |
| 404 | `NOT_FOUND` |
| 409 | `ALREADY_EXISTS`, `INVALID_STATE`, `TRANSACTION_CONFLICT` |
| 503 | `FABRIC_UNAVAILABLE` |
| 504 | `TRANSACTION_OUTCOME_UNKNOWN` |
| 500 | `INTERNAL_ERROR` |

## Pasteable requests and illustrative responses

These are contract examples, **not live Fabric evidence**. Actual timestamps and
64-character transaction IDs come from Fabric. Reuse `id` only when checking an
uncertain create; generate fresh IDs for a new acceptance run.

```bash
api=http://127.0.0.1:3001
id="LOT-DEMO-$(date +%s)-$RANDOM"
curl -sS "$api/health"
curl -sS -H 'X-Demo-User: atlas-amine' "$api/api/me"
curl -sS -H 'X-Demo-User: atlas-amine' "$api/api/lots" # real connectivity
curl -sS -i -X POST "$api/api/lots" \
  -H 'X-Demo-User: atlas-amine' -H 'Content-Type: application/json' \
  -d "{\"id\":\"$id\",\"title\":\"20 unopened boxes of tiles\",\"description\":\"White tiles, unopened boxes\",\"category\":\"tiles\",\"quantity\":20,\"unit\":\"box\",\"location\":\"El Jadida\"}"
curl -sS -H 'X-Demo-User: jadida-youssef' "$api/api/lots/$id"
# Own-company reservation: 403 FORBIDDEN, unchanged state.
curl -sS -i -X POST "$api/api/lots/$id/reserve" -H 'X-Demo-User: atlas-salma' -H 'Content-Type: application/json' -d '{}'
# Successful reservation, then a repeated reservation: 409 INVALID_STATE.
curl -sS -i -X POST "$api/api/lots/$id/reserve" -H 'X-Demo-User: jadida-youssef' -H 'Content-Type: application/json' -d '{}'
curl -sS -i -X POST "$api/api/lots/$id/reserve" -H 'X-Demo-User: jadida-hiba' -H 'Content-Type: application/json' -d '{}'
# Owner confirmation: 403 FORBIDDEN. Reserving colleague: 200 HANDED_OVER.
curl -sS -i -X POST "$api/api/lots/$id/confirm-pickup" -H 'X-Demo-User: atlas-amine' -H 'Content-Type: application/json' -d '{}'
curl -sS -i -X POST "$api/api/lots/$id/confirm-pickup" -H 'X-Demo-User: jadida-hiba' -H 'Content-Type: application/json' -d '{}'
for user in atlas-amine atlas-salma jadida-youssef jadida-hiba; do
  curl -sS -H "X-Demo-User: $user" "$api/api/lots/$id"
  curl -sS -H "X-Demo-User: $user" "$api/api/lots/$id/history"
done
curl -sS -i -H 'X-Demo-User: unknown' "$api/api/lots"
```

Create response (201), using the example ID `LOT-DEMO-001`:

```json
{
  "data": {
    "docType": "materialLot",
    "id": "LOT-DEMO-001",
    "title": "20 unopened boxes of tiles",
    "description": "White tiles, unopened boxes",
    "category": "tiles",
    "quantity": 20,
    "unit": "box",
    "location": "El Jadida",
    "ownerOrg": "Org1MSP",
    "createdBy": "atlas-amine",
    "reservedByOrg": null,
    "reservedByUser": null,
    "confirmedBy": null,
    "status": "AVAILABLE",
    "createdAt": "2026-12-03T10:00:00.000Z",
    "updatedAt": "2026-12-03T10:00:00.000Z",
    "lastTxId": "<actual committed transaction ID>"
  },
  "transactionId": "<same actual committed transaction ID>"
}
```

403 response to an own-company reservation:

```json
{"error":{"code":"FORBIDDEN","message":"Your company cannot perform this action."}}
```

504 response when a submitted transaction's result cannot be established:

```json
{"error":{"code":"TRANSACTION_OUTCOME_UNKNOWN","message":"The transaction outcome is unknown. Read the lot and its history before retrying."}}
```

For Person 4, call `fetch('/api/...')` through a Vite proxy or use the explicit API
URL, pass `X-Demo-User`, and send JSON on POST. Check `response.ok` before reading
`data`; display `error.message` on failure. The returned MaterialLot preserves
null reservation fields and numeric quantity. Display mutation `transactionId` only
after the success response. Changing the demo selector changes the server identity.

## Verification and handoff

Implemented files are confined to `backend/` and this document: startup/config,
fixed identities, body validation, HTTP routes, safe errors, commit-aware Gateway
adapter, pinned package/lockfile, `.env.example`, focused tests and the live HTTP
acceptance runner. Network, chaincode and frontend ownership is unchanged.

Commands actually run on 2026-12-06:

```text
npm ci --ignore-scripts
  added 114 packages; audited 115; found 0 vulnerabilities
npm test
  TypeScript build passed; 18 tests passed, 0 failed
npm run test:integration
  1 live acceptance test skipped (RUN_FABRIC_INTEGRATION unset)
Node 22.23.5: node node_modules/typescript/bin/tsc -p tsconfig.json
  Build passed
Node 22.23.5: node --test test/*.test.mjs
  Final suite: 19 passed, 0 failed, 0 skipped
Node 22.23.5: node --test integration/*.test.mjs
  1 live acceptance test skipped; no real Fabric claims
```

Those tests use local HTTP plus injected Gateway/ledger adapters. An additional test
uses OpenSSL to generate disposable credentials and constructs/closes real Gateway
resources without making a network query; it skips explicitly if OpenSSL is absent.
These are simulated Fabric checks, not ledger evidence. Coverage includes the four user mappings,
header allowlisting, all routes/envelopes, exact arguments, JSON/field/ID validation,
CORS, all error statuses, secret-safe logging, startup rejection, pending commit
behavior, invalid commit/MVCC conflict, wrapped peer errors and uncertain outcomes.
Verification initially used Windows Node `24.21.0` and npm `11.19.0`, followed by
the final 19-test suite on Windows Node `22.23.5`. That runtime was obtained using
`npm exec --yes --package=node@22.23.5 -- node --version`, then its cached executable
was invoked directly for compilation and tests. The deployment contract remains
the pinned WSL Node/npm above. The sandbox initially prevented
Node's test-worker spawning; rerunning with the required process permissions passed.

### Real Fabric integration checks

No real ledger query or write has been verified in this environment. At inspection,
the remote `develop` tree had no `chaincode/`, this checkout had no generated
`.local/fabric-connection.json`, WSL listed only `docker-desktop`, and `docker ps`
failed because `dockerDesktopLinuxEngine` was unavailable. These dependencies block
live integration rather than indicating an API test failure.

Once Person 1's network/identities and Person 2's chaincode are available, start the
API and run this exact command from `backend/`:

```bash
RUN_FABRIC_INTEGRATION=1 API_BASE_URL=http://127.0.0.1:3001 npm run test:integration
```

Without the explicit flag, the live test reports **skipped**, never passed Fabric
verification. The opt-in runner performs two complete scenarios with fresh UUID
IDs without resetting the ledger, using all four users. It asserts create/reserve/
pickup state, real transaction IDs, unchanged state after forbidden/repeated
operations, exact three-entry histories from both organizations, invalid quantities,
missing IDs, unknown users, duplicate creation, missing lots, sorted lists and two
competing reservations with exactly one successful commit. It prints real IDs for
evidence when successful. It only retries read observations for cross-peer catch-up;
it never retries a write. Remaining handoff: run that command against Fabric and
retain its real output, then perform Person 4's integrated frontend demonstration.
