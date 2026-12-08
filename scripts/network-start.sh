#!/usr/bin/env bash
set -euo pipefail
source "$(dirname -- "$0")/../network/fabric.sh"

require_bootstrap
check_docker
cd "$test_network"
export CONTAINER_CLI=docker CONTAINER_CLI_COMPOSE='docker compose'
export PATH="$samples/bin:$PATH"
unset OVERRIDE_ORG
export TEST_NETWORK_HOME="$test_network"
export FABRIC_CFG_PATH="$test_network/configtx"

if [[ -f .rebuild-ready ]]; then
    # Start the existing services without recreating containers or joining again.
    [[ -f "channel-artifacts/$channel.block" && -d organizations/peerOrganizations \
        && -d organizations/ordererOrganizations && -d .rebuild-ledger ]] \
        || fail "Existing network files are incomplete. Inspect $test_network before proceeding."
    compose_network up -d --no-recreate
else
    [[ ! -e .rebuild-initializing && ! -e organizations/peerOrganizations \
        && ! -e organizations/ordererOrganizations && ! -e .rebuild-ledger \
        && ! -e channel-artifacts ]] \
        || fail "An incomplete setup exists. Inspect $test_network before considering an explicit reset."
    for container in "${containers[@]}"; do
        if docker container inspect "$container" >/dev/null 2>&1; then
            fail "Container $container already exists. Inspect it before starting ReBuild."
        fi
    done
    (set -o noclobber; : > .rebuild-initializing) \
        || fail "Another startup is already initializing ReBuild."
    # Keep the upstream first-time CA enrollment and channel setup routines.
    # A timeout bounds the upstream wait for the CA certificate.
    timeout 180s ./network.sh up -ca -s goleveldb
    ./scripts/createChannel.sh "$channel" 2 10 false 0
    "$project_root/scripts/network-status.sh"
    mv -- .rebuild-initializing .rebuild-ready
    exit 0
fi

"$project_root/scripts/network-status.sh"
