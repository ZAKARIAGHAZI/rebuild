# ReBuild — démonstration (10 minutes)

## Préparation (avant la séance)

1. Réseau, enrôlement, chaincode, API et interface démarrés selon le [README](../README.md).
2. `scripts/demo.sh` exécuté une fois : tous les contrôles réussis, sortie enregistrée dans `docs/evidence/`.
3. Navigateur ouvert sur <http://localhost:5173>, son de l’ordinateur activé, zoom 100 %.
4. Un terminal prêt avec : `curl -sS -H 'X-Demo-User: jadida-hiba' http://127.0.0.1:3001/api/lots/<ID>/history`.
5. Vérifier que le bandeau jaune « données fictives » est **absent** (`VITE_USE_FIXTURES=false`).

## Déroulé

### 1. Problème et acteurs — 1 min · *Personne 4*

- Accueil : laisser jouer l’animation (camion qui recule et déverse). Activer le son avec le bouton en bas à droite.
- « Sur chaque chantier il reste des matériaux. Deux entreprises, Atlas Construction et Jadida Bâtiment, veulent se
  les échanger et garder une trace que **ni l’une ni l’autre** ne peut modifier seule. »
- Montrer « Comment ça marche » : publier, réserver le lot entier, confirmer le retrait.

### 2. Architecture Fabric et les quatre utilisateurs — 2 min · *Personne 1*

- Schéma du [document de conception](design.md#4-architecture) : 2 organisations, 1 peer chacune, orderer, 2 CA,
  canal `reuse-channel`.
- `./scripts/network-status.sh` : conteneurs en marche.
- Politique d’endossement `AND('Org1MSP.peer','Org2MSP.peer')` : toute écriture est signée par les deux entreprises.
- Les 4 identités enrôlées avec l’attribut `appUserId` ; montrer le sélecteur « Identité de démo » et préciser que
  c’est un **sélecteur de démonstration locale**, les clés restant sur le serveur.

### 3. Création, réservation, refus, retrait, historique — 4 min · *Personne 4, avec Personnes 2 et 3*

1. Identité **Amine — Atlas Construction** → « Proposer un lot » : *20 boîtes de carrelage*, Carrelage, El Jadida,
   20, Boîtes → « Publier le lot ». Pendant l’envoi, le bouton affiche « Publication en cours… » et le sélecteur est
   bloqué. Montrer l’**identifiant de transaction validé**.
2. « Voir le lot et son historique » : statut **Disponible**, une transaction « Lot publié ».
3. Passer à **Salma — Atlas Construction** : aucune action de réservation proposée (même entreprise). *Personne 2* :
   « même en appelant l’API directement, le chaincode répond `FORBIDDEN` » — le montrer avec
   `curl -X POST … -H 'X-Demo-User: atlas-salma' …/reserve -d '{}'` → 403.
4. Passer à **Youssef — Jadida Bâtiment**, puis **copier l’adresse de la fiche dans un second onglet** (même
   identité, lot encore « Disponible »). Dans le premier onglet → « Réserver le lot » → **Réservé**, nouvelle transaction.
5. **Action refusée en direct** : dans le second onglet (ouvert avant la réservation, lot encore affiché
   « Disponible »), cliquer « Réserver le lot » → message « Le statut du lot a changé » (`INVALID_STATE`, 409), puis
   la page se recharge et affiche la réservation réelle.
6. Passer à **Hiba — Jadida Bâtiment** (collègue de Youssef) → « Confirmer le retrait » → **Retiré**.
7. Historique : trois transactions (publié par Amine, réservé par Youssef, retrait confirmé par Hiba), chacune avec
   date et `txId`. Rappeler que le retrait est une **déclaration authentifiée** de Hiba, pas une constatation
   physique.

### 4. Le même registre vu par les deux organisations — 2 min · *Personne 3*

- Passer successivement à Amine (Org1) puis Hiba (Org2) sur la fiche du lot : mêmes données, mêmes `txId`.
- Terminal : `curl` de l’historique avec `X-Demo-User: atlas-amine` puis `jadida-hiba` : réponses identiques, lues via
  le peer de chaque organisation.
- Relier l’action à la chaîne : bouton → `POST /api/lots/:id/confirm-pickup` → Fabric Gateway → `ConfirmPickup` exécuté
  par les deux peers → orderer → validation → l’API attend le *commit* avant de répondre → l’interface affiche le
  `txId` et relit le registre.

### 5. Tests et limites — 1 min · *Personne 2 (tests), Personne 4 (limites)*

- `scripts/demo.sh` : scénario complet, 2 passages avec identifiants nouveaux, conflit de réservations concurrentes
  (une seule validée), erreurs de validation, utilisateur inconnu. Tests unitaires de chaque composant.
- Limites : démonstration sur un poste, sélecteur d’identité sans authentification, lot entier uniquement, pas de
  prix ni de paiement, le retrait reste une déclaration.

## Textes de chaque membre (≈ 30–60 s)

**Personne 1 — réseau.** « J’ai monté le réseau à partir du Test Network officiel de Fabric 2.5.16 : deux
organisations avec chacune son peer et sa CA, un orderer, le canal `reuse-channel`. Les scripts `network-*.sh` le
démarrent, enrôlent les quatre utilisateurs avec l’attribut `appUserId` et déploient le chaincode avec une politique
qui exige l’endossement des deux organisations. Toutes les versions sont épinglées dans `docs/versions.md`. »

**Personne 2 — chaincode.** « Le contrat `MaterialMarketContract` contient les règles : on ne réserve pas son propre
lot, seul un lot disponible peut être réservé, seule l’entreprise qui a réservé confirme le retrait. L’entreprise et
l’utilisateur viennent du certificat, jamais de la requête. Le lot est lu et écrit dans la même transaction, donc la
validation MVCC empêche deux réservations simultanées. »

**Personne 3 — API.** « L’API Express traduit chaque route en appel Fabric Gateway avec l’identité choisie. Pour une
écriture, elle attend la validation du bloc avant de répondre : un succès affiché est une transaction réellement
inscrite. Si le résultat est inconnu, elle répond 504 au lieu de deviner, et les erreurs du chaincode deviennent des
codes HTTP stables. »

**Personne 4 — interface et démonstration.** « L’interface affiche, pour chaque identité, uniquement l’action permise,
mais laisse visibles les refus du chaincode si l’état a changé entre-temps. Elle montre les vrais identifiants de
transaction et l’historique du registre. Un changement d’identité annule les requêtes en cours pour qu’aucune réponse
ancienne n’écrase l’écran. Le script `scripts/demo.mjs` rejoue tout le scénario d’acceptation. »

## Plan B

- API ou réseau indisponible : l’interface affiche « API injoignable » ou « Réseau Fabric indisponible ». Montrer la
  dernière sortie de `scripts/demo.sh` dans `docs/evidence/` et les captures.
- Animation lente sur le PC de la salle : elle passe automatiquement à l’image finale ; le bouton « Rejouer » reste
  disponible.
