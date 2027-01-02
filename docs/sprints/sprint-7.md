# Sprint 7 — Corriger, annuler et retrouver son setup

**14 pts engagés le 2 janvier 2027** ([décision 78](../decisions.md)), d’après la [maquette validée](../design/ui/maquettes/sprint-7.html). Aucune dépense.

**Objectif.** L’utilisateur ajuste vraiment son agencement : il retire, copie et tourne un objet, annule une erreur et retrouve son setup à son retour.

## Contenu

| Ordre | Story | Voie | Points | Résultat vérifiable |
|---|---|---|---:|---|
| 1 | [US-013](../archive/stories/US-013.md) [UI][3D] | STANDARD | 3 | Sélectionner, tourner, dupliquer et supprimer, à la souris et au clavier. |
| 2 | [US-019](../archive/stories/US-019.md) [UI] | STANDARD | 3 | Undo et Redo sur toutes les actions, y compris les solutions en un clic. |
| 3 | [US-018](../archive/stories/US-018.md) [UI] | RENFORCÉE | 3 | Sauvegarde automatique, retour à l’identique, export et import. |
| 4 | [US-016](../archive/stories/US-016.md) [3D] | STANDARD | 3 | Profondeur insuffisante et écran trop proche signalés. |
| 5 | [US-024](../archive/stories/US-024.md) [UI] | STANDARD | 2 | Seuils des alertes réglables. |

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
| US-013 | DONE | 1 / 3 | [PR 80](https://github.com/rolkapone/P152/pull/80), [PR 85](https://github.com/rolkapone/P152/pull/85) |
| US-019 | DONE | 2 / 3 | [PR 81](https://github.com/rolkapone/P152/pull/81), [PR 85](https://github.com/rolkapone/P152/pull/85) |
| US-018 | DONE | 1 / 3 | [PR 83](https://github.com/rolkapone/P152/pull/83) |
| US-016 | DONE | 1 / 3 | [PR 84](https://github.com/rolkapone/P152/pull/84) |
| US-024 | DONE | 1 / 3 | [PR 86](https://github.com/rolkapone/P152/pull/86) |

## Mesures

- Version réunie : 1 327 tests unitaires et 162 parcours navigateur réussis, en 1366 et 1920 px, clair et sombre, clavier et axe compris.
- Poids : index 213,3 kB gz sur 215, SceneCanvas 271,9 sur 310 ([ADR-APP-11](../architecture/ADR-APP-11.md)). La marge de l’index est presque épuisée.
- Cas extrême de 50 bras superposés : 61 images/s sur RTX 5070, contre 39 avant le plafond de hachures.
- Sécurité d’US-018 : revue indépendante d’abord bloquante, huit constats corrigés et testés. Threat model v1.6.
- Non vérifié : lecteur d’écran réel, Firefox, Safari, ordinateur de milieu de gamme.

## Revue

**Sprint validé par le PO le 2 janvier 2027** ([décision 79](../decisions.md)) : 14 / 14 pts. Le README présente aussi le projet, avec deux images tirées de l’app ([PR 87](https://github.com/rolkapone/P152/pull/87)).

## Rétro

**Ce qui a marché.** Un deuxième GPT, qui n’avait pas écrit le code, a relu chaque story et trouvé des défauts que les tests verts cachaient. La CI en huit parts prend environ 10 minutes au lieu de 26.

**Difficultés.** Plusieurs campagnes de tests lancées ensemble ont dépassé leurs délais. Relancées seules, elles passent.

| Action pour le Sprint 8 | Responsable |
|---|---|
| Relecture indépendante de chaque story avant sa fusion. | Pilotage |
| Un seul contrôle complet à la fois sur le poste, un port par dossier. | Pilotage |
| Alléger l’index ou revoir son plafond avant d’ajouter Help. | Dev |
