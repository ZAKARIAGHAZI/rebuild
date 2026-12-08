# ReBuild chaincode

`MaterialMarketContract` manages whole-lot trades on `reuse-channel` under the chaincode name `material-market`. Both organizations can publish and reserve lots. Pickup confirmation records the reserving company's declaration that it collected the lot. The network deploys the contract with `AND('Org1MSP.peer','Org2MSP.peer')` endorsement. [Shared contract](contracts.md) · [Network deployment](network.md)

## Model and validation

Each lot is stored as JSON at `lot:<id>`. The create input accepts only `id`, `title`, optional `description`, `category`, `quantity`, `unit` and `location`.

| Field | Constraint or source |
| --- | --- |
| `docType` | Always `materialLot`. |
| `id` | 1–64 ASCII characters matching `^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$`. |
| `title`, `location` | Each is trimmed and must contain 1–120 characters after trimming. |
| `description` | Up to 1000 characters, preserves whitespace and defaults to `""` when omitted. |
| `category` | `tiles`, `wood`, `metal` or `other`. |
| `quantity` | Positive safe JSON integer. Its value is preserved through the trade. |
| `unit` | `box`, `piece`, `kg` or `m2`. |
| `ownerOrg`, `createdBy` | Creator's authenticated MSP ID and certificate `appUserId`. |
| `reservedByOrg`, `reservedByUser` | Initially `null`. Set from the reserving caller's MSP ID and `appUserId`. |
| `confirmedBy` | Initially `null`. Set to the confirming caller's `appUserId`. |
| `status` | `AVAILABLE`, `RESERVED` or `HANDED_OVER`. |
| `createdAt`, `updatedAt` | ISO UTC proposal times with milliseconds. `createdAt` is fixed at creation and `updatedAt` records the current mutation. |
| `lastTxId` | Fabric transaction ID of the last mutation. |

## Transactions and permissions

All six transactions check both the certificate attribute and the authenticated MSP. `atlas-amine` and `atlas-salma` belong to `Org1MSP`. `jadida-youssef` and `jadida-hiba` belong to `Org2MSP`. Each transaction returns a JSON string. Call the methods on the `MaterialMarketContract` namespace.

| Transaction | Result and rule |
| --- | --- |
| `CreateLot(inputJson)` | Stores one lot in `AVAILABLE` with null reservation and confirmation fields. The caller's company owns the lot. |
| `ListLots()` | Returns a JSON array sorted by ID in lexical order. Both organizations can list lots. |
| `ReadLot(id)` | Returns one lot. Both organizations can read it. |
| `ReserveLot(id)` | Moves `AVAILABLE` to `RESERVED`. The caller must belong to the other company. |
| `ConfirmPickup(id)` | Moves `RESERVED` to `HANDED_OVER`. Any enrolled user at the reserving company can confirm, including a colleague of the original reserver. |
| `GetLotHistory(id)` | Returns both organizations the same array of `{ txId, timestamp, isDelete: false, value }` records. Each value is the full snapshot from that transaction. |

List queries use the bounded range from `lot:` inclusive to `lot;` exclusive. History reverses Fabric 2.5's newest-first result to return creation through the latest committed change. The order reflects ledger position. Proposal timestamps are audit fields and can arrive out of order. [Fabric history ordering](https://pkg.go.dev/github.com/hyperledger/fabric-chaincode-go/v2/shim#ChaincodeStubInterface)

Both transition transactions read and write the same lot key. If two proposals reserve the same version, Fabric's MVCC validation allows at most one commit. A proposal evaluated after the first reservation commits fails with `INVALID_STATE`. The backend waits for commit validation and maps a failed commit to `TRANSACTION_CONFLICT`. [Shared retry contract](contracts.md#retry-and-concurrency-behavior)

| Error prefix | Cause |
| --- | --- |
| `VALIDATION_ERROR` | Invalid argument count, ID, JSON, input property or field value. |
| `FORBIDDEN` | Unrecognized or mismatched certificate identity, self-reservation of an available lot, or pickup confirmation by another company while the lot is reserved. |
| `NOT_FOUND` | The lot does not exist. |
| `ALREADY_EXISTS` | The create ID is already in use. |
| `INVALID_STATE` | Reservation of a non-available lot or confirmation of a non-reserved lot. |

## Build and deploy

