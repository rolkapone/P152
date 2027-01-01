# Sprint 4 — Ajouter les cinq premiers objets au bureau

**US-010 en cours le 1er janvier 2027 · 8 / 16 points livrés.** Le PO a validé le périmètre et le budget ([décisions 61 à 63](../decisions.md)).

**Objectif.** Permettre de composer un premier setup à l’échelle réelle en ajoutant un écran, un boîtier PC, un clavier, une souris et un tapis depuis la bibliothèque.

## Engagement et capacité

| Ordre | Story | Points | Dépendances et résultat vérifiable |
|---|---|---:|---|
| 1 | [US-008](../stories/US-008.md) [3D] | 8 | Socle US-003 et scène existante. Cinq modèles procéduraux vérifiables sans interface d’ajout. |
| 2 | [US-010](../stories/US-010.md) [UI][3D] | 3 | Interface US-005 et modèles US-008. Ajout, placement initial et sélection automatique. |
| 3 | [SEC-13](../stories/SEC-13.md) | 5 | Après les objets et SEC-09. Mises à jour majeures dans l’ordre de la fiche, une PR par famille. |

L’engagement de **16 pts sans achat** dépasse de 1,3 pt la moyenne des trois sprints (14,7). Aucune story supplémentaire prévue. La livraison des cinq modèles porte le MVP à **43 / 99 pts** (56 restants). US-010 le porterait à 46 / 99 pts. Le second lot de modèles, l’édition des propriétés, le déplacement et les alertes restent au backlog.

Aucune dépense pour US-008. Seuls des relevés globaux du compte sont disponibles. La consommation de quota par story et sa comparaison au devis restent donc indisponibles. Les points estiment le travail.

## Conception et réalisation

1. Le [parcours UX](../design/ux/stories/US-010.md) fournit les dix critères d’ajout. Le 1er janvier 2027, avant le code, l’équipe a présenté au PO la [maquette des cinq ajouts](../design/ui/maquettes/US-010.html) avec la [planche 3D et les vues de dessus](../design/3d/US-008.md).
2. US-008 — les [cinq modèles](../stories/US-008.md) ont été livrés le 1er janvier après un cycle de correction sur le nombre de ventilateurs de la tour. [Revue APPROVE](../reviews/US-008.md), [QA PASS](../qa/US-008.md) et [sécurité PASS](../security/scans/US-008.md).
3. US-010 — sur `feature/US-010-add-objects`, l’ingénieur 3D livre la commande de placement et le rendu, puis le développeur raccorde l’état et l’interface. Les tests distinguent la limite de 50 objets du scénario de performance à 20 objets.
4. SEC-13 — le développeur traite successivement Vite, Vitest, TypeScript, jsdom et lint-staged. Pour chaque famille, le DevOps suit les PR correspondantes et la sécurité vérifie le verrou avant fusion.

Pour chaque tâche, un commit. Après la revue de code, contrôler en parallèle le design si applicable, la QA des stories UI/3D et la sécurité. La voie STANDARD cible le diff. La voie RENFORCÉE comprend la revue approfondie et la mise à jour du modèle de menaces. Toute dépendance nouvelle ou tout asset téléchargé impose une réévaluation de la voie.

## Board

| Story | Voie | Statut | Cycles | Prochain agent | PR |
|---|---|---|---|---|---|
| US-008 | STANDARD | DONE | 1 / 3 | — | [#52](https://github.com/rolkapone/P152/pull/52) |
| US-010 | STANDARD | IN PROGRESS | 0 / 3 | graphics-engineer puis developer | — |
| SEC-13 | RENFORCÉE | TODO | 0 / 3 | developer après US-010 | — |

## Risques et suivi de la rétro

| Risque | Probabilité / impact | Parade | Responsable |
|---|---|---|---|
| Charge supérieure à la vitesse moyenne | Moyenne / élevé | Faire le point après chaque livraison. Signaler au PO tout arbitrage de périmètre. | Scrum Master |
| Dépassement du temps Playwright | Élevée / élevé | Surveiller la marge sur US-010. Couvrir les combinaisons par tests unitaires et évaluer une répartition de la suite si nécessaire, sans retirer de preuve E2E. | QA et DevOps |
| Dépassement des budgets 3D ou du poids initial | Moyenne / élevé | Mesurer chaque modèle puis la scène à 20 objets, sur GPU libre. Vérifier l’absence du banc de test dans la production. | Ingénieur 3D et QA |
| Ajout hors plateau ou sur un objet | Moyenne / élevé | Tester les deux formes de plateau, les appuis autorisés, la saturation et le repli au centre. | Ingénieur 3D |
| Incompatibilité entre versions majeures | Moyenne / élevé | Vérifier les versions réellement installées avant chaque famille. Distinguer dates de correction et de fusion pour chaque échéance de sécurité. | Développeur et sécurité |

Sur la [PR #52](https://github.com/rolkapone/P152/pull/52), Playwright a réussi **146 / 146 tests** en environ 14 min 49 s sur les 30 min disponibles, soit 15 min 11 s de marge. La durée varie selon le runner. Les trois jobs de référence au planning prenaient environ [24 min](https://github.com/rolkapone/P152/actions/runs/53054134680). Ne pas lancer deux campagnes en parallèle.

La [QA d’US-008](../qa/US-008.md) a mesuré la cadence sur RTX 5070 et contrôlé le rendu mobile en émulation. La mesure physique des 30 FPS reste reportée ([décision 63](../decisions.md)). Dès la première revue d’US-010, vérifier le message de limite sur un panneau de faible hauteur.
