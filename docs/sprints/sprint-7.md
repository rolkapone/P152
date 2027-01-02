# Sprint 7 — Corriger, annuler et retrouver son setup

**14 pts engagés le 2 janvier 2027** ([décision 78](../decisions.md)), d’après la [maquette validée](../design/ui/maquettes/sprint-7.html). Aucune dépense.

**Objectif.** L’utilisateur ajuste vraiment son agencement : il retire, copie et tourne un objet, annule une erreur et retrouve son setup à son retour.

## Contenu

| Ordre | Story | Voie | Points | Résultat vérifiable |
|---|---|---|---:|---|
| 1 | [US-013](../stories/US-013.md) [UI][3D] | STANDARD | 3 | Sélectionner, tourner, dupliquer et supprimer, à la souris et au clavier. |
| 2 | [US-019](../stories/US-019.md) [UI] | STANDARD | 3 | Undo et Redo sur toutes les actions, y compris les solutions en un clic. |
| 3 | [US-018](../stories/US-018.md) [UI] | RENFORCÉE | 3 | Sauvegarde automatique, retour à l’identique, export et import. |
| 4 | [US-016](../stories/US-016.md) [3D] | STANDARD | 3 | Profondeur insuffisante et écran trop proche signalés. |
| 5 | [US-024](../stories/US-024.md) [UI] | STANDARD | 2 | Seuils des alertes réglables. |

## Méthode

- GPT code. Claude rédige les consignes, relit, teste et ouvre les PR.
- US-019 passe avant US-018 : l’import d’un setup doit pouvoir s’annuler.
- US-018 lit des fichiers choisis par l’utilisateur. Sa revue de sécurité est approfondie et le threat model est mis à jour.

## Points à surveiller

- Un seul mécanisme d’annulation : le « Undo » des alertes rejoint l’historique général.
- Les flèches déplacent l’objet sélectionné, la caméra passe alors en Alt + flèches.
- Un avis de confort sur la distance à l’écran ne change jamais le verdict.
- Actions du [Sprint 6](sprint-6.md#rétro) : essayer chaque écran avec un cas chargé, relire les textes au pluriel.

## Board

| Story | Statut | Cycles | PR |
|---|---|---|---|
| US-013 | DONE | 0 / 3 | [PR 80](https://github.com/rolkapone/P152/pull/80) |
| US-019 | DONE | 1 / 3 | [PR 81](https://github.com/rolkapone/P152/pull/81) |
| US-018 | IN REVIEW | 0 / 3 | — |
| US-016 | IN PROGRESS | 0 / 3 | — |
| US-024 | TODO | 0 / 3 | — |