Use the team's Node `22.23.5`, npm `10.9.9`, and Fabric Node packages `2.5.8`. This package uses TypeScript `5.9.3` and `@types/node` `22.20.7`, matching the backend's tooling. `npm run build` creates `chaincode/dist/index.js`. The package exports the contract through `contracts` and `npm start` launches `fabric-chaincode-node start`. [Shared versions](versions.md)

From the repository root, install and test the package.

```bash
npm --prefix chaincode ci
npm --prefix chaincode test
```

Start and deploy using the network team's scripts. The checkout currently records the scripts without execute permissions. `network-start.sh` invokes `network-status.sh` directly, so enable that file locally before starting.

```bash
chmod u+x scripts/network-status.sh
bash scripts/network-bootstrap.sh
bash scripts/network-start.sh
bash scripts/network-enroll.sh
bash scripts/network-deploy.sh
bash scripts/network-deploy.sh --status
```

The deployment wrapper builds a temporary copy, packages the compiled Node entry point and commits version `1.0` at sequence `1`. After editing code, rerun the build and unit tests. If a definition is already committed, package the rebuilt `package.json`, `package-lock.json` and `dist/`, then use the pinned Test Network's `network.sh deployCC` with `-c reuse-channel -ccn material-market -ccp <compiled-package-directory> -ccl javascript -ccv 1.1 -ccs 2 -ccep "AND('Org1MSP.peer','Org2MSP.peer')"` for the first upgrade. Apply the next sequence and a new version for later upgrades. Preserve the endorsement policy and existing ledger. [Network lifecycle notes](network.md) · [Fabric upgrade procedure](https://hyperledger-fabric.readthedocs.io/en/release-2.5/deploy_chaincode.html#upgrade-the-smart-contract)

## API example

Start the backend with the generated `.local/fabric-connection.json`. The backend and its setup guide are on `feature/backend` until that work is merged. Use a fresh `id` for each demo and keep that same ID when checking the outcome of an uncertain create.

```bash
api=http://127.0.0.1:3001
id="LOT-DEMO-$(date +%s)-$RANDOM"
curl -fsS "$api/api/lots" -H 'X-Demo-User: atlas-amine' \
  -H 'Content-Type: application/json' \
  --data "{\"id\":\"$id\",\"title\":\"20 unopened boxes of tiles\",\"description\":\"White tiles, unopened boxes\",\"category\":\"tiles\",\"quantity\":20,\"unit\":\"box\",\"location\":\"El Jadida\"}"
curl -fsS "$api/api/lots/$id/reserve" -H 'X-Demo-User: jadida-youssef' \
  -H 'Content-Type: application/json' --data '{}'
curl -fsS "$api/api/lots/$id/confirm-pickup" -H 'X-Demo-User: jadida-hiba' \
  -H 'Content-Type: application/json' --data '{}'
for user in atlas-amine jadida-youssef; do
  curl -fsS "$api/api/lots/$id/history" -H "X-Demo-User: $user"
done
```

## Verification

Local checks on Node `22.23.5` and npm `10.9.9` used `npm ci`, `npm test` and `node --test --experimental-test-isolation=none test/*.test.cjs` from `chaincode/`. TypeScript compiled and 13 unit tests passed. The tests cover both directions of trade, forbidden actions, invalid data and identities, duplicate and missing IDs, reservation and confirmation retries, deterministic serialization, and iterator closure and history order. These tests use simulated ledger state.

A temporary deployment package installed with `npm ci --omit=dev` and listed all six transactions with `fabric-chaincode-node metadata generate`. A local smoke check used the real SDK dispatcher and a disposable certificate to verify attribute parsing, raw JSON responses, and `VALIDATION_ERROR` and `FORBIDDEN` responses with a simulated peer.

Live Fabric deployment and MVCC remain unverified in this workspace. The bootstrap reported `Missing prerequisite: jq`, and the session could not access the Docker socket. Once the network and API are running, use `backend/integration/acceptance.test.mjs` from the backend branch to exercise all four enrolled identities, compare histories through both organizations, and verify that exactly one competing reservation commits. The suite runs the scenario twice with fresh IDs and preserves the ledger.

```bash
RUN_FABRIC_INTEGRATION=1 API_BASE_URL=http://127.0.0.1:3001 npm --prefix backend run test:integration
```
