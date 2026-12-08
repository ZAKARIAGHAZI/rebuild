#!/usr/bin/env bash
set -euo pipefail
umask 077
shopt -s nullglob
source "$(dirname -- "$0")/../network/fabric.sh"

require_bootstrap
check_docker
[[ -f "$test_network/.rebuild-ready" ]] || fail "Start the ReBuild network first."
exec 9>"$local_dir/enrollment.lock"
flock -n 9 || fail "Another enrollment is already running."

ca_client="$samples/bin/fabric-ca-client"
connection=$(<"$project_root/network/connection.example.json")
[[ $(jq -r '.channelName' <<<"$connection") == "$channel" ]] || fail "Unexpected channel in connection example."

certificate_attributes() {
    local offset
    # Fabric CA stores JSON in the OCTET STRING following its attribute OID.
    offset=$(openssl asn1parse -in "$1" | awk '
        /OBJECT *:1[.]2[.]3[.]4[.]5[.]6[.]7[.]8[.]1$/ { attribute = 1; next }
        attribute && /OCTET STRING/ { sub(/:.*/, ""); print $1; attribute = 0 }
    ')
    [[ "$offset" =~ ^[0-9]+$ ]] || return 1
    openssl asn1parse -in "$1" -strparse "$offset" -out /dev/stdout -noout
}

verify_identity() {
    local msp_dir=$1 user_id=$2 signing_ca=$3 cert_pub key_pub attributes
    local cert="$msp_dir/signcerts/cert.pem"
    local keys=("$msp_dir"/keystore/*_sk)
    [[ -s "$cert" && "${#keys[@]}" == 1 && -s "${keys[0]}" ]] || return 1
    openssl verify -CAfile "$signing_ca" "$cert" >/dev/null 2>&1 || return 1
    cert_pub=$(openssl x509 -in "$cert" -pubkey -noout) || return 1
    key_pub=$(openssl pkey -in "${keys[0]}" -pubout) || return 1
    [[ "$cert_pub" == "$key_pub" ]] || return 1
    attributes=$(certificate_attributes "$cert") || return 1
    jq -e --arg id "$user_id" \
        '.attrs.appUserId == $id and .attrs["hf.Type"] == "client" and .attrs["hf.EnrollmentID"] == $id' \
        <<<"$attributes" >/dev/null
}

install_node_ou_config() {
    local msp_dir=$1
    local config="$registrar/msp/config.yaml"
    if ! cmp -s "$config" "$msp_dir/config.yaml"; then
        install -m 600 -- "$config" "$msp_dir/config.yaml"
    fi
}

enroll_identity() {
    local user_id=$1 user_home="$registrar/users/$1" secret result stage
    if verify_identity "$user_home/msp" "$user_id" "$signing_ca"; then
        install_node_ou_config "$user_home/msp"
        printf 'Reused %s (%s)\n' "$user_id" "$msp_id"
        return
    fi

    mkdir -p -- "$user_home"
    # Keep the secret before registration so an interrupted run can enroll again.
    if [[ ! -s "$user_home/enrollment-secret" ]]; then
        secret=$(openssl rand -hex 32)
        printf '%s\n' "$secret" >"$user_home/enrollment-secret"
    fi
    secret=$(<"$user_home/enrollment-secret")
    [[ "$secret" =~ ^[[:xdigit:]]{64}$ ]] || fail "Invalid saved enrollment secret for $user_id."
    if ! result=$("$ca_client" register -u "https://localhost:$ca_port" \
        --caname "ca-org$org" --tls.certfiles "$signing_ca" \
        --id.name "$user_id" --id.secret "$secret" --id.type client \
        --id.attrs "appUserId=$user_id:ecert" 2>&1); then
        [[ "$result" == *"Identity '$user_id' is already registered"* ]] \
            || fail "Fabric CA registration failed for $user_id. Check ca_org$org."
    fi

    stage=$(mktemp -d "$user_home/enroll.XXXXXX")
    if ! "$ca_client" enroll -u "https://$user_id:$secret@localhost:$ca_port" \
        --caname "ca-org$org" --tls.certfiles "$signing_ca" --mspdir "$stage/msp" \
        --enrollment.attrs 'appUserId,hf.Type,hf.EnrollmentID' >"$stage/enroll.log" 2>&1; then
        fail "Fabric CA enrollment failed for $user_id. See the private log at $stage/enroll.log."
    fi
    verify_identity "$stage/msp" "$user_id" "$signing_ca" \
        || fail "Certificate or key verification failed for $user_id. Inspect $stage/msp."
    install_node_ou_config "$stage/msp"

    if [[ -d "$user_home/msp" ]]; then
        mv -T -- "$user_home/msp" "$stage/previous-msp"
    fi
    if ! mv -T -- "$stage/msp" "$user_home/msp"; then
        if [[ -d "$stage/previous-msp" ]]; then
            mv -T -- "$stage/previous-msp" "$user_home/msp"
        fi
        fail "Could not install the verified credentials for $user_id."
    fi
    rm -rf -- "$stage"
    printf 'Enrolled and verified %s (%s)\n' "$user_id" "$msp_id"
}

for org in 1 2; do
    msp_id="Org${org}MSP"
    domain="org$org.example.com"
    registrar="$test_network/organizations/peerOrganizations/$domain"
    ca_port=7054
    [[ "$org" == 1 ]] || ca_port=8054
    signing_ca="$registrar/msp/cacerts/localhost-$ca_port-ca-org$org.pem"
    tls_ca="$registrar/tlsca/tlsca.$domain-cert.pem"
    [[ -r "$signing_ca" && -r "$tls_ca" ]] || fail "Missing CA certificates for $msp_id."
    export FABRIC_CA_CLIENT_HOME="$registrar"

    alias=$(jq -er --arg msp "$msp_id" '.organizations[$msp].peerHostAlias' <<<"$connection")
    endpoint=$(jq -er --arg msp "$msp_id" '.organizations[$msp].peerEndpoint' <<<"$connection")
    binding=$(docker port "$alias" "${endpoint##*:}/tcp")
    [[ "$binding" == "127.0.0.1:${endpoint##*:}" ]] || fail "Unexpected Docker binding for $alias: $binding"
    timeout 10s openssl s_client -connect "$endpoint" -servername "$alias" \
        -verify_hostname "$alias" -verify_return_error -CAfile "$tls_ca" \
        </dev/null >/dev/null 2>&1 || fail "Peer TLS verification failed at $endpoint for $alias."
    printf 'Verified TLS at %s (%s)\n' "$endpoint" "$alias"

    connection=$(jq --arg msp "$msp_id" --arg tls "$tls_ca" \
        '.organizations[$msp].tlsCaCertPath = $tls' <<<"$connection")
    user_ids=$(jq -er --arg msp "$msp_id" \
        '.users | to_entries[] | select(.value.mspId == $msp) | .key' <<<"$connection")
    while IFS= read -r user_id; do
        enroll_identity "$user_id"
        user_msp="$registrar/users/$user_id/msp"
        keys=("$user_msp"/keystore/*_sk)
        connection=$(jq --arg id "$user_id" --arg cert "$user_msp/signcerts/cert.pem" \
            --arg key "${keys[0]}" '.users[$id] |= (.certificatePath = $cert | .privateKeyPath = $key)' \
            <<<"$connection")
    done <<<"$user_ids"
done

output="$local_dir/fabric-connection.json"
if [[ ! -f "$output" ]] || ! cmp -s "$output" <(printf '%s\n' "$connection"); then
    temporary=$(mktemp "$local_dir/fabric-connection.XXXXXX")
    trap 'rm -f -- "$temporary"' EXIT
    printf '%s\n' "$connection" >"$temporary"
    mv -T -- "$temporary" "$output"
fi
printf 'Backend connection file: %s\n' "$output"
