# Preuves de vérification — interface et démonstration (Personne 4)

Légende : **RÉEL** = exécuté contre un réseau Fabric réel · **SIMULÉ** = backend réel sur registre en mémoire ·
**FICTIF** = interface en mode `VITE_USE_FIXTURES=true` · **NON EXÉCUTÉ** = reste à faire.

## État au 2026-12-08

| Vérification | Statut | Détail |
| --- | --- | --- |
| Scénario d’acceptation complet sur Fabric (`scripts/demo.sh`) | **NON EXÉCUTÉ** | Chaincode et backend pas encore fusionnés dans `develop` ; réseau non démarré sur ce poste |
| Interface ↔ API ↔ Fabric dans le navigateur | **NON EXÉCUTÉ** | Idem |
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

## À exécuter une fois tous les composants fusionnés

```bash
# après les étapes 1 à 5 du README
scripts/demo.sh                      # écrit docs/evidence/demo-run-<horodatage>.md
RUN_FABRIC_INTEGRATION=1 API_BASE_URL=http://127.0.0.1:3001 npm --prefix backend run test:integration
```

Puis, dans le navigateur, suivre [docs/demo.md](../demo.md) §3–§4 et ajouter ici les captures et les `txId` réels.
