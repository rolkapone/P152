# Décisions du PO

Une ligne par décision, numérotation d'origine conservée (1 à 36 : ancien `backlog.md`, section « Décisions du PO »). Les n° 37 à 40 sont extraites de `docs/sprints/sprint-1.md`, `docs/sprints/sprint-2.md` et `docs/security/sec-02-reglages.md`. Une décision n'est écrite qu'ici ; ailleurs, un lien.

## Périmètre produit (kickoff)
| N° | Date | Décision | Voir |
|---|---|---|---|
| 1 | 2026-10-19 | **Compte utilisateur au MVP :** non, aucun compte, aucun backend. | |
| 2 | 2026-10-19 | **Mobile au MVP :** desktop d'abord, tactile en « Could », mise en page responsive minimale. | US-021 |
| 3 | 2026-10-19 | **Sauvegarde :** locale dans le navigateur, avec export/import JSON, pas de cloud. | US-018 |
| 4 | 2026-10-19 | **Unités affichées :** millimètres et centimètres, système métrique uniquement ; une seule exception : la diagonale d'écran (décision 8). | |
| 5 | 2026-10-19 | **Réalisme visuel du MVP :** objets génériques simples, détails minimaux, avant les matières de R2. | |
| 6 | 2026-10-19 | **Langue de l'interface :** anglais ; le français pourra être ajouté comme langue secondaire plus tard (option US-100, non engagée). | [plus tard](backlog-plus-tard.md) |
| 7 | 2026-10-19 | **Seuils d'alerte par défaut** (70 % d'occupation, 100 mm de marge de profondeur, 150 mm de zone libre devant le clavier) acceptés comme valeurs par défaut ajustables. | US-024 |

## UX
| N° | Date | Décision | Voir |
|---|---|---|---|
| 8 | 2026-10-19 | **Verdict :** seules les alertes Error rendent « Doesn't fit » ; les Warning (et Info) sont des conseils (« It fits · N tips »). | US-014 à US-017 |
| 9 | 2026-10-19 | **Diagonale d'écran en pouces** avec l'équivalent en mm affiché ; seule exception au système métrique. | US-008, US-011 |
| 10 | 2026-10-19 | **Vues « Top » et « Front »** en plus de « Reset view ». | US-004 |
| 11 | 2026-10-19 | **Magnétisme aux bords activé par défaut**, Maj = déplacement libre. | US-012 |
| 12 | 2026-10-19 | **Taille d'écran minimale supportée : 1366×768** (desktop). | US-004, US-005, US-022 |
| 13 | 2026-10-19 | **Personas validés** (`docs/design/ux/personas.md`). | |

## Opérations
| N° | Date | Décision | Voir |
|---|---|---|---|
| 14 | 2026-10-19 | **GitHub + Cloudflare Pages**, dépôt public, pas de domaine personnalisé (`*.pages.dev`) ; SEC-37 reste en « Plus tard » ; aucun push ni déploiement sans ordre explicite du PO. | US-001, SEC-02, SEC-03a, SEC-03b |

## Style
| N° | Date | Décision | Voir |
|---|---|---|---|
| 15 | 2026-10-19 | **Direction visuelle inspirée du langage visuel d'Apple sans rien copier de protégé :** Inter auto-hébergée + Lucide ; pas de SF Pro, SF Symbols, logo ni mise en page Apple. | US-005 |
| 16 | 2026-10-19 | **Verre à 86 % d'opacité minimum** avec repli opaque. | US-005 |
| 17 | 2026-10-19 | **Option « Reduce transparency » dans Help**, en plus de la préférence système `prefers-reduced-transparency`. | US-025 |
| 18 | 2026-10-19 | **Style « Cosy » plus chaud et plus sombre conservé** (R2). | US-103 |
| 19 | 2026-10-19 | **Nom provisoire « Deskfit ».** | |
| 20 | 2026-10-19 | **Thème par défaut = système** (clair/sombre). | US-005, US-025 |
| 21 | 2026-10-19 | **Rendu 3D « photo produit en studio ».** | US-004 |

