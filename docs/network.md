# ReBuild Fabric network

Run the network scripts from the repository in the Ubuntu WSL2 terminal with Docker Desktop's WSL integration enabled. The [version pins](versions.md) and [integration contract](contracts.md) define the environment and interfaces.

```bash
cd /home/ghazi/projects/ReBuild
./scripts/network-bootstrap.sh
./scripts/network-start.sh
./scripts/network-status.sh
```

Bootstrap checks the Fabric and Fabric CA archive checksums, installs the pinned Test Network revision, and pulls the four pinned images if needed. The first start uses the official Test Network to generate organization identities through the CAs, start the peers and orderer, and create the channel. Later starts reuse the existing containers and data. Status reports each required container, verifies peer history configuration, and queries the channel ledger through both peers.

The Test Network has one peer each for Org1MSP and Org2MSP and one Raft orderer. Both peers join the same `reuse-channel`. Each peer organization and the ordering organization have their own CA. The peer endpoints are `localhost:7051` and `localhost:9051`. The sample service ports are bound to loopback. Organization credentials and channel artifacts live in `.local/fabric-samples/test-network/`. Peer and orderer ledgers are bind-mounted from its `.rebuild-ledger/` directory. Both peers run with the history database enabled.

Use `./scripts/network-reset.sh` only when you want to delete the local ReBuild ledger, credentials, and channel artifacts. Type `RESET` when prompted. The next start creates a new ledger. If the first start is interrupted, inspect the reported error and generated files before deciding whether to reset.

Upstream reference: [Using the Fabric Test Network](https://hyperledger-fabric.readthedocs.io/en/release-2.5/test_network.html).

## Task 3 verification

Ubuntu WSL2 ran Fabric 2.5.16 and Fabric CA 1.5.22. Both release archives passed SHA-256 verification and Docker installed all four pinned images.

- The initial startup brought up both peers, the orderer, and three CAs. Channel creation initially failed because the wrapper had not exported `FABRIC_CFG_PATH`. After correcting the wrapper, the upstream channel step completed using the existing containers and organization identities.
- Two subsequent `./scripts/network-start.sh` runs succeeded. Both peers reported `reuse-channel`, height 3, and current block hash `sHg9LQZE5t/No9NYxTRYvrPgO1RZfEm18jFbS5FnfmI=`. All six container IDs and start times, the channel block, and the organization credential checksums matched across runs.
- Both running peers had `enableHistoryDatabase: true` and a history LevelDB directory. A business history query requires the later chaincode deployment.
- The destructive reset was not exercised. The live network remains available for the next task.

## Demo application identities

With the ReBuild network running, run this from the Ubuntu checkout:

```bash
./scripts/network-enroll.sh
```

The script registers and enrolls `atlas-amine` and `atlas-salma` with the Org1 CA and `jadida-youssef` and `jadida-hiba` with the Org2 CA. It verifies each certificate's `appUserId`, client type, signing CA, and matching private key before using it. Repeat the command to verify the same identities and reuse valid credentials. Fabric CA inserts the requested attributes into the enrollment certificate. [Fabric CA user guide](https://hyperledger-fabric-ca.readthedocs.io/en/latest/users-guide.html#attribute-based-access-control)

The generated credentials and enrollment secrets live under the corresponding organizations `users/` directory in `.local/fabric-samples/test-network/organizations/peerOrganizations/`. The generated `.local/fabric-connection.json` uses the [shared schema](contracts.md#fabric-connection-configuration) and contains absolute paths. From the repository root, set the variable in the Ubuntu terminal that will launch the backend:

```bash
export FABRIC_CONNECTION_CONFIG="$PWD/.local/fabric-connection.json"
jq '{channelName, organizations: (.organizations | map_values(.peerEndpoint)), users: (.users | map_values(.mspId))}' "$FABRIC_CONNECTION_CONFIG"
```

The enrollment run verified TLS to `localhost:7051` and `localhost:9051` using the configured peer hostnames and CA certificates. The export matched the example schema, and all ten certificate and key paths were readable under `.local/`. The JSON and private keys had mode `600`. A second run reused all four identities with identical credential and configuration checksums and modification times. Git ignored all generated paths.

## Deploy MaterialMarketContract

Once Person 2's TypeScript package and lockfile are available under `chaincode/`, run the following from the Ubuntu checkout while ReBuild is running:

```bash
./scripts/network-deploy.sh
./scripts/network-deploy.sh --status
```

The wrapper builds a temporary copy under `.local/` with `npm ci` and `npm run build`. It passes the compiled Node.js package to the official Fabric Test Network deployment command. It deploys `material-market` on `reuse-channel` as version `1.0`, sequence `1`, with `AND('Org1MSP.peer','Org2MSP.peer')` and no initialization transaction. `MaterialMarketContract` is the transaction namespace defined by Person 2's package. [Fabric chaincode lifecycle documentation](https://hyperledger-fabric.readthedocs.io/en/release-2.5/deploy_chaincode.html)

A repeat run checks the committed definition, signature policy, and each organization's approval and installed package. It skips deployment when the expected definition is already present. If the peers disagree or one organization has an approval without a commit, inspect the lifecycle state before trying again. A code upgrade requires a separate lifecycle operation.

### Task 5 verification

Bash syntax validation passed. The read-only status command queried both peers and confirmed that neither had a committed definition or a sequence 1 approval for `material-market`. Running the deploy command stopped at the missing `chaincode/` guard. The expected signature policy was encoded and decoded with the pinned Fabric CLI tooling. Its on-ledger value can be verified only after deployment.

After deployment, use `atlas-amine` to submit `MaterialMarketContract:CreateLot` for a fresh lot ID. Confirm the actual commit succeeded, then read the lot from Org1 as `atlas-amine` and from Org2 as `jadida-youssef`. Compare the returned data and transaction ID. These checks are pending Person 2's package.
