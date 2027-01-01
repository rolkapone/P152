# Sprint 5 — Accessoires, propriétés et déplacement des objets

**15 pts engagés le 1er janvier 2027** ([décision 66](../decisions.md)). Aucune dépense.

**Objectif.** Compléter le setup avec un bras d’écran, des enceintes, une lampe et un support manette, puis régler et déplacer chaque objet.

## Engagement

| Ordre | Story | Voie | Points | Résultat vérifiable |
|---|---|---|---:|---|
| 1 | [US-009](../stories/US-009.md) [3D] | STANDARD | 5 | Quatre accessoires aux bonnes dimensions, un écran monté sur un bras. |
| 2 | [US-011](../stories/US-011.md) [UI] | STANDARD | 5 | Dimensions, position et rotation modifiables dans le panneau. |
| 3 | [US-012](../stories/US-012.md) [3D] | STANDARD | 5 | Objets déplacés à la souris, avec magnétisme et cotes. |

## Méthode

- GPT code. Claude rédige les consignes, relit le code, lance les tests et ouvre les PR.
- US-009 avance en lots. Le PO donne son avis sur une capture du bras dans l’app avant les trois autres accessoires.
- US-011 peut avancer en parallèle dans un dossier séparé. US-012 commence après US-009 et US-011.
- Conception validée avant le code : [fiche 3D](../design/3d/US-009.md), [maquette](../design/ui/maquettes/US-011-012.html), UX d’[US-011](../design/ux/stories/US-011.md) et d’[US-012](../design/ux/stories/US-012.md).

## Points à surveiller

- Un écran placé à la main n’est jamais décalé par un ajout.
- Un écran n’en cache jamais un autre, et une tour ne cache jamais un écran.
- Le poids de l’interface est proche du plafond : 185,1 kB gz sur 195.

## Board

| Story | Statut | Cycles | PR |
|---|---|---|---|
| US-009 | IN REVIEW (fusionnée, critères à pointer) | 3 / 3 | [#64](https://github.com/rolkapone/P152/pull/64), [#67](https://github.com/rolkapone/P152/pull/67) |
| US-011 | IN REVIEW (fusionnée, critères à pointer) | 0 / 3 | [#69](https://github.com/rolkapone/P152/pull/69) |
| US-012 | IN REVIEW (PR ouverte) | 0 / 3 | [#70](https://github.com/rolkapone/P152/pull/70) |

## Démo pour la revue

1. À la racine du projet, lancer `pnpm dev`, puis ouvrir l’adresse affichée dans un navigateur de bureau.
2. Dans « Objects », ajouter Monitor, Keyboard, Mouse, Speakers et Desk lamp.
3. Saisir le clavier dans la scène et le déplacer. Lire les distances aux bords, maintenir Maj, puis appuyer sur Échap avant de relâcher.
4. Dans Properties, passer l’écran de 27 à 34 pouces. Ajouter Monitor arm et choisir ce bras dans Mount.
5. Ajouter un deuxième écran : celui qui a été placé à la main ne bouge pas.

## Mesures

- Glisser avec 20 objets en 1366 × 768 : 60 images/s, 95ᵉ centile à 17,6 ms, aucun écart au-delà de 33 ms, sur deux mesures. Chromium sans fenêtre, plafonné à 60, sur RTX 5070. Aucune mesure sur un ordinateur de milieu de gamme.
- Poids : index 192,2 kB gz sur 195, SceneCanvas 268,0 sur 295.
