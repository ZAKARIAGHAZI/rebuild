# ReBuild shared integration contract

## Shared project brief — identical in all four prompts

You are implementing one part of a four-person academic Hyperledger Fabric project. Read the entire prompt, inspect the existing repository and applicable AGENTS.md files, then implement your assigned component. Work through runnable code and meaningful verification. Treat other teammates' files as existing integrations. Coordinate through the fixed contract below.

### Product and purpose

Working title: ReBuild.
French academic title: Plateforme de réservation et de traçabilité des surplus de matériaux de chantier entre entreprises avec Hyperledger Fabric.

Two construction companies exchange leftover construction materials. A company publishes an available lot, another company reserves the whole lot, then the reserving company confirms physical collection. Both companies can consult the same status and recorded history. Each company can publish and reserve.

Fabric provides a shared transaction record governed by both companies, with rules enforced by chaincode. The application records participants' declarations about collection. Explain this accurately in the presentation. The first release supports whole-lot reservations and collection confirmation. Keep that scope small enough for a working classroom demonstration.

The assignment requires an operational Fabric network with at least two organizations and one channel, project-specific data and chaincode, create/read/update business operations, a real client application, a transaction visible through both organizations, complete source and startup instructions, a design document, documented test evidence, and a 10-minute demonstration.

### Fixed architecture and ownership

- One shared repository, four branches: feature/network, feature/chaincode, feature/backend, feature/frontend.
- Person 1 owns network/, scripts/network-*.sh, docs/network.md, .gitignore, and the shared docs/contracts.md plus docs/versions.md.
- Person 2 owns chaincode/ and docs/chaincode.md.
- Person 3 owns backend/ and docs/api.md.
- Person 4 owns frontend/, scripts/demo.*, README.md, docs/design.md, docs/demo.md, and docs/evidence/.
- Each Node package has its own package.json and lockfile. Use direct package commands and avoid a new root workspace manifest.
- Shared-contract changes must be recorded in docs/contracts.md and propagated to every affected component. Explain any required deviation before changing the interface.
- Merge the network scaffold and shared contract first, then chaincode and backend, then the frontend and integrated demo. Components may be developed concurrently using the contract, but the final result must be verified together.
- One developer machine can host the local demonstration in Docker. All four students use the same repository and reproducible setup. Windows instructions use WSL2 with Docker integration and commands executed inside WSL.

Stack: Hyperledger Fabric Test Network, TypeScript chaincode using fabric-contract-api and fabric-shim, Node.js/TypeScript Express API using @hyperledger/fabric-gateway, React/TypeScript with Vite frontend. Backend listens on 127.0.0.1:3001 and frontend on port 5173. Node dependencies and Fabric images/binaries must use explicit compatible versions recorded by Person 1 in docs/versions.md. Consult official documentation when resolving those versions, commit lockfiles, and share the selection across teammates.

Network constants:
- Channel: reuse-channel
- Chaincode name: material-market
- Contract name: MaterialMarketContract
- Organizations: Org1MSP and Org2MSP
- Org1 company display name: Atlas Construction
- Org2 company display name: Jadida Bâtiment
- Base network: official fabric-samples/test-network with two peers, one ordering service, organization CAs and one channel.
- Endorsement policy for business writes: AND('Org1MSP.peer','Org2MSP.peer').
- Enable and verify peer history support.
- Store local generated network material under an ignored location such as .local/. Document paths. Private keys, generated certificates, build outputs and node_modules stay out of commits.

### Demo users and permissions

Provision four enrolled client identities through Fabric CA:
- atlas-amine and atlas-salma belong to Org1MSP.
- jadida-youssef and jadida-hiba belong to Org2MSP.
- Give each client an enrolled certificate attribute appUserId equal to its fixed user ID.

The backend uses X-Demo-User to select one of these four server-side identity mappings. This is explicitly a local classroom demo identity switcher. The chaincode derives the organization from the authenticated Fabric identity and the appUserId from the certificate attribute. Validate both the recognized MSP and the allowed user/MSP mapping. Business requests cannot supply their own owner organization or acting user.

