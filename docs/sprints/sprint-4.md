# Sprint 4 — Ajouter les cinq premiers objets au bureau

**SEC-13 en cours le 1er janvier 2027 · 11 / 16 points livrés.** Le PO a validé le périmètre et le budget ([décisions 61 à 63](../decisions.md)).

**Objectif.** Permettre de composer un premier setup à l’échelle réelle en ajoutant un écran, un boîtier PC, un clavier, une souris et un tapis depuis la bibliothèque.

## Engagement et capacité

| Ordre | Story | Points | Dépendances et résultat vérifiable |
|---|---|---:|---|
| 1 | [US-008](../stories/US-008.md) [3D] | 8 | Socle US-003 et scène existante. Cinq modèles procéduraux vérifiables sans interface d’ajout. |
| 2 | [US-010](../stories/US-010.md) [UI][3D] | 3 | Interface US-005 et modèles US-008. Ajout, placement initial et sélection automatique. |
| 3 | [SEC-13](../stories/SEC-13.md) | 5 | Après les objets et SEC-09. Mises à jour majeures dans l’ordre de la fiche, une PR par famille. |

L’engagement de **16 pts sans achat** dépasse de 1,3 pt la moyenne des trois sprints (14,7). Aucune story supplémentaire prévue. La livraison des cinq modèles et de leur ajout porte le MVP à **46 / 99 pts** (53 restants). Le second lot de modèles, l’édition des propriétés, le déplacement et les alertes restent au backlog.

Les deux stories livrées représentaient 8 et 3 points estimés. Aucun achat. Les relevés de quota couvrent tout le compte. Une comparaison de la consommation au devis par story est donc impossible.

## Conception et réalisation

1. Le [parcours UX](../design/ux/stories/US-010.md) fournit les dix critères d’ajout. Le 1er janvier 2027, avant le code, l’équipe a présenté au PO la [maquette des cinq ajouts](../design/ui/maquettes/US-010.html) avec la [planche 3D et les vues de dessus](../design/3d/US-008.md).
2. US-008 — les [cinq modèles](../stories/US-008.md) ont été livrés le 1er janvier après un cycle de correction sur le nombre de ventilateurs de la tour. [Revue APPROVE](../reviews/US-008.md), [QA PASS](../qa/US-008.md) et [sécurité PASS](../security/scans/US-008.md).
3. US-010 — la [bibliothèque et l’ajout](../stories/US-010.md) ont été livrés le 1er janvier après deux cycles de correction. La fiche réunit les liens vers la revue de code, le contrôle design, la QA et le scan de sécurité.
4. SEC-13 — le développeur commence par Vite et son plugin React sur `feature/SEC-13-vite`, puis traite Vitest, TypeScript 6, jsdom et lint-staged. Pour chaque famille, le DevOps suit les PR correspondantes et la sécurité vérifie le verrou avant fusion.

Pour chaque tâche, un commit. Après la revue de code, contrôler en parallèle le design si applicable, la QA des stories UI/3D et la sécurité. La voie STANDARD cible le diff. La voie RENFORCÉE comprend la revue approfondie et la mise à jour du modèle de menaces. Toute dépendance nouvelle ou tout asset téléchargé impose une réévaluation de la voie.

## Board

| Story | Voie | Statut | Cycles | Prochain agent | PR |
|---|---|---|---|---|---|
| US-008 | STANDARD | DONE | 1 / 3 | — | [#52](https://github.com/rolkapone/P152/pull/52) |
| US-010 | STANDARD | DONE | 2 / 3 | — | [#54](https://github.com/rolkapone/P152/pull/54) |
| SEC-13 | RENFORCÉE | IN PROGRESS | 0 / 3 | developer | — |

## Risques et suivi de la rétro

| Risque | Probabilité / impact | Parade | Responsable |
|---|---|---|---|
| Charge supérieure à la vitesse moyenne | Moyenne / élevé | Faire le point après chaque livraison. Signaler au PO tout arbitrage de périmètre. | Scrum Master |
| Dépassement du temps Playwright | Élevée / élevé | Suivre la marge pour chaque famille de SEC-13. Couvrir les combinaisons par tests unitaires et évaluer une répartition de la suite si nécessaire, sans retirer de preuve E2E. | QA et DevOps |
| Dépassement des budgets 3D ou du poids initial | Moyenne / élevé | Mesurer chaque modèle puis la scène à 20 objets, sur GPU libre. Vérifier l’absence du banc de test dans la production. | Ingénieur 3D et QA |
| Ajout hors plateau ou sur un objet | Moyenne / élevé | Tester les deux formes de plateau, les appuis autorisés, la saturation et le repli au centre. | Ingénieur 3D |
| Incompatibilité entre versions majeures | Moyenne / élevé | Vérifier les versions réellement installées avant chaque famille. Distinguer dates de correction et de fusion pour chaque échéance de sécurité. | Développeur et sécurité |

Sur la [PR #54](https://github.com/rolkapone/P152/actions/runs/53152995157), le job Playwright a pris **25 min 58 s sur 30 min** avec 150 tests réussis sur 150, soit **4 min 02 s de marge**. La durée varie selon le runner. Le job de la [PR #52](https://github.com/rolkapone/P152/pull/52) avait pris environ 14 min 49 s pour 146 tests. Ne pas lancer deux campagnes en parallèle.

Les contrôles mobiles d’[US-008](../qa/US-008.md) et d’[US-010](../qa/US-010.md) ont eu lieu en émulation. La [décision 63](../decisions.md) limite le report à la mesure des 30 FPS sur smartphone réel pour ces deux stories.
