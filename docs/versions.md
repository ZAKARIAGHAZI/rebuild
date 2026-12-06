# ReBuild development versions

## Shared pins

| Component | Exact version or revision | Official source |
| --- | --- | --- |
| Hyperledger Fabric CLI binaries and peer/orderer images | `2.5.16` | [Fabric v2.5.16](https://github.com/hyperledger/fabric/releases/tag/v2.5.16) |
| Fabric CA CLI binaries and server image | `1.5.22` | [Fabric CA v1.5.22](https://github.com/hyperledger/fabric-ca/releases/tag/v1.5.22) |
| fabric-samples | `80a29f44af3af6006003e77d3f90321ce4c29009` | [Fabric 2.5.15 Test Network update](https://github.com/hyperledger/fabric-samples/commit/80a29f44af3af6006003e77d3f90321ce4c29009) |
| Node.js for development in Ubuntu | `22.23.5` LTS, with npm `10.9.9` | [Node.js release](https://nodejs.org/en/blog/release/v22.23.5), [Linux archives and checksums](https://nodejs.org/dist/v22.23.5/) |
| Node chaincode runtime image | `hyperledger/fabric-nodeenv:2.5.8` | [Node chaincode runtime source](https://github.com/hyperledger/fabric-chaincode-node/blob/v2.5.8/docker/fabric-nodeenv/Dockerfile) |
| `fabric-contract-api` and `fabric-shim` | `2.5.8` for both | [Fabric Node chaincode v2.5.8](https://github.com/hyperledger/fabric-chaincode-node/releases/tag/v2.5.8) |
| `@hyperledger/fabric-gateway` | `1.13.0` | [Fabric Gateway v1.13.0](https://github.com/hyperledger/fabric-gateway/releases/tag/v1.13.0) |

Fabric 2.5 is the LTS line. The pinned samples revision targets Fabric 2.5.15, whose release notes document the Docker Engine 29 compatibility fix. ReBuild uses the next patch, 2.5.16, within the same LTS line. Use identical Fabric versions for CLI binaries, peers, and the orderer. Use the same version for the CA client and servers. The selected sample Compose files use floating image tags, so the bootstrap and startup work must explicitly apply the project pins. Override the peer's default minor-line Node runtime tag with the exact `fabric-nodeenv` image above. [Fabric LTS documentation](https://hyperledger-fabric.readthedocs.io/en/release-2.5/whatsnew.html), [Fabric 2.5.15 Docker compatibility notes](https://github.com/hyperledger/fabric/releases/tag/v2.5.15)

The selected chaincode packages declare Node `>=18`, and their runtime image is built from Node 22 Alpine. Gateway 1.13.0 declares Node `>=22.12.0`. Node 22.23.5 also satisfies Vite's Node 22 minimum of 22.12. Use the pinned Linux Node version for the backend, frontend, and host-side chaincode development. Keep exact direct dependency versions and a separate lockfile in each teammate's package, and use `npm ci` to install from it. [Shim metadata](https://registry.npmjs.org/fabric-shim/2.5.8), [Contract API metadata](https://registry.npmjs.org/fabric-contract-api/2.5.8), [Gateway metadata](https://registry.npmjs.org/@hyperledger/fabric-gateway/1.13.0), [Vite requirements](https://vite.dev/guide/#scaffolding-your-first-vite-project)

## Windows 11 and WSL2

Use Ubuntu 24.04 under WSL2 with Docker Desktop integration and a checkout on the Linux filesystem. This machine verified Ubuntu 24.04.5 LTS on x86-64, Docker Engine 29.10.1 in Linux mode, Compose v5.8.1, and a successful `hello-world` run reported by the operator. Bash runs the scripts, Git manages the project and retrieves samples, curl downloads release artifacts, tar/gzip/xz unpack them, SHA-256 checks downloads, and OpenSSL inspects enrolled certificates.

Node and its bundled npm are installed under `~/.local/opt/node-v22.23.5-linux-x64`, exposed through `~/.local/bin`. npm runs package scripts and installs dependencies from lockfiles. The checksum-verified [jq 1.8.1 Linux binary](https://github.com/jqlang/jq/releases/tag/jq-1.8.1) is also in `~/.local/bin`. The official deployment script uses jq to parse peer lifecycle output.

Run these checks in the Ubuntu terminal:

```bash
command -v bash git curl tar gzip xz sha256sum openssl docker node npm jq
node -p 'process.version + " " + process.platform + " " + process.arch'
npm --version
jq --version
docker info --format '{{.ServerVersion}} {{.OSType}}'
docker compose version
git status --short --branch
```

The official Linux AMD64 binary archives and the four pinned image manifests were confirmed available. Fabric artifact installation and live network verification belong to the later bootstrap and startup tasks.