Any enrolled demo user may list/read lots and read their histories. Any user may create a lot for their own company. A user from the other organization may reserve an AVAILABLE lot. A user from the organization that reserved it may confirm collection. These are organization-level permissions, so a colleague in the same company may complete the handoff.

### Exact data and chaincode contract

Use this JSON shape for every returned MaterialLot:
```json
{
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
  "lastTxId": "<actual Fabric transaction ID>"
}
```

Fixed values:
- category: tiles | wood | metal | other
- unit: box | piece | kg | m2
- status: AVAILABLE | RESERVED | HANDED_OVER
- ID: 1–64 characters matching ^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$.
- title: trimmed string, 1–120 characters.
- description: string, maximum 1000 characters.
- location: trimmed string, 1–120 characters.
- quantity: positive safe integer.
- Optional description defaults to an empty string. Reject extra business input properties.

Implement these exact public chaincode methods:
1. CreateLot(ctx, inputJson) -> JSON string containing MaterialLot.
   inputJson contains id, title, description?, category, quantity, unit, location.
2. ListLots(ctx) -> JSON string containing MaterialLot[], sorted by id.
3. ReadLot(ctx, id) -> JSON string containing MaterialLot.
4. ReserveLot(ctx, id) -> JSON string containing the updated MaterialLot.
5. ConfirmPickup(ctx, id) -> JSON string containing the updated MaterialLot.
6. GetLotHistory(ctx, id) -> JSON string containing LotHistoryEntry[] in chronological ledger order.

LotHistoryEntry:
{ "txId": "string", "timestamp": "ISO UTC string", "isDelete": false, "value": <MaterialLot> }

Use ledger keys lot:<id> and bounded key-range reads for ListLots. Keep document serialization and ordering deterministic. Derive timestamps from ctx.stub.getTxTimestamp(), transaction IDs from ctx.stub.getTxID(), and user/organization from ctx.clientIdentity. Business time comes from the transaction proposal timestamp and is an audit field.

State transitions:
- CreateLot sets AVAILABLE with reservation/confirmation fields null.
- ReserveLot sets RESERVED and records reservedByOrg and reservedByUser.
- ConfirmPickup sets HANDED_OVER and confirmedBy.
- Each successful mutation preserves createdAt and updates updatedAt/lastTxId.
- Preserve the lot quantity through every transition.

Retry and concurrency behavior:
- A duplicate CreateLot ID returns ALREADY_EXISTS.
- A reservation against a non-AVAILABLE lot returns INVALID_STATE.
- Pickup confirmation against a non-RESERVED lot returns INVALID_STATE.
- Read/write the lot key inside the same transaction so competing reservations are covered by Fabric MVCC validation.
- The backend waits for commit validation before returning success. Surface invalidated transactions as conflicts.
- After an uncertain write outcome, the UI refreshes the lot and explains that status must be checked before retrying.
- The frontend generates the lot ID once per form submission attempt and retains it across a retry.
- Store the successful response snapshot and commit transaction ID consistently.

Business errors must begin with one of these machine-readable prefixes:
VALIDATION_ERROR, FORBIDDEN, NOT_FOUND, ALREADY_EXISTS, INVALID_STATE.
Use a concise human-readable message after the prefix. Preserve enough error information for backend mapping.

### Exact HTTP contract

API prefix: /api. Successful content type: application/json.
Every /api route requires a valid X-Demo-User header.
GET /health requires no identity and returns { "status": "ok" } when the API process is ready. It is process health only. Real Fabric connectivity is checked through a ledger query.

Routes:
- GET /api/me -> 200 { "data": { "userId": "...", "orgId": "Org1MSP|Org2MSP", "organizationName": "..." } }
- GET /api/lots -> 200 { "data": MaterialLot[] }
- GET /api/lots/:id -> 200 { "data": MaterialLot }
- GET /api/lots/:id/history -> 200 { "data": LotHistoryEntry[] }
- POST /api/lots with the CreateLot input object -> 201 { "data": MaterialLot, "transactionId": "actual committed tx ID" }
- POST /api/lots/:id/reserve with {} -> 200 { "data": MaterialLot, "transactionId": "actual committed tx ID" }
- POST /api/lots/:id/confirm-pickup with {} -> 200 { "data": MaterialLot, "transactionId": "actual committed tx ID" }

