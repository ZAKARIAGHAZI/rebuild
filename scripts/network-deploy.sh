#!/usr/bin/env bash
set -euo pipefail
source "$(dirname -- "$0")/../network/fabric.sh"

chaincode_dir="$project_root/chaincode"
chaincode=material-market
version=1.0
sequence=1
policy="AND('Org1MSP.peer','Org2MSP.peer')"
# Base64 Fabric ApplicationPolicy protobuf for the signature policy above.
validation_parameter=CiwSDBIKCAISAggAEgIIARoNEgsKB09yZzFNU1AQAxoNEgsKB09yZzJNU1AQAw==

case "${1:-}" in
    '') mode=deploy ;;
    --status) mode=status ;;
    *) fail "Usage: $0 [--status]" ;;
esac
[[ $# -le 1 ]] || fail "Usage: $0 [--status]"

if [[ "$mode" == deploy && ! -d "$chaincode_dir" ]]; then
    fail "Person 2's chaincode/ directory is missing. Run ./scripts/network-deploy.sh when it is available."
fi

require_bootstrap
check_docker
[[ -f "$test_network/.rebuild-ready" ]] || fail "Run ./scripts/network-start.sh first."
cd "$test_network"
export PATH="$samples/bin:$PATH" FABRIC_CFG_PATH="$samples/config"
export TEST_NETWORK_HOME="$test_network" VERBOSE=false OVERRIDE_ORG=
export CONTAINER_CLI=docker CONTAINER_CLI_COMPOSE='docker compose'

peer_for_org() (
    local org=$1
    shift
    source scripts/envVar.sh
    setGlobals "$org" >/dev/null
    peer lifecycle chaincode "$@"
)

committed_sequence() {
    local org=$1 definitions
    definitions=$(peer_for_org "$org" querycommitted -C "$channel" --output json) || return 1
    jq -er --arg name "$chaincode" \
        '[.chaincode_definitions[]? | select(.name == $name) | .sequence] | first // 0' \
        <<<"$definitions"
}

verify_committed() {
    local org definition approved package_id
    for org in 1 2; do
        definition=$(peer_for_org "$org" querycommitted -C "$channel" -n "$chaincode" --output json)
        jq -e --arg version "$version" --argjson sequence "$sequence" --arg policy "$validation_parameter" '
            .version == $version and .sequence == $sequence and (.init_required // false) == false
            and .validation_parameter == $policy
            and .approvals.Org1MSP == true and .approvals.Org2MSP == true
        ' <<<"$definition" >/dev/null || fail "Org$org reports a different definition or signature policy for $chaincode."

        approved=$(peer_for_org "$org" queryapproved -C "$channel" -n "$chaincode" --sequence "$sequence" --output json)
        package_id=$(jq -er '.source.Type.LocalPackage.package_id | select(length > 0)' <<<"$approved") \
            || fail "Org$org has no local package in its approval."
        peer_for_org "$org" queryinstalled --output json | jq -e --arg id "$package_id" \
            'any(.installed_chaincodes[]?; .package_id == $id)' >/dev/null \
            || fail "Org$org has not installed its approved package."
        printf 'Org%sMSP verified committed %s version %s sequence %s and installed approval.\n' \
            "$org" "$chaincode" "$version" "$sequence"
    done
    printf 'Verified both organization approvals and signature policy %s\n' "$policy"
}

if [[ "$mode" == deploy ]]; then
    exec 9>"$local_dir/deployment.lock"
    flock -n 9 || fail "Another chaincode deployment is already running."
fi

org1_sequence=$(committed_sequence 1)
org2_sequence=$(committed_sequence 2)
[[ "$org1_sequence" == "$org2_sequence" ]] || fail "The peers report different sequences. Check channel synchronization."
if [[ "$org1_sequence" != 0 ]]; then
    verify_committed
    printf 'The expected definition is already committed on %s.\n' "$channel"
    exit 0
fi
# The upstream script assumes neither organization has approved the first sequence.
for org in 1 2; do
    if approved=$(peer_for_org "$org" queryapproved -C "$channel" -n "$chaincode" \
        --sequence "$sequence" --output json 2>&1); then
        fail "Org${org}MSP already has an approval without a commit. Inspect the channel lifecycle before retrying."
    fi
    [[ "$approved" == *"could not fetch approved chaincode definition (name: '$chaincode', sequence: '$sequence') on channel '$channel'"* ]] \
        || fail "$approved"
done
if [[ "$mode" == status ]]; then
    printf 'No %s commit or sequence %s approvals on %s. Both peers agree.\n' \
        "$chaincode" "$sequence" "$channel"
    exit 0
fi

[[ -f "$chaincode_dir/package.json" && -f "$chaincode_dir/package-lock.json" ]] \
    || fail "Person 2's chaincode must include package.json and package-lock.json."
[[ $(node --version) == v22.23.5 && $(npm --version) == 10.9.9 ]] \
    || fail "Use the pinned Linux Node.js and npm from docs/versions.md."

stage=$(mktemp -d "$local_dir/chaincode.XXXXXX")
trap 'rm -rf -- "$stage"' EXIT
tar -C "$chaincode_dir" --exclude=.git --exclude=node_modules -cf - . | tar -C "$stage" -xf -
(
    cd "$stage"
    npm ci
    npm run build
)
rm -rf -- "$stage/node_modules"

# The TypeScript build is complete. Fabric packages the compiled Node.js entry point.
./network.sh deployCC -c "$channel" -ccn "$chaincode" -ccp "$stage" -ccl javascript \
    -ccv "$version" -ccs "$sequence" -ccep "$policy"
verify_committed
