# Sprint 6 — Voir ce qui ne rentre pas, et quoi faire

**13 pts engagés le 2 janvier 2027** ([décisions 73 et 76](../decisions.md)). Aucune dépense.

**Objectif.** L’utilisateur voit ce qui bloque, de combien de millimètres, et applique une solution en un clic ([décision 72](../decisions.md)).

## Contenu

| Ordre | Story | Voie | Points | Résultat vérifiable |
|---|---|---|---:|---|
| 1 | [US-014](../archive/stories/US-014.md) [3D] | STANDARD | 3 | Un objet qui dépasse est mesuré, avec le côté et les mm. |
| 2 | [US-015](../archive/stories/US-015.md) [3D] | STANDARD | 5 | Chevauchements, bureau trop plein et place devant le clavier sont détectés. |
| 3 | [US-017](../archive/stories/US-017.md) [UI][3D] | STANDARD | 5 | Verdict, liste des problèmes, objets surlignés et solutions en un clic. |

## Méthode

- GPT code. Claude rédige les consignes, relit, teste et ouvre les PR.
- US-014 et US-015 partagent le moteur `core/fit` ([ADR-3D-06](../architecture/ADR-3D-06.md)) et se suivent. Elles ne changent rien à l’écran.
- US-017 branche le moteur à l’interface. C’est à ce moment que l’ajout cesse d’être refusé faute de place.
- Conception validée avant le code : [maquette](../design/ui/maquettes/US-017.html), [UX](../design/ux/stories/US-017.md).

## Points à surveiller

- Une solution n’est proposée que si le moteur a vérifié qu’elle supprime le problème.
- Une fausse alerte coûte autant qu’une alerte manquée : clavier sur tapis, écran au-dessus d’un objet bas et bras au bord doivent rester muets.
- Recalcul sous 100 ms avec 20 objets, et 60 images/s pendant un glisser avec le surlignage.
- Les plafonds de poids sont relevés avec US-017 si nécessaire ([décision 74](../decisions.md)).

## Board

| Story | Statut | Cycles | PR |
|---|---|---|---|
| US-014 | DONE | 0 / 3 | [#75](https://github.com/rolkapone/P152/pull/75) |
| US-015 | DONE | 0 / 3 | [#76](https://github.com/rolkapone/P152/pull/76) |
| US-017 | DONE | 1 / 3 | [#77](https://github.com/rolkapone/P152/pull/77) |

## Démo pour la revue

1. À la racine du projet, lancer `pnpm dev`, puis ouvrir l’adresse affichée dans un navigateur de bureau.
2. Choisir le bureau de 100 × 60 cm. Dans « Objects », ajouter Monitor, Keyboard, puis un deuxième Monitor.
3. Lire le verdict, cliquer dessus, puis sur « Show ».
4. Appliquer une solution, vérifier le résultat, puis « Undo ».
5. Saisir le clavier et le déplacer hors du bureau : la zone qui dépasse se hachure en direct.

## Mesures

- Tests unitaires : 1 183 réussis. Tests navigateur des alertes et de l’ajout d’objets : 54 réussis en 1366 et 1920 px, deux thèmes, clavier, axe, reflow à 200 %. Les 102 autres parcours réussissent en 1366 px.
- Glisser avec 20 objets et des alertes : environ 238 images/s sur RTX 5070, recalcul de 0,5 ms au plus.
- Calcul des solutions : jusqu’à 5 ms par alerte avec 50 objets, fait au repos et seulement pour les alertes visibles.
- Poids : index 200,9 kB gz sur 215, SceneCanvas 269,8 sur 310 ([ADR-APP-11](../architecture/ADR-APP-11.md)).
- Sécurité des Sprints 5 et 6 : **PASS**, aucun constat. Revue du diff `1ef204a..504e191` par GPT, en lecture seule, en plus des contrôles de la CI.
- Non vérifié : lecteur d’écran réel, zoom natif du navigateur, ordinateur de milieu de gamme.

## Revue

**Sprint validé par le PO le 2 janvier 2027** ([décision 77](../decisions.md)) : 13 / 13 pts.

## Rétro

**Ce qui a marché.** La maquette validée avant le code a évité tout aller-retour sur l’aspect. L’essai d’un petit bureau avec 10 objets a montré un excès de marques que les captures prévues ne couvraient pas.

**Difficultés.** Au-delà de trois erreurs, les marques se superposaient. Seul l’objet sélectionné garde maintenant ses hachures et ses cotes. Quelques phrases anglaises étaient incorrectes avec « Speakers » ou des objets numérotés.

| Action pour le Sprint 7 | Responsable |
|---|---|
| Essayer chaque écran avec un cas chargé, en plus des cas de la maquette. | QA |
| Relire les textes avec des noms au pluriel et des objets numérotés. | UX |
