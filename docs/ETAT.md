# ETAT — P152 « Deskfit » (point d'entrée unique)

Mis à jour le 2026-12-31 après la fusion de la PR #47. Lire ce fichier en premier, puis uniquement les fichiers de la story.

## Sprint en cours
**[Sprint 3](sprints/sprint-3.md) en cours, 9 / 12 pts livrés.** SEC-07 (1), SEC-08 (2), SEC-09 (3) et [SEC-06a](stories/SEC-06a.md) (3) sont terminées. Ces travaux ne comptent pas dans les **32 / 99 pts du MVP**.

**En cours — [US-007](stories/US-007.md)** (3 pts, dimensions personnalisées du bureau) sur `feature/US-007-custom-size`. Le PO a validé la [maquette](design/ui/maquettes/US-007.html) le 1er novembre. La livraison d'US-007 porterait le MVP à 35 / 99 pts.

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
| US-007 taille du bureau | IN PROGRESS (S3) | STANDARD | developer | — |
| SEC-13 (Sprint 4, décision 54) | TODO | RENFORCÉE | developer | — |
| Autres ouvertes (SEC-03b, SEC-04, SEC-05, SEC-06 reste, US-008 à US-025) | TODO | à attribuer | Scrum Master | — |

Les fiches de ce sprint restent dans [stories/](stories/) jusqu'à leur archivage en fin de sprint. Le [backlog](backlog.md) recense aussi les 16 points du Sprint 1 (US-001 à US-004 et SEC-01).

## Dernières décisions ([decisions.md](decisions.md))
- [60](decisions.md) — modalités de test mobile propres à US-007.
- [52 à 59](decisions.md) — planning du Sprint 3, report de SEC-13, CI, ergonomie d’US-007, licence et modélisation 3D.
- [42 à 51](decisions.md) — revue du Sprint 2, budgets de performance et maintenance des dépendances.
- [32 à 41](decisions.md) — design v0.4, ordre des versions et règles de livraison.

## Seuils actifs
- **Bundle shell** — 195 kB gz pour index et 295 kB gz pour SceneCanvas (décision 43). [Mesures SEC-06a](reviews/SEC-06a.md) de 184,7 et 269,1 kB gz respectivement.
- Perf : ≥ 60 FPS desktop milieu de gamme, ≥ 30 FPS smartphone récent (FPS mobile réel non mesuré) ; écran minimal 1366×768 (zone libre 806 px).
- Règle d'équipe — ne jamais utiliser `waitForTimeout` ni exécuter deux Playwright ou deux `pnpm check` en parallèle.
- Docs : ETAT ≤ 8 Ko, fiche de story ≤ 8 Ko, autres ≤ 40 Ko.

## Points de vigilance
- [Aucune exception de sécurité active](security/exceptions.md) au 31 décembre. La garde CodeQL ≥ High est active. Voir les [preuves et limites de SEC-06a](stories/SEC-06a.md) pour le test de blocage, le fuzz hebdomadaire et les dix suites E2E.
- Le relevé Scorecard et Dependabot du 23 novembre dans la [dette](dette.md) est historique. Vérifier les alertes et PR en cours sur GitHub avant de les traiter.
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
