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
