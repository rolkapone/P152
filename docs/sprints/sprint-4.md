# Sprint 4 — Ajouter les cinq premiers objets au bureau

**US-008 en cours le 1er janvier 2027 · 0 / 16 points livrés.** Le PO a validé le périmètre et le budget ([décisions 61 à 63](../decisions.md)).

**Objectif.** Permettre de composer un premier setup à l’échelle réelle en ajoutant un écran, un boîtier PC, un clavier, une souris et un tapis depuis la bibliothèque.

## Engagement et capacité

| Ordre | Story | Points | Dépendances et résultat vérifiable |
|---|---|---:|---|
| 1 | [US-008](../stories/US-008.md) [3D] | 8 | Socle US-003 et scène existante. Cinq modèles procéduraux vérifiables sans interface d’ajout. |
| 2 | [US-010](../stories/US-010.md) [UI][3D] | 3 | Interface US-005 et modèles US-008. Ajout, placement initial et sélection automatique. |
| 3 | [SEC-13](../stories/SEC-13.md) | 5 | Après les objets et SEC-09. Mises à jour majeures dans l’ordre de la fiche, une PR par famille. |

L’engagement de **16 pts sans achat** dépasse de 1,3 pt la moyenne des trois sprints (14,7). Aucune story supplémentaire prévue. Seuls les 11 pts produit comptent pour le MVP, qui passerait de 35 à **46 / 99 pts** (53 restants). Le second lot de modèles, l’édition des propriétés, le déplacement et les alertes restent au backlog.

Les relevés du compte sont globaux. Le coût d’une story et la consommation de quota attribuable au projet sont inconnus. Les points estiment le travail et ne mesurent pas la consommation. Après chaque story, comparer seulement les relevés disponibles dans une même unité.

## Conception et réalisation

1. Le [parcours UX](../design/ux/stories/US-010.md) fournit les dix critères d’ajout. Le 1er janvier 2027, avant le code, l’équipe a présenté au PO la [maquette des cinq ajouts](../design/ui/maquettes/US-010.html) avec la [planche 3D et les vues de dessus](../design/3d/US-008.md).
2. US-008 — sur `feature/US-008-objects`, l’ingénieur 3D vérifie les paramètres utilisables par les générateurs, calcule les empreintes, modélise les cinq types puis fournit la scène de test. La QA vérifie les objets et les budgets avant US-010.
3. US-010 — sur une même branche, l’ingénieur 3D livre la commande de placement et le rendu, puis le développeur raccorde l’état et l’interface. Les tests distinguent la limite de 50 objets du scénario de performance à 20 objets.
4. SEC-13 — le développeur traite successivement Vite, Vitest, TypeScript, jsdom et lint-staged. Pour chaque famille, le DevOps suit les PR correspondantes et la sécurité vérifie le verrou avant fusion.

Pour chaque tâche, un commit. Après la revue de code, contrôler en parallèle le design si applicable, la QA des stories UI/3D et la sécurité. La voie STANDARD cible le diff. La voie RENFORCÉE comprend la revue approfondie et la mise à jour du modèle de menaces. Toute dépendance nouvelle ou tout asset téléchargé impose une réévaluation de la voie.

## Board

| Story | Voie | Statut | Cycles | Prochain agent | PR |
|---|---|---|---|---|---|
| US-008 | STANDARD | IN PROGRESS | 0 / 3 | graphics-engineer | — |
| US-010 | STANDARD | TODO | 0 / 3 | graphics-engineer après US-008 | — |
| SEC-13 | RENFORCÉE | TODO | 0 / 3 | developer après US-010 | — |

## Risques et suivi de la rétro

| Risque | Probabilité / impact | Parade | Responsable |
|---|---|---|---|
| Charge supérieure à la vitesse moyenne | Moyenne / élevé | Faire le point après chaque livraison. Signaler au PO tout arbitrage de périmètre. | Scrum Master |
| Dépassement du temps Playwright | Élevée / élevé | Mesurer la marge après US-008. Couvrir les combinaisons par tests unitaires et évaluer une répartition de la suite si nécessaire, sans retirer de preuve E2E. | QA et DevOps |
| Dépassement des budgets 3D ou du poids initial | Moyenne / élevé | Mesurer chaque modèle puis la scène à 20 objets, sur GPU libre. Vérifier l’absence du banc de test dans la production. | Ingénieur 3D et QA |
| Ajout hors plateau ou sur un objet | Moyenne / élevé | Tester les deux formes de plateau, les appuis autorisés, la saturation et le repli au centre. | Ingénieur 3D |
| Incompatibilité entre versions majeures | Moyenne / élevé | Vérifier les versions réellement installées avant chaque famille. Distinguer dates de correction et de fusion pour chaque échéance de sécurité. | Développeur et sécurité |

Les trois derniers jobs Playwright ont duré environ 24 min sur les 30 disponibles. Les suites de 144 tests ont pris 23,1 à 23,6 min ([exécution de référence](https://github.com/rolkapone/P152/actions/runs/53054134680)). Ne pas lancer deux campagnes en parallèle.

Dès la première revue d’US-010, vérifier le message de limite sur un panneau de faible hauteur. Pour les deux stories produit, distinguer les essais mobiles en émulation de la mesure physique des FPS ([décision 63](../decisions.md)).
