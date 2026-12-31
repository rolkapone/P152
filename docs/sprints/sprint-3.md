# Sprint 3 — Licence, dépendances à jour, garde CI et bureau sur mesure

Le PO a validé le plan du sprint le 1er novembre 2026 ([décisions 52 à 58](../decisions.md)). **Sprint en cours au 31 décembre, 9 / 12 pts livrés.**
L’objectif initial était de protéger le dépôt avant le 30 novembre, puis de livrer les dimensions personnalisées du bureau. La garde CodeQL est entrée en service le 31 décembre, après l’échéance prévue.

## Plan initial du 1er novembre

L'équipe a engagé **12 pts** sur une vitesse de référence de 16 pts. Les phases et les coûts ci-dessous correspondent aux prévisions du planning. Le budget initial figure dans la [décision 53](../decisions.md).

| Phase | Ordre | Story | Voie | Pts | Coût | Pourquoi là |
|---|---|---|---|---|---|---|
| Avant le 6/11 | 0 | Mode direct : style (tokens, `:where(.pane *)`, fonts.css, boutons carte d'erreur) + repli `crypto.randomUUID` | direct | 0 | très faible | correctifs ciblés |
| Avant le 6/11 | 1 | [SEC-07](../stories/SEC-07.md) LICENSE | EXPRESS | 1 | très faible | doc seule, décision 48 |
| Avant le 6/11 | 2 | Design de US-007 : ux-designer (UX-7, UX-n) puis ui-designer | — | 0 | faible | prépare l'après-6/11 |
| Avant le 6/11 | 3 | [SEC-08](../stories/SEC-08.md) maintenance lot 1 | STANDARD | 2 | moyen | débloque le bruit Dependabot ; CI à ne lancer qu'une fois |
| Après le 6/11 | 4 | [SEC-09](../stories/SEC-09.md) ESLint 10 | RENFORCÉE | 3 | moyen | échéance 30/11 ; marge de 3 semaines |
| Après le 6/11 | 5 | [SEC-06a](../stories/SEC-06a.md) garde CodeQL, fuzz, Semgrep | RENFORCÉE | 3 | moyen | CI seule, peu de code |
| Après le 6/11 | 6 | [US-007](../stories/US-007.md) taille du bureau | STANDARD | 3 | moyen-élevé | seule story MVP du sprint |
| **Engagé** | | SEC-07 1 + SEC-08 2 + SEC-09 3 + SEC-06a 3 + US-007 3 | | **12** | | MVP : seulement 3 pts sur 12 |

[SEC-13](../stories/SEC-13.md) est reportée au Sprint 4 (décision 54). US-008 et US-010 sont envisagées pour le Sprint 4. Seule US-007 fait avancer le MVP au Sprint 3, avec un objectif de **35 / 99 pts**.

## Décisions applicables
Voir les [décisions 43 à 50](../decisions.md) pour les budgets des bundles, les essais de répétabilité, la maintenance et la licence. L’exception minimatch est [clôturée](../security/exceptions.md).

## Actions de la rétro du Sprint 2, appliquées
1. Découper le travail en tâches courtes, avec un commit par tâche.
2. **Jamais deux E2E en parallèle** : le reviewer ne lance pas d'E2E (il se fie à `pnpm check`), le qa-tester lance seul les E2E ciblés, la CI lance la suite complète.
3. Le cache Playwright et les E2E ciblés ont fait l'objet de la PR #25 (décision 55).
4. Le mandat de fusion précise le numéro de PR. Les PR « DO NOT MERGE » et les PR hors périmètre restent exclues.

## Design requis (montré au PO en une fois, avant le code)
- Le PO a validé le 1er novembre la [maquette US-007](../design/ui/maquettes/US-007.html) et le comportement de « Custom size » ([critères UX](../design/ux/stories/US-007.md), décisions 56 et 57). Le contrôle de l'interface réalisée reste à faire.
- SEC-07/08/09/06a/13 : aucun design. Aucun asset 3D ce sprint.

## Stories et tâches

| Id | Tâche | Agent |
|---|---|---|
| T0 | Vérifier le numéro de PR à fusionner et son périmètre | orchestrateur |
| D1-D2 | Direct : `tokens.css` en mouvement réduit `0s !important` ; retrait de `:where(.pane *)` ; `fonts.css` en `url()` seul ; boutons de la carte d'erreur en pleine largeur. Correctifs livrés en PR #23. | session principale |
| D3 | Repli de `crypto.randomUUID` (`src/app/App.tsx`, `crypto.getRandomValues`) + test | session principale |
| SEC-07 | T1 `LICENSE` + `package.json` ; T2 README, check-licenses, dette Scorecard #7 | developer, reviewer |
| US-007 design | T1 UX-7 + UX-n ; T2 contrôle maquette | ux-designer, ui-designer |
| SEC-08 | T1 actions #11 ; T2 runtime #15 + mesure bundle ; T3 fermeture des PR | developer, devops |
| SEC-09 | T1 ESLint 10 et config ; T2 règle de couches (`from ".."`) + tests de lint ; T3 ADR + clôture de l'exception | developer, secdevops |
| SEC-06a | T1 job garde CodeQL (SARIF) ; T2 fuzz hebdomadaire ; T3 ancrage Semgrep + zizmor ; T4 doc « 10 runs » | devops, secdevops |
| US-007 | T1 paramètres complets de `deskSpec` et test de `preset.name` · T2 interface Custom size · T3 « cm » insécable et notification unique par modification effective · T4 E2E ciblés | developer, qa-tester |

## Board

| Story | Voie | Statut (TODO / IN PROGRESS / IN REVIEW / QA / SECURITY / DONE / BLOCKED) | Cycles | Prochain agent | PR |
|---|---|---|---|---|---|
| Direct D1-D3 + repli `randomUUID` | direct | DONE (revue EXPRESS APPROVE) | n.d. | — | #23 |
| SEC-07 | EXPRESS | DONE | n.d. | — | #24 |
| US-007 (design) | — | DONE (validation PO le 01/11) | — | — | — |
| SEC-08 | STANDARD | DONE (revue APPROVE, secdevops PASS) | n.d. | — | #26 |
| SEC-09 | RENFORCÉE | DONE (revue APPROVE, sécurité PASS) | 1 / 3 | — | [#43](https://github.com/rolkapone/P152/pull/43) |
| SEC-06a | RENFORCÉE | DONE (revue APPROVE, sécurité PASS) | 0 / 3 | — | [#47](https://github.com/rolkapone/P152/pull/47) |
| US-007 | STANDARD | IN PROGRESS | 0 / 3 | developer | — |

Hors story, la PR #25 (EXPRESS, 1 cycle) a été fusionnée.

**Bilan au 31 décembre.** SEC-07 et SEC-08 totalisaient 3 pts le 1er novembre. [SEC-09](../stories/SEC-09.md) et [SEC-06a](../stories/SEC-06a.md) ont ajouté 6 pts. Le MVP reste à **32 / 99 pts**. « n.d. » indique un nombre de cycles non renseigné.

## Risques

| # | Risque | Prob. / impact | Parade | Responsable |
|---|---|---|---|---|
| R14 | Quota initial avant le 6 novembre | Période terminée | Voir le plan initial | — |
| R15 | Incompatibilité d'ESLint 10 | Clos | Exception minimatch clôturée le 24 novembre sur la branche, fusion le 31 décembre (#43) | developer |
| R16 | Sprint 4, SEC-13 – Une majeure (Vite 8) dépasse le budget du bundle ou casse la CSP | Moyenne / Moyen | Une famille par PR, mesure avant/après, retour arrière simple | developer |
| R17 | Durée des E2E | Élevée / Moyen | Vérifier les gains du cache et des E2E ciblés de la PR #25 | devops |
| R18 | Merge d'une mauvaise PR (incident #19) | Faible / Élevé | T0 : n° de PR dans le mandat, jamais « DO NOT MERGE » | orchestrateur |
| R19 | Écart de dette : style « fait » dans `dette.md`, absent du code | Moyenne / Faible | Vérifier avant D1 ; corriger `dette.md` | scrum-master (clos : constat confirmé, corrigé en PR #23) |

## Prochaine étape
Terminer [US-007](../stories/US-007.md) (3 pts) sur `feature/US-007-custom-size`, avec les contrôles de la voie STANDARD et les modalités de test mobile de la [décision 60](../decisions.md). La revue et la validation du sprint restent à faire.
