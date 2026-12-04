# Shared settings for the pinned Fabric Test Network.
project_root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)
local_dir="$project_root/.local"
samples="$local_dir/fabric-samples"
test_network="$samples/test-network"
channel=reuse-channel
fabric_version=2.5.16
ca_version=1.5.22
samples_revision=80a29f44af3af6006003e77d3f90321ce4c29009
peer_image="hyperledger/fabric-peer:$fabric_version"
orderer_image="hyperledger/fabric-orderer:$fabric_version"
ca_image="hyperledger/fabric-ca:$ca_version"
nodeenv_image=hyperledger/fabric-nodeenv:2.5.8
containers=(ca_org1 ca_org2 ca_orderer orderer.example.com peer0.org1.example.com peer0.org2.example.com)
export COMPOSE_PROJECT_NAME=rebuild-fabric

fail() {
    printf '%s\n' "$*" >&2
    exit 1
}

require_bootstrap() {
    [[ -x "$samples/bin/peer" && -f "$samples/.rebuild-bootstrap" ]] \
        || fail "Run scripts/network-bootstrap.sh first."
}

compose_network() {
    DOCKER_SOCK="${DOCKER_HOST#unix://}" docker compose \
        -f "$test_network/compose/compose-test-net.yaml" \
        -f "$test_network/compose/docker/docker-compose-test-net.yaml" \
        -f "$test_network/compose/compose-ca.yaml" "$@"
}

check_docker() {
    export DOCKER_HOST="${DOCKER_HOST:-unix:///var/run/docker.sock}"
    [[ "$DOCKER_HOST" == unix://* && -S "${DOCKER_HOST#unix://}" ]] \
        || fail "Enable Docker Desktop integration for this WSL distro and use its Linux Docker socket."
    [[ $(docker info --format '{{.OSType}}') == linux ]] \
        || fail "Start Docker Desktop in Linux container mode."
}
