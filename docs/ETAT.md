# ETAT — P152 « Deskfit » (point d'entrée unique)

Mis à jour le 2027-01-01 après la fusion de la PR #52. Lire ce fichier en premier, puis uniquement les fichiers de la story.

## Sprint 4 en cours — US-010

**[Sprint 4](sprints/sprint-4.md) · 8 / 16 pts livrés.** Les cinq modèles 3D d’[US-008](stories/US-008.md) sont livrés. Leur ajout depuis l’interface relève d’[US-010](stories/US-010.md) (3 pts). Les mises à jour majeures de [SEC-13](stories/SEC-13.md) suivront (5 pts hors MVP).

**Prochaine étape** — sur `feature/US-010-add-objects`, l’ingénieur 3D prend en charge le placement et le rendu, puis le développeur raccorde l’état et l’interface. Voir la [planche 3D](design/3d/US-008.md) et la [maquette des cinq ajouts](design/ui/maquettes/US-010.html) présentées au PO avant le code.

Le MVP atteint **43 / 99 pts** (56 restants). US-010 le porterait à 46 / 99 pts.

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
| US-010 ajout à la scène | IN PROGRESS (S4) | STANDARD | graphics-engineer puis developer | — |
| SEC-13 maintenance | TODO (S4) | RENFORCÉE | developer après US-010 | — |
| Autres ouvertes (SEC-03b, SEC-04, SEC-05, SEC-06 reste, US-009, US-011 à US-025) | TODO | à attribuer | Scrum Master | — |

Le [backlog](backlog.md) recense aussi les 16 points du Sprint 1 (US-001 à US-004 et SEC-01) et renvoie à chaque fiche.

## Dernières décisions ([decisions.md](decisions.md))
- [61 à 63](decisions.md) — validation du Sprint 3, engagement du Sprint 4 et contrôles mobiles.
- [60](decisions.md) — modalités de test mobile propres à US-007.
- [52 à 59](decisions.md) — planning du Sprint 3, report de SEC-13, CI, ergonomie d’US-007, licence et modélisation 3D.
- [42 à 51](decisions.md) — revue du Sprint 2, budgets de performance et maintenance des dépendances.
- [32 à 41](decisions.md) — design v0.4, ordre des versions et règles de livraison.

## Seuils actifs
- **Bundle shell** — 195 kB gz pour index et 295 kB gz pour SceneCanvas (décision 43). [Mesures US-008](reviews/US-008.md) de 188,9 et 275,6 kB gz respectivement.
- Perf : ≥ 60 FPS desktop milieu de gamme, ≥ 30 FPS smartphone récent (FPS mobile réel non mesuré) ; écran minimal 1366×768 (zone libre 806 px).
- Règle d'équipe — ne jamais utiliser `waitForTimeout` ni exécuter deux Playwright ou deux `pnpm check` en parallèle.
- Docs : ETAT ≤ 8 Ko, fiche de story ≤ 8 Ko, autres ≤ 40 Ko.

## Points de vigilance
- [US-007](qa/US-007.md) et [US-008](qa/US-008.md) ont passé les contrôles mobiles en émulation. La mesure sur smartphone physique reste ouverte ([décisions 60 et 63](decisions.md)).
- [Aucune exception de sécurité active](security/exceptions.md) au 31 décembre 2026. La garde CodeQL ≥ High est active. Voir les [preuves de SEC-06a](archive/stories/SEC-06a.md) et le [suivi des campagnes de test](dette.md).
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