Error envelope:
{ "error": { "code": "MACHINE_CODE", "message": "Human-readable explanation" } }

HTTP mappings:
400 VALIDATION_ERROR
401 INVALID_DEMO_USER for a missing or unknown demo identity
403 FORBIDDEN
404 NOT_FOUND
409 ALREADY_EXISTS, INVALID_STATE, or TRANSACTION_CONFLICT
503 FABRIC_UNAVAILABLE
504 TRANSACTION_OUTCOME_UNKNOWN
500 INTERNAL_ERROR

A submit/commit timeout after submission may mean the transaction committed. Report that uncertainty accurately and let clients read the lot again. A failed validation must never be reported as a successful trade.
Use the header only to select an allowlisted, already-enrolled server identity. Derive company display from the fixed mappings. Permit the local frontend origin through CORS, including X-Demo-User. Keep certificates and private keys server-side.

### Shared acceptance scenario

1. Start the network, deploy chaincode, start API, start frontend.
2. Select atlas-amine and create LOT-DEMO-001 for 20 boxes of tiles.
3. Read the lot as jadida-youssef and confirm matching data.
4. Attempt reservation as atlas-salma. Expect FORBIDDEN and an unchanged lot.
5. Reserve as jadida-youssef. Expect RESERVED and a committed transaction ID.
6. Attempt another reservation as jadida-hiba. Expect INVALID_STATE and unchanged reservation.
7. Attempt pickup confirmation as atlas-amine. Expect FORBIDDEN.
8. Confirm pickup as jadida-hiba. Expect HANDED_OVER.
9. Read the final lot and its history as users from both organizations. Both see the same lot and the three successful state changes.
10. On a fresh additional lot, submit competing reservations. Exactly one reservation commits. The other receives a conflict or an INVALID_STATE rejection, depending on timing.
11. Verify invalid quantities, missing IDs, duplicate creation, and an unknown demo user.
12. Repeat the smoke scenario with fresh IDs without resetting the ledger.

Each teammate must report implemented files, actual commands run, passing checks, unresolved dependencies, and any unverified behavior. Record real outputs for evidence. Mark scaffold-only or simulated checks explicitly. For unavailable components, finish independent work and provide the exact integration check that remains.

## Fabric connection configuration

Set `FABRIC_CONNECTION_CONFIG` to the path of the generated `.local/fabric-connection.json` file when launching the backend. Generate the file for the machine running the backend. Record the actual bound peer endpoints and verify that each absolute certificate or private key path exists there. Keep the generated file and enrolled credentials under the ignored local directory.

The versioned [connection example](../network/connection.example.json) defines the exact keys and fixed mappings. Its path values are placeholders.

```json
{
  "channelName": "reuse-channel",
  "chaincodeName": "material-market",
  "contractName": "MaterialMarketContract",
  "organizations": {
    "Org1MSP": {
      "peerEndpoint": "localhost:7051",
      "peerHostAlias": "peer0.org1.example.com",
      "tlsCaCertPath": "<absolute path>"
    },
    "Org2MSP": {
      "peerEndpoint": "localhost:9051",
      "peerHostAlias": "peer0.org2.example.com",
      "tlsCaCertPath": "<absolute path>"
    }
  },
  "users": {
    "atlas-amine": {
      "mspId": "Org1MSP",
      "certificatePath": "<absolute path>",
      "privateKeyPath": "<absolute path>"
    },
    "atlas-salma": {
      "mspId": "Org1MSP",
      "certificatePath": "<absolute path>",
      "privateKeyPath": "<absolute path>"
    },
    "jadida-youssef": {
      "mspId": "Org2MSP",
      "certificatePath": "<absolute path>",
      "privateKeyPath": "<absolute path>"
    },
    "jadida-hiba": {
      "mspId": "Org2MSP",
      "certificatePath": "<absolute path>",
      "privateKeyPath": "<absolute path>"
    }
  }
}
```
