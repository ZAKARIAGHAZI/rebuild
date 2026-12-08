<p align="center">
  <img src="frontend/public/brand/rebuild-logo-512.jpg" alt="Logo ReBuild" width="120">
</p>

<h1 align="center">ReBuild</h1>

<p align="center">
  <b>Vos surplus construisent demain.</b><br>
  Plateforme de réservation et de traçabilité des surplus de matériaux de chantier entre entreprises,<br>
  sur un registre <b>Hyperledger Fabric</b> partagé.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Hyperledger_Fabric-2.5.16-2F3134?style=for-the-badge&logo=hyperledger&logoColor=white" alt="Hyperledger Fabric 2.5.16">
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/Node.js-22-5FA04E?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node.js 22">
  <img src="https://img.shields.io/badge/Express-5-000000?style=for-the-badge&logo=express&logoColor=white" alt="Express 5">
  <br>
  <img src="https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black" alt="React 19">
  <img src="https://img.shields.io/badge/Vite-8-646CFF?style=for-the-badge&logo=vite&logoColor=white" alt="Vite 8">
  <img src="https://img.shields.io/badge/three.js-0.187-000000?style=for-the-badge&logo=threedotjs&logoColor=white" alt="three.js">
  <img src="https://img.shields.io/badge/Docker-WSL2-2496ED?style=for-the-badge&logo=docker&logoColor=white" alt="Docker sur WSL2">
</p>

<p align="center">
  <img src="https://img.shields.io/badge/acceptation_Fabric-54%2F54-2E9E6A?style=flat-square" alt="Acceptation Fabric 54/54">
  <img src="https://img.shields.io/badge/tests_chaincode-13%2F13-2E9E6A?style=flat-square" alt="Tests chaincode 13/13">
  <img src="https://img.shields.io/badge/tests_API-19%2F19-2E9E6A?style=flat-square" alt="Tests API 19/19">
  <img src="https://img.shields.io/badge/tests_interface-20%2F20-2E9E6A?style=flat-square" alt="Tests interface 20/20">
</p>

<p align="center">
  <img src="docs/media/readme/banner.jpg" alt="Camion-benne ReBuild déchargeant du sable devant le mot REBUILD" width="100%">
</p>

<p align="center">
  <a href="#-démonstration">Démonstration</a> ·
  <a href="#-comment-ça-marche">Comment ça marche</a> ·
  <a href="#%EF%B8%8F-architecture">Architecture</a> ·
  <a href="#-équipe">Équipe</a> ·
  <a href="#-prérequis">Installation</a> ·
  <a href="docs/media/ReBuild-presentation.pptx">Présentation</a>
</p>

---

## 🎬 Démonstration

<p align="center">
  <a href="docs/media/ReBuild-demo.mp4">
    <img src="docs/media/readme/demo.gif" alt="Démonstration : publication, réservation, confirmation du retrait et historique" width="85%">
  </a>
  <br>
  <sub>Enregistré sur le vrai réseau Fabric · <a href="docs/media/ReBuild-demo.mp4">vidéo complète (77 s)</a></sub>
</p>

<table>
  <tr>
    <td width="33%"><img src="docs/evidence/screenshots/REAL-lots-1280.png" alt="Liste des lots"></td>
    <td width="33%"><img src="docs/evidence/screenshots/REAL-lot-created-1280.png" alt="Lot publié avec son identifiant de transaction"></td>
    <td width="33%"><img src="docs/evidence/screenshots/REAL-lot-history-1280.png" alt="Historique des transactions d’un lot"></td>
  </tr>
  <tr>
    <td align="center"><sub>Les lots, lus sur le registre</sub></td>
    <td align="center"><sub>Lot publié, transaction validée</sub></td>
    <td align="center"><sub>Historique signé par les deux organisations</sub></td>
  </tr>
</table>

## 🔄 Comment ça marche

Deux entreprises du BTP, **Atlas Construction** (`Org1MSP`) et **Jadida Bâtiment** (`Org2MSP`), s’échangent leurs
surplus de chantier. Chaque étape est une transaction approuvée par **les deux organisations**.

| | Étape | Qui | Résultat |
| :---: | --- | --- | --- |
| 📦 | **Publier** un lot | n’importe quel employé | le lot appartient à son entreprise, statut *Disponible* |
| 🔖 | **Réserver** le lot entier | un employé de **l’autre** entreprise | statut *Réservé* |
| 🚚 | **Confirmer le retrait** | n’importe quel employé de l’entreprise qui a réservé | statut *Retiré* |
| 🕓 | **Consulter l’historique** | tout le monde | chaque état, avec son identifiant de transaction |

```mermaid
stateDiagram-v2
    direction LR
    state "Disponible" as AVAILABLE
    state "Réservé" as RESERVED
    state "Retiré" as HANDED_OVER
    [*] --> AVAILABLE: CreateLot
    AVAILABLE --> RESERVED: ReserveLot, par l'autre entreprise
    RESERVED --> HANDED_OVER: ConfirmPickup, par l'entreprise qui a réservé
    HANDED_OVER --> [*]
```

Si deux personnes réservent le même lot au même instant, la validation **MVCC** de Fabric n’en laisse passer qu’une :
la première reçoit `200`, la seconde `409 TRANSACTION_CONFLICT`.

## 🏗️ Architecture