## Fin du Sprint 1
| N° | Date | Décision | Voir |
|---|---|---|---|
| 22 | 2026-10-20 | **Sprint 1 validé** par le PO. | [sprint-1](sprints/sprint-1.md) |
| 23 | 2026-10-20 | **Dépôt GitHub public** sur le compte personnel du PO (le privé bloquerait CodeQL, SARIF, dependency-review et la protection de branche en plan gratuit). Le PO crée le dépôt vide et donne l'URL. Premier push après SEC-03a et MFA activée (threat model §14). | SEC-02, SEC-03a |
| 24 | 2026-10-20 | **E-mail professionnel jamais utilisé.** Avant le premier push : historique réécrit avec l'adresse noreply GitHub du PO, `user.email` configuré localement, vérification qu'aucun commit ne contient l'ancienne adresse. Condition bloquante. | |
| 25 | 2026-10-20 | **Docker autorisé** pour Semgrep. | |
| 26 | 2026-10-20 | **Ombre de contact à alléger** (avec le technical-artist). | US-004, décision 31 |
| 27 | 2026-10-20 | **Texte neutre de l'état `failed`** accepté. | US-005 |
| 28 | 2026-10-20 | **Sprint 2 accepté :** SEC-03a, US-005, US-006, SEC-02 (+ marge SEC-06 ou SEC-03b). **MVP à 96 points** confirmé. | [sprint-2](sprints/sprint-2.md) |

