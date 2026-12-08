# ReBuild — document de conception

*Plateforme de réservation et de traçabilité des surplus de matériaux de chantier entre entreprises avec Hyperledger Fabric.*

## 1. Problème

Sur un chantier, il reste presque toujours des matériaux : boîtes de carrelage non ouvertes, chutes de bois de
coffrage, fers à béton, sacs de ciment. Ils sont stockés, puis souvent jetés, alors qu’une autre entreprise proche en
aurait l’usage. L’échange se fait aujourd’hui par téléphone ou messagerie : personne ne sait avec certitude si un lot
est encore disponible, qui l’a réservé, ni s’il a vraiment été enlevé. En cas de désaccord, chaque entreprise n’a que
ses propres notes.

ReBuild propose un registre **commun** des lots, de leur réservation et de leur retrait, tenu conjointement par les
entreprises concernées, sans qu’aucune d’elles ne contrôle seule l’historique.

## 2. Acteurs

| Acteur | Organisation Fabric | Utilisateurs de démonstration |
| --- | --- | --- |
| Atlas Construction | `Org1MSP` | `atlas-amine`, `atlas-salma` |
| Jadida Bâtiment | `Org2MSP` | `jadida-youssef`, `jadida-hiba` |

Chaque entreprise peut **publier** ses surplus et **réserver** ceux de l’autre. Les permissions sont définies au niveau
de l’entreprise : un collègue de l’entreprise qui a réservé peut confirmer le retrait.

## 3. Pourquoi Hyperledger Fabric

- **Plusieurs parties, pas de tiers de confiance.** Les deux entreprises exploitent chacune un peer ; aucune ne peut
  réécrire seule l’historique.
- **Réseau permissionné.** Seules des identités émises par les autorités de certification (CA) des deux organisations
  peuvent lire et écrire ; les données ne sont pas publiques.
- **Règles métier exécutées par tous.** Le chaincode `MaterialMarketContract` est exécuté par les peers des deux
  organisations ; la politique d’endossement `AND('Org1MSP.peer','Org2MSP.peer')` exige leurs deux signatures pour
  toute écriture.
- **Historique vérifiable.** L’historique des clés (`GetHistoryForKey`) restitue chaque version validée du lot avec son
  identifiant de transaction et son horodatage.
- **Concurrence maîtrisée.** La validation MVCC de Fabric invalide une transaction dont les lectures sont devenues
  obsolètes : deux réservations simultanées du même lot ne peuvent pas réussir toutes les deux.

Une base de données partagée hébergée par l’une des entreprises ne donnerait pas ces garanties à l’autre.

## 4. Architecture

```
Navigateur (React/Vite, :5173)
   │  HTTP JSON + en-tête X-Demo-User
   ▼
API Express (Node, 127.0.0.1:3001) ── identités enrôlées (certificats + clés, côté serveur uniquement)
   │  Fabric Gateway (gRPC/TLS)
   ▼
peer0.org1 (Atlas)  ◄──── canal reuse-channel ────►  peer0.org2 (Jadida)
        └──────────── orderer (Raft) ─────────────┘
   chaincode material-market · contrat MaterialMarketContract
   CA Org1 / CA Org2 (enrôlement des 4 utilisateurs, attribut appUserId)
```

- **Réseau** (Personne 1) : Fabric Test Network officiel, 2 organisations, 1 peer chacune, 1 orderer, 2 CA, canal
  `reuse-channel`, historique activé ; matériel généré sous `.local/` (ignoré par Git).
- **Chaincode** (Personne 2) : TypeScript, `fabric-contract-api` 2.5.8.
- **API** (Personne 3) : Express, `@hyperledger/fabric-gateway` 1.13.0. Les lectures sont des *evaluate*, les
  écritures des *submit* dont l’API attend le statut de validation (*commit*) avant de répondre.
- **Interface** (Personne 4) : React 19, TypeScript, Vite ; three.js pour l’animation d’accueil.

Parcours d’une réservation : l’utilisateur clique « Réserver le lot » → `POST /api/lots/:id/reserve` avec
`X-Demo-User` → l’API choisit l’identité enrôlée correspondante → proposition envoyée aux deux peers, qui exécutent
`ReserveLot` → endossements → orderer → validation et écriture dans le registre des deux peers → l’API renvoie le lot
mis à jour et l’identifiant de transaction validé → l’interface l’affiche et relit le lot et son historique.

## 5. Modèle de données

Clé du registre : `lot:<id>`. Document `MaterialLot` (JSON, sérialisation déterministe) :

| Champ | Type | Règle |
| --- | --- | --- |
| `docType` | `"materialLot"` | constant |
| `id` | texte | `^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$`, choisi par le client, unique |
| `title` | texte | 1–120 caractères après suppression des espaces |
| `description` | texte | ≤ 1000 caractères, `""` par défaut |
| `category` | énumération | `tiles` (carrelage), `wood` (bois), `metal` (métal), `other` (autre) |
| `quantity` | entier | entier positif sûr, conservé à chaque transition |
| `unit` | énumération | `box`, `piece`, `kg`, `m2` |
| `location` | texte | 1–120 caractères |
| `ownerOrg`, `createdBy` | texte | déduits du certificat à la création |
| `reservedByOrg`, `reservedByUser` | texte ou `null` | renseignés par `ReserveLot` |
| `confirmedBy` | texte ou `null` | renseigné par `ConfirmPickup` |
| `status` | énumération | `AVAILABLE` (Disponible), `RESERVED` (Réservé), `HANDED_OVER` (Retiré) |
| `createdAt`, `updatedAt` | date ISO UTC | horodatage de la proposition de transaction |
| `lastTxId` | texte | identifiant de la dernière transaction ayant modifié le lot |

