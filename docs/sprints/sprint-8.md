# Sprint 8 — Accueillir, expliquer, et pouvoir publier

**11 pts engagés le 2 janvier 2027** ([décision 80](../decisions.md)), d’après la [maquette validée](../design/ui/maquettes/sprint-8.html) ([décision 81](../decisions.md)). Dernier sprint du MVP. Aucune dépense.

**Objectif.** Quelqu’un qui découvre Deskfit comprend quoi faire sans notice, sait où sont ses données, et l’app est prête à être mise en ligne.

## Contenu

| Ordre | Story | Voie | Points | Résultat vérifiable |
|---|---|---|---:|---|
| 1 | [US-022](../stories/US-022.md) | STANDARD | 3 | Parcours de référence sur Chromium et Firefox, mesure de fluidité, qualité qui s’adapte. |
| 1 | [US-025](../stories/US-025.md) [UI] | STANDARD | 2 | Fenêtre Help, thème, « Reduce transparency ». |
| 2 | [SEC-04](../stories/SEC-04.md) [UI] | STANDARD | 1 | Mention et page Privacy. |
| 3 | [US-020](../stories/US-020.md) [UI] | STANDARD | 3 | Accueil et guide en trois étapes. |
| 4 | [SEC-03b](../stories/SEC-03b.md) | RENFORCÉE | 1 | Déploiement protégé, prêt à servir. |
| 5 | [SEC-05](../stories/SEC-05.md) | RENFORCÉE | 1 | Revue finale et rapport de release. |

## Méthode

- GPT code. Claude rédige les consignes, relit, teste et ouvre les PR. Un GPT qui n’a pas écrit le code relit chaque story.
- US-022 n’a pas d’écran : elle avance pendant la conception. US-020 suit US-025, qui fournit l’aide et les préférences.

## Points à surveiller

- L’index pèse 213,3 kB gz sur 215. Help et l’accueil se chargent à l’ouverture.
- SEC-03b demande un compte Cloudflare au nom du PO. Aucune publication sans son accord explicite.
- SEC-05 se termine sur l’URL réelle, donc après la première publication.
- US-020 demande un essai par le PO : un setup de trois objets sans aide.

## Board

| Story | Statut | Cycles | PR |
|---|---|---|---|
| US-022 | MERGÉ, dix passages Docker à faire | 2 / 3 | [PR 91](https://github.com/rolkapone/P152/pull/91) |
| US-025 | MERGÉ | 2 / 3 | [PR 92](https://github.com/rolkapone/P152/pull/92) |
| SEC-04 | MERGÉ | 2 / 3 | [PR 92](https://github.com/rolkapone/P152/pull/92) |
| US-020 | IN REVIEW | 2 / 3 | — |
| SEC-03b | PRÉPARÉ, activation à venir | 1 / 3 | [PR 90](https://github.com/rolkapone/P152/pull/90) |
| SEC-05 | IN REVIEW, URL publique à contrôler après la mise en ligne | 1 / 3 | — |
