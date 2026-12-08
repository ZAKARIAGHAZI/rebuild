# Preuves de vérification — interface et démonstration (Personne 4)

Légende : **RÉEL** = exécuté contre un réseau Fabric réel · **SIMULÉ** = backend réel sur registre en mémoire ·
**FICTIF** = interface en mode `VITE_USE_FIXTURES=true` · **NON EXÉCUTÉ** = reste à faire.

## État au 2026-12-08

| Vérification | Statut | Détail |
| --- | --- | --- |
| Scénario d’acceptation complet sur Fabric (`scripts/demo.sh`) | **RÉEL** — 54/54 contrôles réussis, 2 passages, course 200/409 | [demo-run-20261208T195132Z.md](demo-run-20261208T195132Z.md) |
| Tests d’intégration Fabric du backend (`RUN_FABRIC_INTEGRATION=1 … test:integration`) | **RÉEL** — 1/1 réussi (4 identités, historiques, erreurs, concurrence, 2 passages) | sortie ci-dessous |
| Interface ↔ API ↔ Fabric dans le navigateur (Edge avec GPU) | **RÉEL** — publier, réserver, confirmer par un collègue, historique ; 0 erreur console | [vidéo](../media/ReBuild-demo.mp4), [lots](screenshots/REAL-lots-1280.png), [création](screenshots/REAL-lot-created-1280.png), [historique](screenshots/REAL-lot-history-1280.png) |
| Tests unitaires chaincode / backend (Node 22.23.5, WSL) | réussi — 13/13 et 19/19 | `npm test` dans `chaincode/` et `backend/` |
| `scripts/demo.mjs` contre l’app HTTP du backend | **SIMULÉ** — 54/54 contrôles réussis | [SIMULATED-demo-script-check-2026-12-08.md](SIMULATED-demo-script-check-2026-12-08.md) |
| Interface contre l’app HTTP du backend (CORS, `X-Demo-User`, création, réservation périmée → 409) | **SIMULÉ** — réussi | [capture](screenshots/SIMULATED-api-stale-reservation-1440.png) |
| Parcours création → réservation → historique dans l’interface | **FICTIF** — réussi | [capture](screenshots/fixtures-lot-detail-reserved-1440.png) |
| Tests unitaires frontend (Vitest) | réussi — 3 fichiers, 20 tests | client HTTP et erreurs, validation, permissions, requêtes périmées lors d’un changement d’identité |
| Build de production, typage, lint | réussi | `npm run build`, `npx oxlint` (0 erreur) |
| Animation 3D, son, mobile, mouvement réduit, clavier, chargement | réussi (navigateur headless) | voir ci-dessous |

## Commandes exécutées (Windows 11, Node 26.13.0 / npm 11.20.0, Chromium headless via Playwright)

```text
cd frontend
npm ci                 # 0 vulnérabilité
npm test               # Test Files 3 passed (3) · Tests 20 passed (20)
npx oxlint             # 0 erreur (avertissements de style React seulement)
npm run build          # tsc -b + vite build : OK
```

Simulation (worktree temporaire de `origin/feature/backend` @ `25a1017`, `npm ci && npm run build`, puis un serveur
qui appelle `createApp()` du backend avec un registre en mémoire) :

```text
node scripts/demo.mjs --api http://127.0.0.1:3001
Résultat : TOUS LES CONTRÔLES RÉUSSIS   (54 contrôles, 2 passages, conflit concurrent : HTTP 200/409 TRANSACTION_CONFLICT)
```

## Contrôles navigateur (headless, sans GPU)

- **Accueil 1440 px** : animation complète (recul, arrêt, levée de benne, sable), polices Clash Display 600 et General
  Sans 400/500/600 chargées (`document.fonts`). [capture](screenshots/fixtures-landing-final-frame-1440.png)
- **Chargement (build de production)** : événement `load` à 571 ms ; ~500 Ko avant la scène 3D ; three.js
  (158 Ko gzip), modèle GLB 1,1 Mo et décodeur Draco chargés ensuite à la demande. Scène prête en 8,2 s **en rendu
  logiciel headless** (~2 i/s) : la bascule automatique vers l’image finale s’est déclenchée, comme prévu pour un
  appareil lent. **À revérifier sur un vrai navigateur avec GPU.**
- **Son** : aucun `AudioContext` avant clic ; après « Activer le son » : contexte `running`, couches sonores
  programmées, `aria-pressed=true`, aucune erreur ; « Couper le son » remet `aria-pressed=false`.
  **L’écoute réelle n’a pas été vérifiée** (environnement sans sortie audio).
- **Mobile 390 px** : image fixe, three.js et GLB **non téléchargés**, pas de débordement horizontal (accueil, lots,
  fiche) ; « Lancer l’animation 3D » démarre la scène. [accueil](screenshots/fixtures-landing-mobile-390.png),
  [lots](screenshots/fixtures-lots-390.png)
- **`prefers-reduced-motion: reduce`** : image fixe, aucune ressource 3D, bouton « Lire l’animation ».
- **Clavier** : lien d’évitement → logo → navigation → animation → son → « Voir les offres » ; contour de focus visible.
- **États** : API arrêtée → « API injoignable » (`NETWORK_ERROR`) avec « Réessayer » ; formulaire vide → messages
  sous les champs, `aria-invalid`, focus sur le premier champ ; écriture en cours → bouton désactivé
  (« Publication en cours… ») et sélecteur d’identité bloqué.

## Exécution réelle du 2026-12-08 (branche `integration/full-app`)

Environnement : Windows 11, WSL Ubuntu 24.04, Docker Desktop 29.4.0 (intégration WSL), Node 22.23.5 / npm 10.9.9,
Fabric 2.5.16, chaincode `material-market` 1.0 séquence 1 approuvé par Org1MSP et Org2MSP.

```text
./scripts/network-bootstrap.sh && ./scripts/network-start.sh && ./scripts/network-status.sh   && ./scripts/network-enroll.sh && ./scripts/network-deploy.sh      # exit 0
(cd backend && cp .env.example .env && npm run build && npm start)    # API prête sur 127.0.0.1:3001
scripts/demo.sh                                                       # TOUS LES CONTRÔLES RÉUSSIS (54)
RUN_FABRIC_INTEGRATION=1 API_BASE_URL=http://127.0.0.1:3001 npm --prefix backend run test:integration
# tests 1 · pass 1 · fail 0
```

Vidéo : le registre a ensuite été réinitialisé (`network-reset.sh`), réensemencé avec `scripts/media/seed-demo.mjs`,
puis le parcours a été enregistré par `scripts/media/record-demo.cjs` (Playwright, Edge) contre l’API réelle. La vidéo
est muette : le son du camion n’est pas capturé par l’enregistreur.

## Pour rejouer

```bash
# après les étapes 1 à 5 du README
scripts/demo.sh                      # écrit docs/evidence/demo-run-<horodatage>.md
RUN_FABRIC_INTEGRATION=1 API_BASE_URL=http://127.0.0.1:3001 npm --prefix backend run test:integration
```

Puis, dans le navigateur, suivre [docs/demo.md](../demo.md) §3–§4 et ajouter ici les captures et les `txId` réels.
