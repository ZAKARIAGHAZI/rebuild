# ReBuild

**Plateforme de réservation et de traçabilité des surplus de matériaux de chantier entre entreprises avec Hyperledger Fabric.**

Deux entreprises du BTP — **Atlas Construction** (`Org1MSP`) et **Jadida Bâtiment** (`Org2MSP`) — publient leurs surplus,
réservent ceux de l’autre et confirment le retrait. Chaque écriture est endossée par les peers des deux organisations
sur le canal `reuse-channel` (chaincode `material-market`, contrat `MaterialMarketContract`).

| Composant | Dossier | Responsable | Documentation |
| --- | --- | --- | --- |
| Réseau Fabric, contrat partagé, versions | `network/`, `scripts/network-*.sh` | Personne 1 | [docs/network.md](docs/network.md), [docs/contracts.md](docs/contracts.md), [docs/versions.md](docs/versions.md) |
| Chaincode TypeScript | `chaincode/` | Personne 2 | `docs/chaincode.md` |
| API Express + Fabric Gateway | `backend/` | Personne 3 | `docs/api.md` |
| Interface React, démo, documentation | `frontend/`, `scripts/demo.*` | Personne 4 | [docs/design.md](docs/design.md), [docs/demo.md](docs/demo.md), [docs/evidence/](docs/evidence/) |

## Prérequis

Windows 11 + **WSL2 Ubuntu 24.04** avec l’intégration Docker Desktop. Toutes les commandes s’exécutent **dans le
terminal Ubuntu**, avec le dépôt sur le système de fichiers Linux (par ex. `~/rebuild`), pas sous `/mnt/c`.
Versions exactes (Fabric 2.5.16, Fabric CA 1.5.22, Node 22.23.5 / npm 10.9.9, jq 1.8.1) : [docs/versions.md](docs/versions.md).

```bash
command -v bash git curl tar gzip xz sha256sum openssl jq flock timeout docker node npm
node --version   # v22.23.5
docker info --format '{{.ServerVersion}} {{.OSType}}'
```

## Démarrage, dans l’ordre des dépendances

```bash
cd ~/rebuild

# 1. Réseau (Personne 1) — télécharge les binaires/images épinglés, démarre 2 peers, 1 orderer, 2 CA, crée reuse-channel
chmod u+x scripts/*.sh
./scripts/network-bootstrap.sh
./scripts/network-start.sh
./scripts/network-status.sh

# 2. Identités de démo — enrôle atlas-amine, atlas-salma, jadida-youssef, jadida-hiba (attribut appUserId)
#    et génère .local/fabric-connection.json
./scripts/network-enroll.sh

# 3. Chaincode (Personne 2) — tests puis déploiement material-market, politique AND('Org1MSP.peer','Org2MSP.peer')
npm --prefix chaincode ci
npm --prefix chaincode test
./scripts/network-deploy.sh
./scripts/network-deploy.sh --status

# 4. API (Personne 3) — écoute sur 127.0.0.1:3001
cd backend
npm ci
cp .env.example .env            # vérifier FABRIC_CONNECTION_CONFIG=../.local/fabric-connection.json
npm run build
npm start                       # laisser ce terminal ouvert
cd ..

# 5. Interface (Personne 4) — dans un second terminal, sert http://localhost:5173
cd frontend
npm ci
cp .env.example .env            # VITE_API_BASE_URL=http://localhost:3001/api, VITE_USE_FIXTURES=false
npm run dev
```

Ouvrir <http://localhost:5173>. Le sélecteur **Identité de démo** (en haut de l’espace entreprise) choisit l’un des
quatre utilisateurs ; l’API confirme l’identité via `GET /api/me`.

## Vérifications

```bash
# Santé du processus API (ne prouve pas la connexion Fabric)
curl -sS http://127.0.0.1:3001/health
# Connexion Fabric réelle : une requête au registre
curl -sS -H 'X-Demo-User: atlas-amine' http://127.0.0.1:3001/api/lots

# Scénario d’acceptation complet (4 identités, conflit concurrent, erreurs, 2e passage sans reset).
# Identifiants de lots nouveaux à chaque exécution ; la sortie est enregistrée dans docs/evidence/.
scripts/demo.sh                                   # ou : node scripts/demo.mjs --api http://127.0.0.1:3001

# Tests de chaque composant
npm --prefix chaincode test
npm --prefix backend test
RUN_FABRIC_INTEGRATION=1 API_BASE_URL=http://127.0.0.1:3001 npm --prefix backend run test:integration
npm --prefix frontend test
npm --prefix frontend run build
```

`scripts/demo.mjs` ne nécessite aucune dépendance (Node ≥ 22). Il sort avec le code 0 seulement si tous les contrôles
réussissent.

## Remise à zéro des données (opération explicite)

Le scénario se rejoue **sans** remise à zéro. Pour repartir d’un registre vide uniquement :

```bash
./scripts/network-reset.sh      # demande de taper RESET ; supprime registre, identités, canal et .local/fabric-connection.json
```

Ensuite, refaire les étapes 1 à 4 (démarrage, enrôlement, déploiement, API).

## Mode développement de l’interface

`VITE_USE_FIXTURES=true npm run dev` (dans `frontend/`) remplace l’API par des données fictives en mémoire, signalées par
un bandeau jaune « Mode développement — données fictives ». Ce mode sert uniquement à travailler sur l’interface sans
Fabric ; **la démonstration utilise le vrai backend** (`VITE_USE_FIXTURES=false`, valeur par défaut).

## Arrêt

`Ctrl+C` dans les terminaux de l’API et de l’interface. Le réseau Docker reste démarré ; voir
[docs/network.md](docs/network.md) pour l’arrêter.

## Crédits

Modèle 3D, polices et autres ressources : [frontend/ASSETS.md](frontend/ASSETS.md).

## Présentation et vidéo

- [docs/media/ReBuild-presentation.pptx](docs/media/ReBuild-presentation.pptx) : présentation du projet (14 diapositives, notes de l’orateur).
- [docs/media/ReBuild-demo.mp4](docs/media/ReBuild-demo.mp4) : démonstration de 77 s enregistrée sur le réseau Fabric réel (muette).
- Pour réenregistrer : registre réinitialisé, API et interface démarrées, puis `node scripts/media/seed-demo.mjs` et
  `node scripts/media/record-demo.cjs http://localhost:5173 <dossier>` (nécessite `npm i playwright` et Microsoft Edge).
