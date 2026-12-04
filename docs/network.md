# ReBuild Fabric network

This runbook sets up the two-organization classroom network on one machine. Use the [shared contract](contracts.md) for integration details and the [version reference](versions.md) for the full set of pins and official sources.

## Prerequisites

- On Windows 11, use Ubuntu 24.04 on WSL2. In PowerShell, run `wsl --list --verbose` and check that Ubuntu shows version `2`. In Docker Desktop, use Linux containers and enable Ubuntu under **Settings → Resources → WSL Integration**.
- Keep the checkout on the Ubuntu Linux filesystem, for example `~/projects/ReBuild`. Run the commands below in the Ubuntu terminal from the repository root. The current bootstrap uses Linux x86-64 release archives.
- Install any missing tools in Ubuntu. Bash runs the scripts, Git and curl fetch upstream releases, tar and SHA-256 tools extract and verify them, OpenSSL checks certificates and TLS, and jq reads Fabric and connection JSON. The scripts use standard Ubuntu utilities including `flock` and `timeout`.
- Use Linux Node.js `22.23.5` with bundled npm `10.9.9` for the TypeScript build and teammate packages. The [official Linux archive and checksums](https://nodejs.org/dist/v22.23.5/) are listed alongside the other project versions in [docs/versions.md](versions.md).

Use these commands to check a new machine:

```bash
uname -sm
command -v bash git curl tar gzip sha256sum openssl jq flock timeout docker node npm
docker info --format '{{.ServerVersion}} {{.OSType}}'
docker compose version
node --version
npm --version
```

Docker should report `linux`. The verified Windows setup used Ubuntu 24.04.5, Docker Engine `29.10.1` and Compose `v5.8.1`. The operator confirmed `docker run --rm hello-world` from Ubuntu.

| Component | Pin |
| --- | --- |
| Fabric CLI, peers and orderer | `2.5.16` LTS |
| Fabric CA CLI and servers | `1.5.22` |
| Official `fabric-samples` revision | `80a29f44af3af6006003e77d3f90321ce4c29009` |
| Linux Node.js and npm | `22.23.5` LTS and `10.9.9` |
| Chaincode runtime image | `hyperledger/fabric-nodeenv:2.5.8` |
| Chaincode packages and backend SDK | `fabric-contract-api` and `fabric-shim` `2.5.8`, `@hyperledger/fabric-gateway` `1.13.0` |

## Start and inspect the network

Use a checkout that includes the network scripts and their shared settings in [network/fabric.sh](../network/fabric.sh). From the Ubuntu repository root, run:

```bash
./scripts/network-bootstrap.sh
./scripts/network-start.sh
./scripts/network-status.sh
./scripts/network-enroll.sh
```

- **Bootstrap** downloads the pinned official Test Network and verifies the Fabric and Fabric CA archives before extracting them. It pulls the four pinned Docker images as needed.
- **Start** brings up the CAs, enrolls the infrastructure identities, starts the peers and Raft orderer, and creates and joins `reuse-channel`. Repeat startup uses the existing containers, credentials and ledger.
- **Status** reports the six ReBuild containers, queries the channel through both peers, and checks each peer's history setting. To list only ReBuild containers in Docker, run `docker ps --filter label=com.docker.compose.project=rebuild-fabric`.
- **Enroll** provisions the four application identities, verifies their certificates, and generates the backend connection file. A repeat run reuses valid credentials.

The scripts use the [official Fabric Test Network](https://hyperledger-fabric.readthedocs.io/en/release-2.5/test_network.html). Runtime files are in `.local/fabric-samples/test-network/`. The peer and orderer ledger directories are under `.rebuild-ledger/` inside that directory.

### Reset local demo data

Run `./scripts/network-reset.sh` only when you want a fresh ledger. Type `RESET` at the prompt to delete the ReBuild ledger, local credentials, channel files, and connection JSON. Then run startup and enrollment again. If initial setup stops partway through, inspect the reported error before deciding whether to reset.

## How the network works

| Organization | Peer and local endpoint | Application users |
| --- | --- | --- |
| Atlas Construction (`Org1MSP`) | `peer0.org1.example.com` at `localhost:7051` | `atlas-amine`, `atlas-salma` |
| Jadida Bâtiment (`Org2MSP`) | `peer0.org2.example.com` at `localhost:9051` | `jadida-youssef`, `jadida-hiba` |

Each peer stores a copy of the `reuse-channel` ledger and validates its transactions. The single Raft orderer sequences submitted transactions into blocks and distributes them to the peers. There is one CA for each peer organization and one for the ordering organization. CAs issue certificates. Each Membership Service Provider (MSP) defines which certificates and roles Fabric trusts for that organization.

The deployment policy `AND('Org1MSP.peer','Org2MSP.peer')` requires a peer endorsement from each organization for a business write. The smart contract defines who can publish, reserve and confirm collection. The ledger records the participants' declarations about collection.

## Backend handoff

Run `./scripts/network-enroll.sh` on the same machine and Ubuntu distro where the backend will run. It registers each user through their organization's CA, enrolls them as a client, and verifies that the certificate contains the exact `appUserId` and matches the private key. The credentials and enrollment secrets stay in the organizations' `users/` directories under `.local/`. [Fabric CA attribute documentation](https://hyperledger-fabric-ca.readthedocs.io/en/latest/users-guide.html#attribute-based-access-control)

From the repository root, set the variable in the Ubuntu shell that will launch the backend:

```bash
export FABRIC_CONNECTION_CONFIG="$PWD/.local/fabric-connection.json"
jq '{channelName, organizations: (.organizations | map_values(.peerEndpoint)), users: (.users | map_values(.mspId))}' "$FABRIC_CONNECTION_CONFIG"
```

The connection file contains absolute TLS certificate, enrollment certificate, and private key paths. Generate it separately on each machine. The backend selects an enrolled identity using `X-Demo-User` and keeps credential material server-side. Use the [connection schema](contracts.md#fabric-connection-configuration) and the [placeholder example](../network/connection.example.json) as the integration reference.

## Deploy the chaincode when it arrives

When Person 2's `chaincode/` directory contains the TypeScript package, including `package.json` and `package-lock.json`, run:

```bash
./scripts/network-deploy.sh
./scripts/network-deploy.sh --status
```

The wrapper builds a temporary copy under `.local/` with `npm ci` and `npm run build`, then deploys the compiled package using the official Test Network. It targets `material-market`, version `1.0`, sequence `1`, on `reuse-channel`, with the two-peer endorsement policy and no initialization transaction. Person 2's package defines the `MaterialMarketContract` namespace. A repeat run checks the existing definition, approvals, policy and installed packages before skipping deployment. A code upgrade requires a separate lifecycle operation. [Fabric chaincode lifecycle documentation](https://hyperledger-fabric.readthedocs.io/en/release-2.5/deploy_chaincode.html)

## Verified on the project machine

| Check | Observed result |
| --- | --- |
| Shared contract | The connection example parsed and matched the brief. Git ignored generated credentials and artifacts while leaving the source documents and example visible. |
| Bootstrap | Both Fabric archives passed SHA-256 checks. The pinned binaries, samples revision, and all four Docker images were installed. |
| Startup and preservation | Two successful startup runs after channel creation showed both peers at height `3`, with the same current block hash `sHg9LQZE5t/No9NYxTRYvrPgO1RZfEm18jFbS5FnfmI=`. All six container IDs and start times, the channel block, and organization credential checksums matched across those runs. |
| Peer history | Both peers had history enabled and a history LevelDB directory. |
| Enrollment and export | All four certificates had the correct `appUserId`, CA and matching key. TLS worked at both peer endpoints, and all ten exported credential paths were readable under `.local/`. Git ignored the generated paths. A second enrollment left all credential and configuration checksums and modification times unchanged. |
| Deployment wrapper | Bash syntax validation passed. Both peers reported no `material-market` commit or sequence 1 approval. The deployment command stopped at the missing-source guard. The expected signature policy round-tripped through pinned Fabric tooling. |

The first startup reached channel creation before it hit a missing `FABRIC_CFG_PATH` export. The wrapper was corrected, and the upstream channel step completed using the running containers and existing credentials. The destructive reset has not been exercised.

## Pending integration

1. Deploy Person 2's package. Verify both approvals, installed packages, the committed definition, and the endorsement policy on the channel.
2. Submit `MaterialMarketContract:CreateLot` as `atlas-amine` with a fresh lot ID. Confirm a valid commit, read the lot through both organizations as `atlas-amine` and `jadida-youssef`, and compare the payloads and transaction ID. Check lot history through both peers.
3. Once the backend and frontend are integrated, run the [shared acceptance scenario](contracts.md#shared-acceptance-scenario), including the reservation, pickup and competing-reservation checks.