```mermaid
flowchart LR
    U["🖥️ Navigateur<br/>React · Vite · three.js"] -- "HTTP + X-Demo-User" --> A["⚙️ API REST<br/>Express · Fabric Gateway"]
    A -- "gRPC / TLS" --> P1["Peer Org1<br/>Atlas Construction"]
    A -- "gRPC / TLS" --> P2["Peer Org2<br/>Jadida Bâtiment"]
    P1 --- O["Orderer Raft"]
    P2 --- O
    subgraph F["Canal reuse-channel"]
      P1
      P2
      O
      C["📜 Chaincode material-market<br/>MaterialMarketContract"]
    end
    P1 -. exécute .-> C
    P2 -. exécute .-> C
    classDef app fill:#F4F7FA,stroke:#1E2A3C,color:#1E2A3C
    classDef org fill:#243E85,stroke:#243E85,color:#FFFFFF
    classDef cc fill:#F77316,stroke:#F77316,color:#FFFFFF
    class U,A app
    class P1,P2,O org
    class C cc
```

- **Réseau** : Test Network officiel Fabric 2.5.16, 2 organisations, 2 CA, 1 orderer Raft, historique activé.
- **Chaincode** : 6 transactions TypeScript ; identité lue dans le certificat (`appUserId`) ; approbation `AND('Org1MSP.peer','Org2MSP.peer')`.
- **API** : 7 routes ; attend la validation du bloc avant de répondre ; erreurs normalisées (400 à 504).
- **Interface** : n’affiche que l’action permise ; identifiant de transaction à chaque succès ; accueil animé en 3D avec son synthétisé.

## 🛠️ Technologies

| Couche | Technologies |
| --- | --- |
| Réseau | Hyperledger Fabric 2.5.16 · Fabric CA 1.5.22 · Docker · WSL2 Ubuntu 24.04 |
| Chaincode | TypeScript · `fabric-contract-api` / `fabric-shim` 2.5.8 · Node 22 |
| API | Node.js 22 · Express 5 · `@hyperledger/fabric-gateway` 1.13 · gRPC |
| Interface | React 19 · React Router 7 · TypeScript · Vite 8 · three.js · Web Audio API · Vitest |
| Outils | Blender (préparation du modèle 3D) · Playwright (vidéo) · oxlint |

## 👥 Équipe

| Rôle | Membre | Dossier | Documentation |
| --- | --- | --- | --- |
| 🌐 Réseau Fabric, contrat partagé, versions | **Zakaria Ghazi** | `network/`, `scripts/network-*.sh` | [network](docs/network.md) · [contrat](docs/contracts.md) · [versions](docs/versions.md) |
| 📜 Chaincode | **ECHARKAOUY Ayyoub** | `chaincode/` | [chaincode](docs/chaincode.md) |
| ⚙️ API | **MedAhouir** | `backend/` | [api](docs/api.md) |
| 🖥️ Interface, démo, documentation | **nfcr7** | `frontend/`, `scripts/demo.*` | [conception](docs/design.md) · [démo](docs/demo.md) · [preuves](docs/evidence/) |

---

## 📋 Prérequis

Windows 11 + **WSL2 Ubuntu 24.04** avec l’intégration Docker Desktop. Toutes les commandes s’exécutent **dans le
terminal Ubuntu**, avec le dépôt sur le système de fichiers Linux (par ex. `~/rebuild`), pas sous `/mnt/c`.
Versions exactes (Fabric 2.5.16, Fabric CA 1.5.22, Node 22.23.5 / npm 10.9.9, jq 1.8.1) : [docs/versions.md](docs/versions.md).

```bash
command -v bash git curl tar gzip xz sha256sum openssl jq flock timeout docker node npm
node --version   # v22.23.5
docker info --format '{{.ServerVersion}} {{.OSType}}'
```

## 🚀 Démarrage, dans l’ordre des dépendances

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

## ✅ Vérifications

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

## ♻️ Remise à zéro des données (opération explicite)

Le scénario se rejoue **sans** remise à zéro. Pour repartir d’un registre vide uniquement :

```bash
./scripts/network-reset.sh      # demande de taper RESET ; supprime registre, identités, canal et .local/fabric-connection.json
```

Ensuite, refaire les étapes 1 à 4 (démarrage, enrôlement, déploiement, API).

## 🧪 Mode développement de l’interface

`VITE_USE_FIXTURES=true npm run dev` (dans `frontend/`) remplace l’API par des données fictives en mémoire, signalées par
un bandeau jaune « Mode développement — données fictives ». Ce mode sert uniquement à travailler sur l’interface sans
Fabric ; **la démonstration utilise le vrai backend** (`VITE_USE_FIXTURES=false`, valeur par défaut).

## ⏹️ Arrêt

`Ctrl+C` dans les terminaux de l’API et de l’interface. Le réseau Docker reste démarré ; voir
[docs/network.md](docs/network.md) pour l’arrêter.

## 📚 Ressources et licences

- 📊 [Présentation](docs/media/ReBuild-presentation.pptx) (14 diapositives) · 🎤 [script de présentation](docs/presentation-script.md)
- 🎬 [Vidéo de démonstration](docs/media/ReBuild-demo.mp4) (77 s, réseau Fabric réel, muette)
- 🧾 [Preuves de vérification](docs/evidence/README.md)
- ©️ Modèle 3D, polices et sons : [frontend/ASSETS.md](frontend/ASSETS.md). Fabric et ses bibliothèques : Apache 2.0 ;
  React, Express, Vite, three.js : MIT ; polices Fontshare : ITF Free Font License.

Pour réenregistrer la vidéo : registre réinitialisé, API et interface démarrées, puis `node scripts/media/seed-demo.mjs`
et `node scripts/media/record-demo.cjs http://localhost:5173 <dossier>` (nécessite `npm i playwright` et Microsoft Edge).

<p align="center">
  <img src="frontend/public/brand/rebuild-emblem-96.png" alt="" width="48"><br>
  <sub><b>ReBuild</b> · projet académique Hyperledger Fabric</sub>
</p>
