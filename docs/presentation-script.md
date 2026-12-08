# Script de présentation — ReBuild (≈ 10 min)

Support : [docs/media/ReBuild-presentation.pptx](media/ReBuild-presentation.pptx) (14 diapositives).
Démonstration en direct : [docs/demo.md](demo.md). Plan B : [docs/media/ReBuild-demo.mp4](media/ReBuild-demo.mp4).

Répartition : **P1** Zakaria (réseau) · **P2** Ayyoub (chaincode) · **P3** MedAhouir (API) · **P4** nfcr7 (interface, démo).

---

## 1. Ouverture — P4 (≈ 1 min · diapos 1 à 3)

> « Sur un chantier, il reste presque toujours du matériel : des boîtes de carrelage, des poutres, de la ferraille.
> Aujourd’hui, ça finit souvent à la benne, ou ça s’échange par téléphone sans aucune trace.
>
> ReBuild est une place de marché entre deux entreprises du bâtiment : Atlas Construction et Jadida Bâtiment.
> Une entreprise **publie** un lot, l’autre le **réserve** en entier, puis **confirme l’enlèvement**.
> Et les deux voient **le même historique**, que personne ne peut modifier seul.
>
> Pour ça, nous avons utilisé Hyperledger Fabric : un registre partagé, gouverné par les deux entreprises. »

## 2. Architecture — P4 (≈ 30 s · diapo 4)

> « L’application a quatre couches, une par membre de l’équipe :
> le réseau Fabric, le chaincode qui contient les règles, l’API qui fait le pont, et l’interface web.
> Quand on clique sur “Réserver”, l’API signe la transaction avec le certificat de l’utilisateur,
> les peers **des deux organisations** l’approuvent, l’orderer la range dans un bloc,
> et l’API attend la validation avant de répondre. »

## 3. Le réseau — P1 (≈ 1 min 30 · diapo 5)

> « Le réseau part du Test Network officiel de Fabric 2.5, en version épinglée.
> Il contient deux organisations, Org1 pour Atlas et Org2 pour Jadida, chacune avec son peer et sa CA,
> un orderer Raft et un canal unique : `reuse-channel`.
>
> **Nos choix :**
> - **Deux organisations distinctes**, parce que c’est tout l’intérêt : aucune entreprise ne contrôle seule le registre.
> - **Politique d’approbation AND(Org1, Org2)** : une écriture n’est valide que si les deux peers l’ont exécutée et
>   signée. Un peer seul ne peut pas tricher.
> - **Historique activé sur les peers**, pour pouvoir relire chaque version d’un lot.
> - **Quatre identités enregistrées auprès des CA**, avec un attribut `appUserId` dans le certificat : l’identité
>   vient de la cryptographie, pas d’un champ que l’utilisateur pourrait inventer.
> - **Scripts reproductibles** : bootstrap avec vérification SHA-256 des binaires, démarrage, statut, enrôlement,
>   déploiement. N’importe quel membre peut recréer le réseau à l’identique. »

## 4. Le chaincode — P2 (≈ 2 min · diapos 6 et 7)

> « Le chaincode `material-market` est écrit en TypeScript. Il expose six transactions :
> CreateLot, ListLots, ReadLot, ReserveLot, ConfirmPickup et GetLotHistory.
>
> Un lot passe par trois états : **Disponible → Réservé → Retiré**. Aucun autre chemin n’est possible.
>
> **Nos choix :**
> - **Le chaincode ne fait confiance à personne** : l’organisation et l’utilisateur sont lus dans le certificat
>   (`clientIdentity`), jamais dans la requête. On ne peut pas publier au nom d’une autre entreprise.
> - **Les règles métier sont dans le chaincode, pas dans l’interface** : on ne réserve pas son propre lot, et seule
>   l’entreprise qui a réservé peut confirmer l’enlèvement — n’importe quel collègue de cette entreprise.
> - **Validation stricte** : champs autorisés seulement, catégories et unités fixes, quantité entière positive.
> - **Déterminisme** : les dates viennent de l’horodatage de la proposition (`getTxTimestamp`), pas de l’horloge du
>   peer. Sinon les deux peers produiraient des résultats différents et la transaction serait rejetée.
> - **Erreurs normalisées** avec un préfixe : VALIDATION_ERROR, FORBIDDEN, NOT_FOUND, ALREADY_EXISTS, INVALID_STATE.
>
> **Diapo 7 — la concurrence.** Si deux personnes réservent le même lot au même moment, les deux transactions lisent
> la même version du lot. Fabric vérifie les versions au moment du commit (MVCC) : la première passe, la seconde est
> invalidée. Il y a toujours **un seul gagnant**. Nous l’avons vérifié : réponses 200 et 409. »

## 5. L’API — P3 (≈ 1 min 30 · diapo 8)

