# Sprint 3 — Licence, dépendances à jour, garde CI et bureau sur mesure

Le PO a validé le plan du sprint le 1er novembre 2026 ([décisions 52 à 58](../decisions.md)). **Au 1er janvier 2027, les 12 points engagés sont livrés. La validation du sprint par le PO reste en attente.**
L’objectif initial était de protéger le dépôt avant le 30 novembre, puis de livrer les dimensions personnalisées du bureau. La garde CodeQL est entrée en service le 31 décembre, après l’échéance prévue.

## Plan initial du 1er novembre

L'équipe a engagé **12 pts** sur une vitesse de référence de 16 pts. Les phases et les coûts ci-dessous correspondent aux prévisions du planning. Le budget initial figure dans la [décision 53](../decisions.md).

| Phase | Ordre | Story | Voie | Pts | Coût | Pourquoi là |
|---|---|---|---|---|---|---|
| Avant le 6/11 | 0 | Mode direct : style (tokens, `:where(.pane *)`, fonts.css, boutons carte d'erreur) + repli `crypto.randomUUID` | direct | 0 | très faible | correctifs ciblés |
| Avant le 6/11 | 1 | [SEC-07](../archive/stories/SEC-07.md) LICENSE | EXPRESS | 1 | très faible | doc seule, décision 48 |
| Avant le 6/11 | 2 | Design de US-007 : ux-designer (UX-7, UX-n) puis ui-designer | — | 0 | faible | prépare l'après-6/11 |
| Avant le 6/11 | 3 | [SEC-08](../archive/stories/SEC-08.md) maintenance lot 1 | STANDARD | 2 | moyen | débloque le bruit Dependabot ; CI à ne lancer qu'une fois |
| Après le 6/11 | 4 | [SEC-09](../archive/stories/SEC-09.md) ESLint 10 | RENFORCÉE | 3 | moyen | échéance 30/11 ; marge de 3 semaines |
| Après le 6/11 | 5 | [SEC-06a](../archive/stories/SEC-06a.md) garde CodeQL, fuzz, Semgrep | RENFORCÉE | 3 | moyen | CI seule, peu de code |
| Après le 6/11 | 6 | [US-007](../archive/stories/US-007.md) taille du bureau | STANDARD | 3 | moyen-élevé | seule story MVP du sprint |
| **Engagé** | | SEC-07 1 + SEC-08 2 + SEC-09 3 + SEC-06a 3 + US-007 3 | | **12** | | MVP : seulement 3 pts sur 12 |

Le plan réservait 3 pts à US-007 et 9 pts aux travaux hors MVP. [SEC-13](../stories/SEC-13.md) a été reportée (décision 54).

## Décisions applicables
Voir les [décisions 43 à 50](../decisions.md) pour les budgets des bundles, les essais de répétabilité, la maintenance et la licence. L’exception minimatch est [clôturée](../security/exceptions.md).

## Suivi des actions du Sprint 2

- Le [découpage des tâches](#stories-et-tâches) sépare les interventions. La [revue](../reviews/US-007.md) et la [QA](../qa/US-007.md) distinguent les contrôles de code et les campagnes E2E. Les rapports ne permettent pas de vérifier les horaires de chaque exécution.
- La PR #25 a ajouté le cache et le filtrage des E2E. Le [contrôle EXPRESS](../security/scans/sprint-3-express.md) confirme que les PR documentaires #27 et #44 ont évité la suite Playwright, avec les contrôles de sécurité maintenus.
- La PR de test #46 a été fermée sans fusion après l’échec attendu de la garde CodeQL. La [PR de livraison #47](https://github.com/rolkapone/P152/pull/47) a passé les contrôles.

## Design requis (montré au PO en une fois, avant le code)
- Le PO a validé le 1er novembre la [maquette US-007](../design/ui/maquettes/US-007.html) et le comportement de « Custom size » ([critères UX](../design/ux/stories/US-007.md), décisions 56 et 57). Le [contrôle design](../design/ui/controles/US-007.md) conclut à la conformité après un cycle de correction.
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
| US-007 | STANDARD | DONE (revue APPROVE, design CONFORME, QA et sécurité PASS) | 1 / 3 | — | [#49](https://github.com/rolkapone/P152/pull/49) |

« n.d. » indique un nombre de cycles non renseigné. La PR #25 (EXPRESS, 1 cycle) a été livrée hors story.

## Risques

| # | Risque | Prob. / impact | Parade | Responsable |
|---|---|---|---|---|
| R14 | Quota initial avant le 6 novembre | Période terminée | Voir le plan initial | — |
| R15 | Incompatibilité d'ESLint 10 | Clos | Exception minimatch clôturée le 24 novembre sur la branche, fusion le 31 décembre (#43) | developer |
| R16 | Sprint 4, SEC-13 – Une majeure (Vite 8) dépasse le budget du bundle ou casse la CSP | Moyenne / Moyen | Une famille par PR, mesure avant/après, retour arrière simple | developer |
| R17 | Durée des E2E | Élevée / Moyen | Vérifier les gains du cache et des E2E ciblés de la PR #25 | devops |
| R18 | Merge d'une mauvaise PR (incident #19) | Faible / Élevé | T0 : n° de PR dans le mandat, jamais « DO NOT MERGE » | orchestrateur |
| R19 | Écart de dette : style « fait » dans `dette.md`, absent du code | Moyenne / Faible | Vérifier avant D1 ; corriger `dette.md` | scrum-master (clos : constat confirmé, corrigé en PR #23) |

## Revue

**12 / 12 pts livrés, dont 3 pour le MVP.** Les utilisateurs peuvent maintenant régler la largeur, la profondeur et la hauteur d’un bureau rectangulaire. La [PR #49](https://github.com/rolkapone/P152/pull/49) a passé 14 contrôles, dont les 144 tests E2E. Le MVP atteint **35 / 99 pts** et il reste 64 pts.

Les 9 autres points couvrent la licence (1), la maintenance des dépendances (2), ESLint 10 (3) et les contrôles CI (3). Le [lot EXPRESS](../security/scans/sprint-3-express.md) a reçu le verdict PASS. Les correctifs d’interface et le repli UUID (#23) ainsi que le cache CI (#25) sont hors points.

**Limites.** La [QA](../qa/US-007.md) a vérifié 216 cadrages et le tactile en émulation. La mesure des 30 FPS sur smartphone physique est reportée selon la [décision 60](../decisions.md). Les 1 440 essais réussis sous Windows couvrent la répétition locale. La [campagne distincte en conteneur limité](../qa/ci-e2e-runner.md) reste à réaliser. Aucun déploiement.

**Budget.** Les seuls relevés disponibles concernent le compte entier. Ils ne permettent ni de comparer la consommation du sprint aux 28 millions d’unités pondérées de la [décision 53](../decisions.md), ni de calculer le coût par story ou par point.

### Démo sous Windows

1. Dans PowerShell à la racine du projet, lancer `pnpm dev` puis ouvrir l’adresse locale affichée.
2. Ouvrir le panneau « Desk and objects » si nécessaire. Dans « Desk », choisir un bureau rectangulaire puis « Custom size ».
3. Saisir 185 cm de largeur, 85 cm de profondeur et 78 cm de hauteur. Valider chaque champ avec Entrée. Le bureau reste entièrement cadré et le [résumé](../qa/US-007/dark-1920.jpg) affiche 1 850 × 850 × 780 mm.
4. Saisir 140 cm dans « Height » et valider. Le [message d’erreur](../qa/US-007/dark-1366-error.jpg) reste visible et la scène conserve 78 cm. Échap rétablit la valeur valide.
5. Sélectionner un [bureau d’angle](../qa/US-007/light-1366-corner.jpg). « Custom size » affiche « Rectangular desks only » et les champs disparaissent.

## Rétro

**Ce qui a marché.** La preuve négative de CodeQL a montré que la CI bloque effectivement une alerte High. Les contrôles visuels ont révélé que le panneau masquait 48 px du message d’erreur à 1 366 × 768. Une correction a suffi.

**Difficultés.** Les fusions d’ESLint 10 et de la garde CodeQL ont dépassé l’échéance du 30 novembre. Le relevé global de consommation empêche de mesurer le coût réel de ce sprint.

| Action proposée | Responsable |
|---|---|
| Distinguer dans le suivi la date de correction sur branche et celle de livraison sur la branche principale pour chaque échéance de sécurité. | Scrum Master |
| Vérifier dès la première revue que les erreurs restent visibles aux petites hauteurs d’écran. | QA et design UI |
| Identifier au planning les mesures de consommation attribuables au projet et signaler celles qui manquent. | Orchestrateur |

**À valider par le PO** — bilan et rétro du Sprint 3. Le Sprint 4 n’est pas planifié. Les modèles procéduraux (US-008 et US-009), l’ajout d’objets à la scène (US-010) et la maintenance reportée (SEC-13) restent des pistes à arbitrer.
