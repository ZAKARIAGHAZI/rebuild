# Ressources de l’interface — provenance, licences, préparation

Toutes les ressources sont servies depuis `frontend/public/` et référencées par des chemins relatifs à la racine du site
(`/brand/…`, `/models/…`). Aucune ressource n’est chargée depuis un CDN au moment de l’exécution.

| Fichier | Origine | Licence / statut | Transformation |
| --- | --- | --- | --- |
| `public/brand/rebuild-logo-512.jpg` | Logo ReBuild fourni par l’équipe (Youssef), `references/Gemini_Generated_Image_….jpeg` | Propriété du projet | Réduit à 512 px |
| `public/brand/rebuild-emblem-96.png`, `public/favicon.png` | Même logo | Propriété du projet | Emblème recadré, fond rendu transparent par seuillage (Pillow), 96 px et 64 px |
| `public/fonts/ClashDisplay-Semibold.woff2`, `GeneralSans-{Regular,Medium,Semibold}.woff2` | [Fontshare](https://www.fontshare.com) — Indian Type Foundry | [ITF Free Font License (FFL)](https://www.fontshare.com/licenses/itf-ffl) : usage personnel et commercial gratuit, y compris l’intégration web | Fichiers officiels téléchargés depuis l’API CSS Fontshare et auto-hébergés (`src/styles/fonts.css`) |
| `public/models/kraz-250-dump-truck.glb` | « KrAZ-250 Dump Truck », archive `kraz-250-dump-truck.zip` fournie par l’équipe | Modèle gratuit, sans obligation de crédit (confirmé par l’équipe le 2026-12-08) | Préparé avec Blender 5.3 (`tools/blender-export-truck.py`) |
| `public/landing/truck-poster.webp` | Rendu de la scène 3D ci-dessus (dernière image de l’animation) | Dérivé du modèle 3D | Capture navigateur, fond transparent, WebP 82 % |
| Sons | Synthétisés à l’exécution par `src/landing/truckSound.ts` (Web Audio API) | Aucun fichier tiers | Moteur diesel, bip de recul, vérin hydraulique, sable |
| Décodeur Draco | Fourni par three.js (`three/examples/jsm/libs/draco/gltf`), émis par Vite | Apache 2.0 (Google) | Aucune |

Bibliothèques npm (versions exactes dans `package.json`/`package-lock.json`) : React, React Router, three.js, Vite,
Vitest, Testing Library, oxlint, jsdom — toutes sous licence MIT ou équivalente libre.

## Modèle 3D : préparation

`tools/blender-export-truck.py` (exécuté en arrière-plan, `blender -b kraz_250_dump_truck.blend --python tools/blender-export-truck.py -- sortie.glb`) :

1. supprime l’habitacle (tableau de bord, pédales, aiguilles, téléphone, etc.) et les plaques d’immatriculation ukrainiennes ;
2. applique les transformations, regroupe chaque pneu avec sa jante (`wheel_{front,middle,rear}_{L,R}`, pivot au centre) ;
3. place le pivot de la benne (`bed`) sur la charnière arrière et celui du vérin (`piston`) sur sa base ;
4. fusionne les pièces fixes en `chassis` ;
5. réduit les textures à 1024 px, exporte en GLB avec textures WebP et compression Draco.

Résultat : 1,1 Mo, ~56 500 faces (source : `.blend` 13 Mo + 18 Mo de textures). Dans le navigateur, les teintes de la
cabine et de la benne sont rapprochées de l’orange de la charte (#F77316).

## Licence du camion

Selon l’équipe (confirmation du 2026-12-08), le modèle « KrAZ-250 Dump Truck » a été téléchargé comme modèle gratuit
sans obligation d’attribution. L’archive d’origine ne contenait aucun fichier de licence. Le nom du modèle est conservé
ici par transparence ; aucune mention n’est exigée sur le site.
