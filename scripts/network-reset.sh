#!/usr/bin/env bash
set -euo pipefail
source "$(dirname -- "$0")/../network/fabric.sh"

require_bootstrap
check_docker
printf 'This deletes the ReBuild ledger, local credentials, and generated channel files.\n'
read -r -p 'Type RESET to continue: ' confirmation
[[ "$confirmation" == RESET ]] || fail "Reset cancelled."

# Scope cleanup to this Compose project and the generated directories in its checkout.
compose_network down --volumes
docker run --rm --network none --entrypoint sh \
    --mount "type=bind,source=$test_network,target=/test-network" "$peer_image" -c '
        set -e
        cd /test-network
        rm -rf -- .rebuild-ledger channel-artifacts organizations/peerOrganizations \
            organizations/ordererOrganizations log.txt
        # Keep the CA configuration templates from the upstream checkout.
        for ca in org1 org2 ordererOrg; do
            find "organizations/fabric-ca/$ca" -mindepth 1 -maxdepth 1 \
                ! -name fabric-ca-server-config.yaml -exec rm -rf -- {} +
        done
    '
rm -f -- "$test_network/.rebuild-ready" "$test_network/.rebuild-initializing" \
    "$local_dir/fabric-connection.json"
printf 'ReBuild local network reset. Run scripts/network-start.sh to create a fresh ledger.\n'