Historique : `LotHistoryEntry { txId, timestamp, isDelete, value }`, dans l’ordre chronologique du registre.

## 6. Règles métier

| Opération | Qui | Condition | Effet |
| --- | --- | --- | --- |
| `CreateLot` | tout utilisateur | identifiant inédit, données valides | lot `AVAILABLE` au nom de son entreprise |
| `ListLots`, `ReadLot`, `GetLotHistory` | tout utilisateur | — | lecture |
| `ReserveLot` | utilisateur de **l’autre** entreprise | lot `AVAILABLE` | `RESERVED`, réservation enregistrée |
| `ConfirmPickup` | utilisateur de l’entreprise **qui a réservé** | lot `RESERVED` | `HANDED_OVER`, `confirmedBy` enregistré |

Erreurs : `VALIDATION_ERROR` (400), `FORBIDDEN` (403), `NOT_FOUND` (404), `ALREADY_EXISTS` / `INVALID_STATE` /
`TRANSACTION_CONFLICT` (409), `FABRIC_UNAVAILABLE` (503), `TRANSACTION_OUTCOME_UNKNOWN` (504). Le lot est toujours
réservé **en entier** dans cette première version.

**Concurrence et reprise.** Le chaincode lit et écrit la clé du lot dans la même transaction : si deux réservations
partent en même temps, la validation MVCC n’en garde qu’une, l’autre reçoit `TRANSACTION_CONFLICT` (ou
`INVALID_STATE` si elle arrive après). Si la réponse d’une écriture se perd, le résultat est **incertain** :
l’interface relit le lot et son historique et l’explique avant toute nouvelle tentative. Pour la création, l’interface
génère l’identifiant **une fois par tentative** et le **conserve** lors d’un nouvel essai : un lot déjà enregistré est
alors détecté (`ALREADY_EXISTS` puis relecture), jamais dupliqué.

## 7. Modèle d’identité

- Les quatre utilisateurs sont enrôlés auprès de la CA de leur organisation, avec l’attribut de certificat
  `appUserId` égal à leur identifiant.
- Le chaincode déduit **l’organisation** du MSP de l’identité Fabric authentifiée et **l’utilisateur** de l’attribut
  `appUserId` ; il vérifie que le couple utilisateur/organisation est autorisé. Une requête ne peut pas déclarer son
  propre propriétaire ou auteur (propriétés supplémentaires refusées).
- Les certificats et clés privées restent **côté serveur**. Le navigateur n’envoie que l’en-tête `X-Demo-User`, qui
  sélectionne l’une des quatre identités déjà enrôlées.
- **Ce sélecteur est un dispositif de démonstration locale**, pas une authentification : quiconque accède à l’API peut
  choisir n’importe lequel des quatre utilisateurs. L’API écoute donc uniquement sur `127.0.0.1`.

## 8. Ce que Fabric prouve — et ce qu’il ne prouve pas

Fabric enregistre des **déclarations authentifiées** : « l’utilisateur `jadida-hiba`, de Jadida Bâtiment, a déclaré
le retrait du lot `LOT-…` à telle heure », avec la garantie que les deux organisations ont validé la transaction et que
l’historique n’a pas été modifié depuis. Fabric **ne constate pas** l’enlèvement physique des matériaux : la
confirmation de retrait est faite par un participant. Si quelqu’un déclare faussement un retrait, le registre conserve
la trace de qui l’a déclaré, ce qui permet de régler le litige, mais ne l’empêche pas.

## 9. Interface

- Accueil : animation 3D d’un camion-benne orange (recul, arrêt, levée de la benne, sable déversé, ~8 s, lecture
  unique), son facultatif désactivé par défaut, image fixe pour `prefers-reduced-motion`, les mobiles et les appareils
  lents ; boutons « Voir les offres » et « Proposer un lot » toujours accessibles.
- Espace entreprise : sélecteur d’identité, liste des lots (filtres statut/catégorie/entreprise), formulaire de
  création, fiche du lot avec l’action permise et l’historique des transactions (statut, auteur, date, `txId`).
- Après une écriture validée, l’identifiant réel de la transaction est affiché et les données sont relues. Un
  changement d’identité recharge toutes les vues et annule les requêtes en cours ; il est bloqué pendant une écriture.
- Charte : palette du logo (bleu #243E85, orange #F77316, ardoise #1E2A3C), Clash Display et General Sans,
  libellés et états accessibles (focus visible, régions `aria-live`, `aria-invalid`).

## 10. Limites de la démonstration locale

- Un seul poste héberge tout le réseau dans Docker ; 1 peer par organisation, 1 orderer : pas de tolérance aux pannes.
- Sélecteur d’identité sans authentification (voir §7) ; pas de gestion de comptes ni de révocation.
- Réservation du lot entier uniquement ; pas de prix, de paiement, d’annulation de réservation ni de photos.
- Le retrait est une déclaration (voir §8).
- Les données de démonstration s’accumulent ; la remise à zéro est une commande explicite (`scripts/network-reset.sh`).
