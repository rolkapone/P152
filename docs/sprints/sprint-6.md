# Sprint 6 — Voir ce qui ne rentre pas, et quoi faire

**13 pts engagés le 2 janvier 2027** ([décisions 73 et 76](../decisions.md)). Aucune dépense.

**Objectif.** L’utilisateur voit ce qui bloque, de combien de millimètres, et applique une solution en un clic ([décision 72](../decisions.md)).

## Contenu

| Ordre | Story | Voie | Points | Résultat vérifiable |
|---|---|---|---:|---|
| 1 | [US-014](../stories/US-014.md) [3D] | STANDARD | 3 | Un objet qui dépasse est mesuré, avec le côté et les mm. |
| 2 | [US-015](../stories/US-015.md) [3D] | STANDARD | 5 | Chevauchements, bureau trop plein et place devant le clavier sont détectés. |
| 3 | [US-017](../stories/US-017.md) [UI][3D] | STANDARD | 5 | Verdict, liste des problèmes, objets surlignés et solutions en un clic. |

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
| US-017 | IN REVIEW | 0 / 3 | — |
