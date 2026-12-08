# SIMULÉ — vérification du script de démonstration (2026-12-08)

> **Ce n’est PAS une preuve Fabric.** Cette sortie vient de `scripts/demo.mjs` exécuté contre l’application HTTP
> réelle du backend (`backend/dist/app.js`, branche `feature/backend` @ `25a1017`) branchée sur un **registre en
> mémoire** qui imite les règles du chaincode et un conflit MVCC. Les identifiants de transaction sont aléatoires.
> Elle valide seulement le script, les codes HTTP et les enveloppes du contrat. La preuve réelle reste à produire
> avec `scripts/demo.sh` une fois le réseau, le chaincode et l’API démarrés (voir `README.md` de ce dossier).

```text
# ReBuild — exécution du scénario d’acceptation
Date : 2026-12-08T19:15:46.062Z · API : http://127.0.0.1:3001
PASS  GET /health → {status:"ok"}
PASS  /api/me atlas-amine — Atlas Construction
PASS  /api/me atlas-salma — Atlas Construction
PASS  /api/me jadida-youssef — Jadida Bâtiment
PASS  /api/me jadida-hiba — Jadida Bâtiment
PASS  connexion Fabric réelle (GET /api/lots) — HTTP 200 

## Scénario principal (passage 1)
Lot : LOT-DEMO-20261208191546-R1-1f70de
PASS  2. atlas-amine crée le lot → 201 AVAILABLE — HTTP 201
PASS     transactionId réel et égal à lastTxId — tx c594c12ce3fd219f0360e2bdf5daeb1474b32ce701d83403df7867ca1ec1e541
PASS     ownerOrg/createdBy dérivés du certificat
PASS  3. jadida-youssef lit des données identiques
PASS  4. atlas-salma réserve son propre lot → 403 FORBIDDEN — HTTP 403 FORBIDDEN
PASS     lot inchangé
PASS  5. jadida-youssef réserve → 200 RESERVED — tx 3bf4d20f077b46ee62fc2fbcf7f30f2625cfd647ab0fc7f916769d16e7e05c34
PASS     reservedByOrg/User enregistrés, tx réelle
PASS  6. jadida-hiba réserve à nouveau → 409 INVALID_STATE — HTTP 409 INVALID_STATE
PASS     réservation inchangée
PASS  7. atlas-amine confirme le retrait → 403 FORBIDDEN — HTTP 403 FORBIDDEN
PASS  8. jadida-hiba confirme → 200 HANDED_OVER — tx 91aa166bbc5e8f87ac6f4a11ccffb62c4f0fdc946c44671425c22df3bf2f751d
PASS     quantité et createdAt préservés
PASS  9. les 4 utilisateurs (2 organisations) voient le même lot final
PASS     historique = 3 changements réussis (AVAILABLE → RESERVED → HANDED_OVER) — ["AVAILABLE","RESERVED","HANDED_OVER"]
PASS     historique identique pour les deux organisations
PASS     txIds de l’historique = transactions validées
Transactions : create c594c12ce3fd219f0360e2bdf5daeb1474b32ce701d83403df7867ca1ec1e541 · reserve 3bf4d20f077b46ee62fc2fbcf7f30f2625cfd647ab0fc7f916769d16e7e05c34 · confirm 91aa166bbc5e8f87ac6f4a11ccffb62c4f0fdc946c44671425c22df3bf2f751d

## 10. Réservations concurrentes
PASS  lot de test créé — LOT-DEMO-20261208191547-RACE-b81fc5
PASS  exactement une réservation validée — HTTP 200/409
PASS  l’autre reçoit TRANSACTION_CONFLICT ou INVALID_STATE — TRANSACTION_CONFLICT
PASS  historique : 2 entrées (création + réservation gagnante)

## 11. Validations et identités
PASS  quantité 0 → 400 VALIDATION_ERROR — HTTP 400 VALIDATION_ERROR
PASS  quantité négative → 400 VALIDATION_ERROR — HTTP 400 VALIDATION_ERROR
PASS  quantité décimale → 400 VALIDATION_ERROR — HTTP 400 VALIDATION_ERROR
PASS  quantité texte → 400 VALIDATION_ERROR — HTTP 400 VALIDATION_ERROR
PASS  id manquant → 400 VALIDATION_ERROR — HTTP 400 VALIDATION_ERROR
PASS  propriété en trop (ownerOrg) → 400 VALIDATION_ERROR — HTTP 400 VALIDATION_ERROR
PASS  création en double → 409 ALREADY_EXISTS — HTTP 409 ALREADY_EXISTS
PASS  utilisateur inconnu → 401 INVALID_DEMO_USER
PASS  en-tête X-Demo-User absent → 401 INVALID_DEMO_USER
PASS  lot inexistant → 404 NOT_FOUND

## Scénario principal (passage 2)
Lot : LOT-DEMO-20261208191548-R2-3329ee
PASS  2. atlas-amine crée le lot → 201 AVAILABLE — HTTP 201
PASS     transactionId réel et égal à lastTxId — tx e7dcc4a0f85239e0683a53623766cb18c112110dd60377814bb70a895944aa44
PASS     ownerOrg/createdBy dérivés du certificat
PASS  3. jadida-youssef lit des données identiques
PASS  4. atlas-salma réserve son propre lot → 403 FORBIDDEN — HTTP 403 FORBIDDEN
PASS     lot inchangé
PASS  5. jadida-youssef réserve → 200 RESERVED — tx 168ec2acaf1c71977fa60f458ade319e1ce581ed7fc0449ae2b49b0cb548beb6
PASS     reservedByOrg/User enregistrés, tx réelle
PASS  6. jadida-hiba réserve à nouveau → 409 INVALID_STATE — HTTP 409 INVALID_STATE
PASS     réservation inchangée
PASS  7. atlas-amine confirme le retrait → 403 FORBIDDEN — HTTP 403 FORBIDDEN
PASS  8. jadida-hiba confirme → 200 HANDED_OVER — tx c79d3455bbeed2dbe28e74324c42e300dd9f3d7384385fe2218d025841a406c8
PASS     quantité et createdAt préservés
PASS  9. les 4 utilisateurs (2 organisations) voient le même lot final
PASS     historique = 3 changements réussis (AVAILABLE → RESERVED → HANDED_OVER) — ["AVAILABLE","RESERVED","HANDED_OVER"]
PASS     historique identique pour les deux organisations
PASS     txIds de l’historique = transactions validées
Transactions : create e7dcc4a0f85239e0683a53623766cb18c112110dd60377814bb70a895944aa44 · reserve 168ec2acaf1c71977fa60f458ade319e1ce581ed7fc0449ae2b49b0cb548beb6 · confirm c79d3455bbeed2dbe28e74324c42e300dd9f3d7384385fe2218d025841a406c8

Résultat : TOUS LES CONTRÔLES RÉUSSIS
```