## Design du Sprint 2
| N° | Date | Décision | Voir |
|---|---|---|---|
| 29 | 2026-10-20 | **Shell (US-005) :** Undo/Redo masqués jusqu'à US-019 ; verdict vide « Nothing to check yet » ; onglet Objects visible avec état vide ; nom affiché « Deskfit » ; texte `failed` neutre avec « Reload page » au 2e échec ; `tooManyObjects` reformulé ; `tooLarge` gardé en « 1 MB ». | US-005, US-018 |
| 30 | 2026-10-20 | **Bureaux (US-006) :** catalogue de 7 bureaux (5 rectangulaires 100×60, 120×60, 140×70, 160×80, 180×80 ; 2 d'angle 160×140 et 180×160) ; angle orienté à droite ce sprint et sans « Custom size » ; flèches du clavier appliquent directement le bureau ; vignettes SVG dessinées par l'UI ; bornes rect 800–2400 × 500–1000 × 600–1300 mm, angle 1200–2400 × 1000–2000 mm. | US-006, US-007 |
| 31 | 2026-10-20 | **Ombre de contact allégée :** opacité 0,24, empreinte = bureau − 200×140 mm, dérivée du bureau ; keep-out de la caméra dérivé du bureau. | US-006 (et non US-008) |

## Design natif et workflow
| N° | Date | Décision | Voir |
|---|---|---|---|
| 32 | 2026-10-20 | **Design « app native Apple premium » v0.4 « Natif · Premium · Précis » VALIDÉ** (le v0.3 ne convenait pas) : fenêtre macOS (barre d'outils unifiée, barre latérale, inspecteur), repli iPadOS et iOS, 4 matériaux translucides, échelle typographique Apple avec Inter, Lucide ; toujours sans SF Pro, SF Symbols ni logo Apple. Écarts UX validés : bascules de volets dans la barre d'outils (Tab : droite juste après gauche) ; liste des bureaux en groupe unique avec filets, coche pour la ligne active. **US-005 réestimée à 8 pts** (restylage de US-004 inclus). | US-005, US-006, `design-system.md` |
| 33 | 2026-10-20 | **Liquid Glass :** apparence optionnelle plus tard, rattachée à US-025 (ou story R2/R3) ; exploration `docs/design/ui/maquettes/explorations/liquid-glass.html`. | US-025 |
| 34 | 2026-10-20 | **Ordre produit inchangé :** le MVP reste sur « ça rentre ? » ; le design suit en R2 (styles, matières), R3 (ambiance), R4 (modèles 3D libres CC0/CC-BY). Blender servira en R4 (préparation des modèles) ; **le PO sera prévenu avant**. | |
| 35 | 2026-10-20 | **Workflow GitHub :** chaque story = branche poussée + PR ouverte par le devops (description : story, critères, liens vers revue / design / QA / sécurité) ; CI sur la PR ; merge via la PR (commit de merge). | |
| 36 | 2026-10-20 | **Jamais versionnés :** `.claude/`, `CLAUDE.md`, `LISEZMOI-EQUIPE.md` (purge de l'historique et force-push de `main` alors en cours). Premier push fait ; première CI : 12 jobs verts, e2e rouge (timeouts du runner), correction par le qa-tester sur `fix/ci-e2e-runner-timeouts`. | |

## Ajouts extraits des documents de sprint
| N° | Date | Décision | Voir |
|---|---|---|---|
| 37 | 2026-10-19 | **Pas de dépôt GitHub ni de push pendant le Sprint 1** (sprint validé) ; US-001 T6 et SEC-01 T5/T6 reportées au Sprint 2 ; « CI verte » vérifiée en local avec les mêmes commandes que les jobs CI (écart consigné). Levée par 23. | [sprint-1](sprints/sprint-1.md) |
| 38 | 2026-10-20 | **Premier push** seulement si : SEC-03a mergée, MFA du PO activée, réglages du dépôt (SEC-02) validés par le PO, accord explicite du PO à ce moment-là. Remote `origin` = `github.com/rolkapone/P152` (public). Précise 23. | [sprint-2](sprints/sprint-2.md) |
| 39 | 2026-10-31 | **Modes de merge :** merge commit seul, sans suppression automatique des branches. Réglages SEC-02 appliqués hors ruleset, bypass Admin `pull_request`, exception minimatch (voir `docs/security/exceptions.md`), licence reportée. | [sec-02-reglages](security/sec-02-reglages.md) |
| 40 | 2026-10-31 | **Règle `code_scanning` (CodeQL ≥ High) retirée du ruleset de `main`** (elle bloquait toute PR, même verte) ; la garde est à remettre dans la CI (SEC-06). | [sec-02-reglages](security/sec-02-reglages.md), SEC-06 |
| 41 | 2026-10-20 | **MFA du compte GitHub et réglages du dépôt confirmés par le PO**, avant le premier push (« La MFA et les réglages du dépôt sont faits »). Précise 38. | [sprint-2](sprints/sprint-2.md) |

## Revue du Sprint 2 (2026-11-01)
| N° | Date | Décision | Voir |
|---|---|---|---|
| 42 | 2026-11-01 | **Sprint 2 validé** par le PO. | [sprint-2](sprints/sprint-2.md) |
| 43 | 2026-11-01 | **Budget du bundle accepté à 195 kB gz (index) / 295 kB gz (SceneCanvas)**, « si on ne peut pas faire mieux » : on cherche à réduire (mesuré 176,6 / 267,1). | [sprint-3](sprints/sprint-3.md) |
| 44 | 2026-11-01 | **Critère « 10 runs » reformulé** : 10 runs `CI=1` dans l'image Playwright limitée à 4 CPU / 8 Go, plus un stress local informatif à 50 % des threads et `--repeat-each=10` sans charge. | SEC-06 |
| 45 | 2026-11-01 | **Story de maintenance groupée des 11 PR Dependabot** expliquée et acceptée (lot 1 puis majeures par famille). | SEC-08, SEC-09, SEC-13 |
| 46 | 2026-11-01 | **Exception minimatch** (outil de dev) maintenue jusqu'au 2026-11-30 ; levée par ESLint 10. | [exceptions](security/exceptions.md), SEC-09 |
| 47 | 2026-11-01 | **L'application est à but lucratif.** | [vision](vision.md) |
| 48 | 2026-11-01 | **Dépôt public avec `LICENSE` propriétaire** « Copyright © 2026 Carol MBONZIMA. All rights reserved » ; aucun paiement (pas de GitHub Pro) pour l'instant. | SEC-07 |
| 49 | 2026-11-01 | **`budget.md` à finaliser par `socle:ressources`** : relevé /usage du 2026-11-01 = 14 % de la session, 42 % de la semaine, remise à zéro le 2026-11-06 à 16 h ; part P152 / P153 = 50 / 50 par défaut. | [sprint-3](sprints/sprint-3.md) |
| 50 | 2026-11-01 | **Les 3 économies de `socle:ressources` acceptées** : appels courts de 3-4 tâches ; une seule suite E2E à la fois (le reviewer ne lance pas d'E2E, la QA cible, la CI lance la suite complète) ; CI : cache ou sharding Playwright et E2E limités aux specs touchées sur les PR EXPRESS ou docs. | [sprint-2](sprints/sprint-2.md) Rétro |
| 51 | 2026-11-01 | **Liquid Glass : story à part** (R2/R3, hors MVP), retirée de US-025. | US-170, [plus tard](backlog-plus-tard.md) |

## Planification du Sprint 3 (2026-11-01)
| N° | Date | Décision | Voir |
|---|---|---|---|
| 52 | 2026-11-01 | **Plan du Sprint 3 validé** : 12 pts engagés (SEC-07, SEC-08, SEC-09, SEC-06a, US-007), SEC-13 en marge ; ordre avant le 6/11 (mode direct, SEC-07, design US-007, SEC-08) et après (SEC-09, SEC-06a, US-007). | [sprint-3](sprints/sprint-3.md) |
| 53 | 2026-11-01 | **Budget du Sprint 3 : 28 M unités pondérées**, dont 8 M au plus avant le 6/11 ; part P152 / P153 à 50 / 50. | [sprint-3](sprints/sprint-3.md) (budget non versionné, `equipe/ressources/budget.md`) |
| 54 | 2026-11-01 | **SEC-13 reportée au Sprint 4** (autres majeures). Précise 45. | SEC-13 |
| 55 | 2026-11-01 | **PR CI dédiée acceptée** (cache Playwright + E2E limités aux specs touchées sur les PR EXPRESS ou docs), livrée avant SEC-08. Précise 50. | SEC-08, [sprint-3](sprints/sprint-3.md) |
| 56 | 2026-11-01 | **US-007 :** flèches et stepper appliquent directement ; saisie appliquée à Entrée ou à la sortie du champ ; Échap restaure la dernière valeur valide ; « Custom size » désactivée avec la raison « Rectangular desks only » pour le bureau d'angle ; focus forcé sur le champ en erreur seulement à Entrée ; équivalent mm sur la ligne du libellé ; légende des bornes `desk.custom.range` ; tiret demi-cadratin dans les plages. | [UX US-007](design/ux/stories/US-007.md), US-007 |
| 57 | 2026-11-01 | **« cm » insécable** (espace insécable avant l'unité) : vignettes réduites de 14 % (échelle 0,2275 px/cm) et métriques de ligne resserrées ; **impact US-006 accepté**. | US-006, [design-system](design/ui/design-system.md) §16 |
| 58 | 2026-11-01 | **Texte du `LICENSE`** : « Copyright © 2026 Carol MBONZIMA. All rights reserved. » suivi d'une mention interdisant toute réutilisation sans autorisation écrite. Précise 48. | SEC-07 |
| 59 | 2026-12-31 | Le PO demande d’inscrire la modélisation des assets 3D au backlog. | [Backlog, Epic D](backlog.md#notes-par-epic) |
| 60 | 2026-12-31 | Pour US-007 uniquement, tester le mobile en émulation et reporter la seule mesure des 30 FPS sur smartphone réel si tous les autres contrôles passent. | [US-007](archive/stories/US-007.md) |
| 61 | 2027-01-01 | Le PO valide le Sprint 3 et demande de démarrer le Sprint 4 avec les cinq premiers objets et leur ajout à la scène. | [Revue du Sprint 3](sprints/sprint-3.md#revue) |
| 62 | 2027-01-01 | Le PO valide 16 points sans achat, dans l’ordre US-008 (8), US-010 (3), puis SEC-13 (5). | [Sprint 4](sprints/sprint-4.md) |
| 63 | 2027-01-01 | Pour US-008 et US-010, tester le mobile en émulation et reporter la seule mesure des 30 FPS sur smartphone réel si tous les autres contrôles passent. | [US-008](archive/stories/US-008.md), [US-010](archive/stories/US-010.md) |
| 64 | 2027-01-01 | Le placement à la main fait partie du cœur du MVP. Le bras à pince de base reste dans US-009. Les variantes de bras et de positions d’écran seront estimées à part, plus tard, avec les assets. Suivre US-009 → US-011 → US-012 → US-013 → US-014 → US-015 → US-016 → US-017 → US-024. Tout saut ou changement d’ordre requiert l’accord du PO. | [Backlog fonctionnel](backlog.md#ordre-du-backlog-fonctionnel) |
| 65 | 2027-01-01 | **Sprint 4 validé**, après correction du placement de deux écrans et de la tour ([PR #61](https://github.com/rolkapone/P152/pull/61)). | [Sprint 4](sprints/sprint-4.md#revue) |
| 66 | 2027-01-01 | **Sprint 5 validé** : US-009 (5), US-011 (5), US-012 (5), soit 15 pts sans achat. GPT code, Claude dirige et relit. Le PO suit de près la production des assets 3D, avec captures et avis à chaque étape. | [Sprint 5](sprints/sprint-5.md) |
| 67 | 2027-01-01 | **US-018 (sauvegarde) avancée au Sprint 6**, US-016 passe au Sprint 7. Modifie l’ordre de la décision 64. Seul le Sprint 5 est engagé. | [Backlog fonctionnel](backlog.md#ordre-du-backlog-fonctionnel) |
| 68 | 2027-01-01 | **Navigateur de bureau uniquement.** Pas de version smartphone. Des tablettes puissantes (iPad) pourront être étudiées plus tard. Remplace les objectifs smartphone des décisions 60 et 63. | [US-021](stories/US-021.md) |
| 69 | 2027-01-01 | US-009 : **formes des quatre accessoires validées**. La lampe barre est reportée avec les variantes de bras (US-125). | [Fiche 3D](design/3d/US-009.md) |
| 70 | 2027-01-01 | Les modèles 3D actuels sont **provisoires**, justes en dimensions. Les modèles détaillés viendront plus tard, en priorité d’après les produits les plus achetés. | [US-124](backlog-plus-tard.md#us-124) |
| 71 | 2027-01-01 | **Maquette d’US-011 et US-012 validée**, rotation éditable comprise. | [Maquette](design/ui/maquettes/US-011-012.html) |
| 72 | 2027-01-01 | **Découvrir que la table est trop petite est la raison d’être de l’app.** L’utilisateur doit voir ce qui coince, de combien, et ce qu’il peut faire. Un manque de place est un résultat, pas une erreur. Dès que les alertes existent, un objet trop grand est posé et signalé au lieu d’être refusé. | [US-014](archive/stories/US-014.md), [US-015](archive/stories/US-015.md), [US-017](archive/stories/US-017.md) |
| 73 | 2027-01-01 | **Alertes visibles dès le Sprint 6** : US-017 avancée avec US-014 et US-015. US-013 et US-018 passent au Sprint 7. Modifie l’ordre des décisions 64 et 67. Seul le Sprint 5 est engagé. | [Backlog fonctionnel](backlog.md#ordre-du-backlog-fonctionnel) |
| 74 | 2027-01-01 | **Le poids ne bloque plus le travail.** Les plafonds de 195 et 295 kB gz (décision 43) sont relevés quand une fonction en a besoin. Le poids réel reste mesuré et annoncé. L’objectif de 60 images/s ne change pas. | [ADR-APP-11](architecture/ADR-APP-11.md) |
| 75 | 2027-01-02 | **Sprint 5 validé** : US-009, US-011 et US-012, soit 15 / 15 pts. Le MVP atteint 61 / 99 pts. | [Sprint 5](sprints/sprint-5.md#revue) |
| 76 | 2027-01-02 | **Maquette des alertes validée.** Un objet trop grand est posé et signalé. Le verdict compte chaque problème. Un clic peut modifier plusieurs objets si le bouton le dit et si « Undo » annule tout. | [Maquette](design/ui/maquettes/US-017.html) |
| 77 | 2027-01-02 | **Sprint 6 validé** : US-014, US-015 et US-017, soit 13 / 13 pts. Le MVP atteint 74 / 99 pts. | [Sprint 6](sprints/sprint-6.md#revue) |
| 78 | 2027-01-02 | **Sprint 7 engagé et maquette validée** : US-013, US-019, US-018, US-016, US-024, soit 14 pts. Dupliquer passe par le bouton, Ctrl+D reste au navigateur. Un seul historique : « Undo » n’apparaît dans Alerts que si la dernière action est une solution. Conseil de distance entre la dalle et le bord avant : 450 mm jusqu’à 24″, 500 mm jusqu’à 32″, 600 mm au-delà, sans effet sur le verdict. | [Maquette](design/ui/maquettes/sprint-7.html), [Sprint 7](sprints/sprint-7.md) |
| 79 | 2027-01-02 | **Sprint 7 validé** : US-013, US-019, US-018, US-016 et US-024, soit 14 / 14 pts. Le MVP atteint 88 / 99 pts. | [Sprint 7](sprints/sprint-7.md#revue) |
| 80 | 2027-01-02 | **Sprint 8 engagé** : US-025, US-020, US-022, SEC-04, SEC-03b et SEC-05, soit 11 pts. Aucun code d’écran avant la maquette validée. La mise en ligne demande un accord séparé. | [Sprint 8](sprints/sprint-8.md) |
| 81 | 2027-01-02 | **Maquette du Sprint 8 validée.** L’accueil s’affiche en bas et laisse voir le bureau. Le guide passe à la vérification après trois objets, ou dès le premier sur demande. L’étiquette « Error » des alertes devient « Doesn't fit » dans toute l’app. | [Maquette](design/ui/maquettes/sprint-8.html) |

## Questions ouvertes (long terme, non bloquantes)
Voir [backlog.md](backlog.md).
