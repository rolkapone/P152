# ETAT — P152 « Deskfit » (point d'entrée unique)

Mis à jour le 2027-01-02, Sprint 7 validé. Lire ce fichier en premier, puis uniquement les fichiers de la story.

## Sprint 8 en cours

**[Sprint 8](sprints/sprint-8.md) · 11 pts** : US-025 (2), US-020 (3), US-022 (3), SEC-04 (1), SEC-03b (1), SEC-05 (1). Le MVP est à **88 / 99 pts** (11 restants). Le [Sprint 7](sprints/sprint-7.md) est validé (14 / 14 pts).

**Prochaine étape** — code d’US-025 et SEC-04, puis d’US-020, d’après la maquette validée ([décision 81](decisions.md)). US-022 et la préparation de SEC-03b avancent en parallèle. La mise en ligne (SEC-03b, puis SEC-05) attend son accord explicite. L’[ordre du backlog fonctionnel](backlog.md#ordre-du-backlog-fonctionnel) suit les [décisions 64, 67 et 73](decisions.md).

## Stories
| Story | Statut | Voie | Prochain agent | PR |
|---|---|---|---|---|
| SEC-03a | DONE (S2) | — | — | mergée avant le premier push |
| US-005 Shell | DONE (S2) | RENFORCÉE | — | #14 |
| US-006 Bureaux | DONE (S2) | STANDARD | — | #16 |
| SEC-02 Dépôt GitHub | DONE (S2) | RENFORCÉE | — | #17, #20 |
| Stabiliser `parseSetup.fuzz` | DONE (marge) | EXPRESS | — | #18 |
| Correctifs D1-D3 + repli `randomUUID` (mode direct) | DONE (S3) | direct | — | #23 |
| SEC-07 LICENSE | DONE (S3) | EXPRESS | — | #24 |
| CI : cache et E2E docs-only (hors story) | DONE (S3) | EXPRESS | — | #25 |
| SEC-08 maintenance lot 1 | DONE (S3) | STANDARD | — | #26 |
| SEC-09 ESLint 10 | DONE (S3) | RENFORCÉE | — | [#43](https://github.com/rolkapone/P152/pull/43) |
| SEC-06a garde CodeQL, fuzz, Semgrep | DONE (S3) | RENFORCÉE | — | [#47](https://github.com/rolkapone/P152/pull/47) |
| US-007 taille du bureau | DONE (S3) | STANDARD | — | [#49](https://github.com/rolkapone/P152/pull/49) |
| US-008 cinq modèles 3D | DONE (S4) | STANDARD | — | [#52](https://github.com/rolkapone/P152/pull/52) |
| US-010 ajout à la scène | DONE (S4) | STANDARD | — | [#54](https://github.com/rolkapone/P152/pull/54) |
| SEC-13 maintenance | DONE (S4) | RENFORCÉE | — | [#56 à #60](archive/stories/SEC-13.md#livraison-par-famille) |
| Correctif deux écrans et tour (mode direct) | DONE (S4) | direct | — | [#61](https://github.com/rolkapone/P152/pull/61) |
| US-009 quatre accessoires 3D | DONE (S5) | STANDARD | — | [#64](https://github.com/rolkapone/P152/pull/64), [#67](https://github.com/rolkapone/P152/pull/67) |
| US-011 panneau de propriétés | DONE (S5) | STANDARD | — | [#69](https://github.com/rolkapone/P152/pull/69) |
| US-012 déplacement à la souris | DONE (S5) | STANDARD | — | [#70](https://github.com/rolkapone/P152/pull/70), [#71](https://github.com/rolkapone/P152/pull/71) |
| US-014 débordement, US-015 chevauchements | DONE (S6) | STANDARD | — | [#75](https://github.com/rolkapone/P152/pull/75), [#76](https://github.com/rolkapone/P152/pull/76) |
| US-017 affichage | DONE (S6) | STANDARD | — | [#77](https://github.com/rolkapone/P152/pull/77) |
| US-013 sélection, US-019 historique | DONE (S7) | STANDARD | — | [#80](https://github.com/rolkapone/P152/pull/80), [#81](https://github.com/rolkapone/P152/pull/81), [#85](https://github.com/rolkapone/P152/pull/85) |
| US-018 sauvegarde | DONE (S7) | RENFORCÉE | — | [#83](https://github.com/rolkapone/P152/pull/83) |
| US-016 profondeur, US-024 réglages | DONE (S7) | STANDARD | — | [#84](https://github.com/rolkapone/P152/pull/84), [#86](https://github.com/rolkapone/P152/pull/86) |
| Autres ouvertes (SEC-03b, SEC-04, SEC-05, SEC-06 reste, US-020 à US-023, US-025) | TODO | à attribuer | Scrum Master | — |

Le [backlog](backlog.md) recense aussi les 16 points du Sprint 1 (US-001 à US-004 et SEC-01) et renvoie à chaque fiche.

## Dernières décisions ([decisions.md](decisions.md))
- [75 à 79](decisions.md) — Sprints 5 à 7 validés, maquettes des alertes et du Sprint 7 validées.
- [74](decisions.md) — les plafonds de poids ne bloquent plus.
- [72 et 73](decisions.md) — montrer ce qui ne rentre pas et quoi faire, alertes visibles dès le Sprint 6.
- [65 à 71](decisions.md) — validation du Sprint 4, engagement du Sprint 5, navigateur de bureau uniquement, modèles provisoires.
- [64](decisions.md) — ordre du backlog fonctionnel, placement à la main et variantes d’assets.
- [61 à 63](decisions.md) — validation du Sprint 3, engagement du Sprint 4 et contrôles mobiles.
- [60](decisions.md) — modalités de test mobile propres à US-007.
- [52 à 59](decisions.md) — planning du Sprint 3, report de SEC-13, CI, ergonomie d’US-007, licence et modélisation 3D.
- [42 à 51](decisions.md) — revue du Sprint 2, budgets de performance et maintenance des dépendances.
- [32 à 41](decisions.md) — design v0.4, ordre des versions et règles de livraison.

## Seuils actifs
- **Bundle shell** — 215 kB gz pour index et 310 kB gz pour SceneCanvas ([ADR-APP-11](architecture/ADR-APP-11.md), décision 74). [Mesures SEC-13](reviews/SEC-13.md) de 183,6 et 263,2 kB gz respectivement.
- Perf : ≥ 60 FPS desktop milieu de gamme ; écran minimal 1366×768 (zone libre 806 px).
- Règle d'équipe — ne jamais utiliser `waitForTimeout` ni exécuter deux Playwright ou deux `pnpm check` en parallèle sur le même port ou un poste chargé.
- Docs : ETAT ≤ 8 Ko, fiche de story ≤ 8 Ko, autres ≤ 40 Ko.

## Points de vigilance
- Les essais mobiles d’[US-007](qa/US-007.md), d’[US-008](qa/US-008.md) et d’[US-010](qa/US-010.md) ont eu lieu en émulation. La mesure sur smartphone réel est abandonnée ([décision 68](decisions.md)).
- [Aucune exception de sécurité active](security/exceptions.md) au 31 décembre 2026. La garde CodeQL ≥ High est active. Voir les [preuves de SEC-06a](archive/stories/SEC-06a.md) et le [suivi des campagnes de test](dette.md).
- [SEC-13](archive/stories/SEC-13.md#pr-dependabot) a repris six PR Dependabot. La PR #9 concerne TypeScript 7 et reste distincte. La CI a réussi sur les cinq PR et sur [`main` après chaque fusion](archive/stories/SEC-13.md#ci-après-fusion).
- Les [questions à long terme](backlog.md#questions-pour-le-po) sur l'affiliation, l'âge minimum et l'hébergement ne bloquent pas le MVP.

## Où trouver quoi
| Besoin | Fichier |
|---|---|
| Décisions du PO | [decisions.md](decisions.md) |
| Backlog (index, plan de release), vision R2 à R8 | [backlog.md](backlog.md), [backlog-plus-tard.md](backlog-plus-tard.md) |
| Une story | [stories/](stories/) (ouvertes), [archive/stories/](archive/stories/) (DONE) |
| Dette et suivi | [dette.md](dette.md) |
| Architecture (un fichier par ADR) | [architecture/index.md](architecture/index.md), [transverse](architecture/transverse.md) |
| Sprints (plan, board, revue, rétro) | [sprints/](sprints/) |
| Sécurité | [threat-model](security/threat-model.md) (MVP), [long terme](security/threat-model-long-terme.md), [annexes](security/threat-model-annexes.md), [ci-security](security/ci-security.md), [scans/](security/scans/) |
| Revues, QA, design, CI | [reviews/](reviews/), [qa/](qa/), [design/](design/), [ci/](ci/) |
| Produit | [vision.md](vision.md) |
