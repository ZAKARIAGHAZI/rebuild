#!/usr/bin/env bash
set -euo pipefail
source "$(dirname -- "$0")/../network/fabric.sh"

require_bootstrap
check_docker
for container in "${containers[@]}"; do
    details=$(docker container inspect --format \
        '{{index .Config.Labels "com.docker.compose.project"}} {{.State.Status}} {{.Config.Image}}' "$container")
    [[ "$details" == "$COMPOSE_PROJECT_NAME running "* ]] || fail "$container: $details"
    printf '%s %s\n' "$container" "$details"
done

export FABRIC_CFG_PATH="$samples/config" CORE_PEER_TLS_ENABLED=true
for org in 1 2; do
    domain="org$org.example.com"
    peer="peer0.$domain"
    port=7051
    [[ "$org" == 1 ]] || port=9051
    export CORE_PEER_LOCALMSPID="Org${org}MSP" CORE_PEER_ADDRESS="localhost:$port"
    export CORE_PEER_MSPCONFIGPATH="$test_network/organizations/peerOrganizations/$domain/users/Admin@$domain/msp"
    export CORE_PEER_TLS_ROOTCERT_FILE="$test_network/organizations/peerOrganizations/$domain/tlsca/tlsca.$domain-cert.pem"

    history=$(docker exec "$peer" grep -E '^[[:space:]]*enableHistoryDatabase: true[[:space:]]*$' \
        /etc/hyperledger/peercfg/core.yaml)
    [[ -n "$history" ]] || fail "History is disabled on $peer."
    info=$("$samples/bin/peer" channel getinfo -c "$channel")
    block_info=${info#*Blockchain info: }
    printf '%s joined %s, history enabled. %s\n' "$peer" "$channel" "$block_info"
done
