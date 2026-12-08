#!/usr/bin/env bash
set -euo pipefail
source "$(dirname -- "$0")/../network/fabric.sh"

for tool in git curl sha256sum tar docker jq; do
    command -v "$tool" >/dev/null || fail "Missing prerequisite: $tool"
done
check_docker
docker compose version
[[ $(uname -sm) == 'Linux x86_64' ]] || fail "This bootstrap uses the pinned Linux AMD64 binary archives."
mkdir -p -- "$local_dir"

if [[ ! -e "$samples" ]]; then
    staging=$(mktemp -d "$local_dir/bootstrap.XXXXXX")
    trap 'rm -rf -- "$staging"' EXIT
    git init -q "$staging/samples"
    git -C "$staging/samples" fetch -q --depth 1 \
        https://github.com/hyperledger/fabric-samples.git "$samples_revision"
    git -C "$staging/samples" checkout -q --detach FETCH_HEAD

    install_archive() {
        local repo=$1 version=$2 checksum=$3 archive
        archive="$staging/hyperledger-$repo-linux-amd64-$version.tar.gz"
        curl --fail --silent --show-error --location --retry 2 --connect-timeout 15 --max-time 300 \
            "https://github.com/hyperledger/$repo/releases/download/v$version/${archive##*/}" \
            -o "$archive"
        printf '%s  %s\n' "$checksum" "$archive" | sha256sum -c -
        tar -xzf "$archive" -C "$staging/samples"
    }
    install_archive fabric "$fabric_version" 18c91e7f2f11b601e6622cc70454d568af897707ee9adf111e9fa91a233881bf
    install_archive fabric-ca "$ca_version" 7f52ab98481ac0e4bfcf5b5aabfb403fa692ee100ae3b2ca3bf3f2152851573d

    # The pinned upstream scripts and Compose files use floating image tags.
    cd "$staging/samples/test-network"
    sed -i \
        -e "s|hyperledger/fabric-peer:latest|$peer_image|g" \
        -e "s|hyperledger/fabric-orderer:latest|$orderer_image|g" \
        -e "s|hyperledger/fabric-ca:latest|$ca_image|g" \
        network.sh compose/compose-test-net.yaml compose/compose-ca.yaml \
        compose/docker/docker-compose-test-net.yaml
    sed -i 's/\bfabric_test\b/rebuild_fabric_test/g' compose/compose-test-net.yaml \
        compose/compose-ca.yaml compose/docker/docker-compose-test-net.yaml
    sed -i -E 's/^([[:space:]]*- "?)([0-9]+:[0-9]+)("?)$/\1127.0.0.1:\2\3/' \
        compose/compose-test-net.yaml compose/compose-ca.yaml

    # Bind ledger directories inside the ignored checkout alongside the CA state.
    sed -i -e '/^volumes:/,/^networks:/{ /^networks:/!d; }' \
        -e 's|^\( *- \)\([^ /]*\.example\.com\):/var/hyperledger/production|\1../.rebuild-ledger/\2:/var/hyperledger/production|' \
        compose/compose-test-net.yaml
    sed -i -e "s|runtime: .*fabric-nodeenv:.*|runtime: $nodeenv_image|" \
        -e 's/enableHistoryDatabase: .*/enableHistoryDatabase: true/' compose/docker/peercfg/core.yaml
    touch ../.rebuild-bootstrap
    cd "$project_root"
    mv -T --no-clobber -- "$staging/samples" "$samples"
fi

require_bootstrap
[[ $(git -C "$samples" rev-parse HEAD) == "$samples_revision" ]] \
    || fail "Unexpected fabric-samples revision at $samples"
export FABRIC_CFG_PATH="$samples/config"
"$samples/bin/peer" version | grep -Fx " Version: v$fabric_version"
"$samples/bin/fabric-ca-client" version | grep -Fx " Version: v$ca_version"
for image in "$peer_image" "$orderer_image" "$ca_image" "$nodeenv_image"; do
    docker image inspect "$image" >/dev/null 2>&1 || docker pull "$image"
done
printf 'Pinned Fabric installation ready at %s\n' "$samples"