> « L’API est en Node.js avec Express et la bibliothèque officielle Fabric Gateway.
> Elle a sept routes : lire, lister, historique, créer, réserver, confirmer.
>
> **Nos choix :**
> - **Fabric Gateway** plutôt que l’ancien SDK : c’est l’API recommandée depuis Fabric 2.4, plus simple et plus sûre.
> - **Les certificats restent sur le serveur.** Le navigateur envoie seulement l’en-tête `X-Demo-User` pour choisir
>   l’une des quatre identités. C’est un sélecteur de démonstration, assumé comme tel : en production, ce serait une
>   vraie authentification.
> - **On attend le commit** avant de répondre. Une transaction approuvée mais invalidée au commit n’est jamais
>   présentée comme un succès : elle devient `409 TRANSACTION_CONFLICT`.
> - **Codes HTTP clairs** : 400 validation, 401 utilisateur inconnu, 403 interdit, 404 introuvable, 409 conflit,
>   503/504 réseau indisponible ou trop lent. Aucune erreur brute de Fabric ni clé privée n’apparaît dans les logs. »

## 6. L’interface et la démonstration — P4 (≈ 3 min · diapos 9 et 10, puis démo)

> « L’interface est en React avec TypeScript. Elle affiche **uniquement l’action permise** à l’utilisateur courant,
> et chaque succès montre son **identifiant de transaction** Fabric.
>
> **Nos choix :**
> - **L’identifiant du lot est généré une seule fois** et conservé si on réessaie : un double clic ou une coupure
>   réseau ne crée jamais de doublon.
> - **Résultat incertain** (coupure, délai dépassé) : on relit le registre au lieu de deviner.
> - **Changement d’identité** : les requêtes en cours sont annulées, pour ne jamais afficher les données d’Amine
>   à Hiba.
> - **Accessibilité** : navigation au clavier, contrastes, et une image fixe à la place de l’animation 3D sur mobile
>   ou si l’utilisateur préfère réduire les animations. »

**Démo en direct** (suivre [demo.md](demo.md)) : Amine publie → Youssef réserve → Salma tente de réserver son propre
lot (refusé) → Hiba confirme l’enlèvement → historique avec les trois transactions.

## 7. Méthode, licences, conclusion — P1 ou P4 (≈ 1 min · diapos 11 à 14)

> « Nous avons commencé par écrire un **contrat partagé** (`docs/contracts.md`) : noms, champs, codes d’erreur.
> Chacun a ensuite développé sur sa branche, avec ses tests : 13 pour le chaincode, 19 pour l’API, 20 pour
> l’interface. Puis nous avons tout fusionné et lancé le script d’acceptation sur le vrai réseau : 54 contrôles réussis.
>
> Toutes les briques sont libres : Apache 2.0 pour Fabric, MIT pour React, Express et three.js ;
> le modèle 3D est gratuit, et les sons du camion sont générés par le navigateur.
>
> **Limites, en toute honnêteté :** les identités sont choisies dans un menu, sans connexion ; l’enlèvement est une
> **déclaration** de l’entreprise, pas une preuve physique ; on échange des lots entiers.
> **Suite possible :** vraie authentification, photos des lots, réservation partielle, plus d’entreprises.
>
> Vos surplus construisent demain. Merci. »

---

## Questions probables du jury

| Question | Réponse courte |
| --- | --- |
| Pourquoi une blockchain et pas une base de données ? | Deux entreprises qui ne se font pas confiance : aucune ne doit pouvoir modifier seule l’historique. Fabric partage le registre et impose l’accord des deux. |
| Pourquoi Fabric et pas Ethereum ? | Réseau privé entre entreprises connues, identités certifiées par CA, pas de cryptomonnaie ni de frais de transaction. |
| Que se passe-t-il si un peer est arrêté ? | Avec AND(Org1, Org2), les écritures échouent (503/504) : c’est voulu, aucune écriture sans l’accord des deux. Les lectures restent possibles sur le peer disponible. |
| Comment empêchez-vous Atlas de réserver son propre lot ? | Le chaincode lit l’organisation dans le certificat et refuse : 403 FORBIDDEN. L’interface ne propose même pas le bouton. |
| Et si deux utilisateurs réservent en même temps ? | Contrôle de version MVCC de Fabric : un seul commit réussit, l’autre reçoit 409. |
| Le registre prouve-t-il que le matériel a été récupéré ? | Non : il prouve **qui a déclaré** l’enlèvement et quand. C’est une limite assumée. |
| Pourquoi un sélecteur d’identité ? | Pour démontrer quatre utilisateurs sur une seule machine. Les vrais certificats sont côté serveur ; seule l’authentification de l’humain est simplifiée. |

---

## Le jour J : redémarrer

Dans Ubuntu (WSL), depuis `~/rebuild` :

```bash
./scripts/network-start.sh && ./scripts/network-status.sh     # relance les conteneurs existants, registre conservé
(cd backend && npm start)                                      # API sur 127.0.0.1:3001
```

Sous Windows, dans `frontend/` : `npm run preview` (build déjà configuré pour l’API réelle), puis ouvrir
**http://localhost:5173**.
