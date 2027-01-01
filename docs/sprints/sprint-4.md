# Sprint 4 — Ajouter les cinq premiers objets au bureau

**16 / 16 points livrés le 1er janvier 2027. Sprint validé par le PO le même jour** ([décision 65](../decisions.md)). Le périmètre et le budget relèvent des [décisions 61 à 63](../decisions.md).

**Objectif.** Permettre de composer un premier setup à l’échelle réelle en ajoutant un écran, un boîtier PC, un clavier, une souris et un tapis depuis la bibliothèque.

## Engagement et capacité

| Ordre | Story | Points | Dépendances et résultat vérifiable |
|---|---|---:|---|
| 1 | [US-008](../archive/stories/US-008.md) [3D] | 8 | Socle US-003 et scène existante. Cinq modèles procéduraux vérifiables sans interface d’ajout. |
| 2 | [US-010](../archive/stories/US-010.md) [UI][3D] | 3 | Interface US-005 et modèles US-008. Ajout, placement initial et sélection automatique. |
| 3 | [SEC-13](../archive/stories/SEC-13.md) | 5 | Après les objets et SEC-09. Mises à jour majeures dans l’ordre de la fiche, une PR par famille. |

Les 11 pts produit portent le MVP à **46 / 99 pts** (53 restants). Les 5 pts de maintenance comptent dans la moyenne de **15 pts par sprint** sur quatre sprints. Aucune dépense. Les relevés globaux ne permettent ni d’attribuer la consommation à chaque story ni de la comparer aux estimations en points.

## Conception et réalisation

1. Le [parcours UX](../design/ux/stories/US-010.md) fournit les dix critères d’ajout. Le 1er janvier 2027, avant le code, l’équipe a présenté au PO la [maquette des cinq ajouts](../design/ui/maquettes/US-010.html) avec la [planche 3D et les vues de dessus](../design/3d/US-008.md).
2. US-008 — les [cinq modèles](../archive/stories/US-008.md) ont été livrés le 1er janvier après un cycle de correction sur le nombre de ventilateurs de la tour. [Revue APPROVE](../reviews/US-008.md), [QA PASS](../qa/US-008.md) et [sécurité PASS](../security/scans/US-008.md).
3. US-010 — la [bibliothèque et l’ajout](../archive/stories/US-010.md) ont été livrés le 1er janvier après deux cycles de correction. La fiche réunit les liens vers la revue de code, le contrôle design, la QA et le scan de sécurité.
4. SEC-13 — les [cinq familles d’outils](../archive/stories/SEC-13.md#livraison-par-famille) ont été livrées en cinq PR, de Vite à lint-staged. Chacune a obtenu une revue APPROVE et un verdict de sécurité PASS, avec 884 tests locaux et 150 E2E réussis.

## Board

| Story | Voie | Statut | Cycles | Prochain agent | PR |
|---|---|---|---|---|---|
| US-008 | STANDARD | DONE | 1 / 3 | — | [#52](https://github.com/rolkapone/P152/pull/52) |
| US-010 | STANDARD | DONE | 2 / 3 | — | [#54](https://github.com/rolkapone/P152/pull/54) |
| SEC-13 | RENFORCÉE | DONE | 0 / 3 | — | [#56 à #60](../archive/stories/SEC-13.md#livraison-par-famille) |

## Revue

Les trois stories ont été livrées dans l’ordre prévu. La bibliothèque ajoute un objet à la fois et le sélectionne. Elle recherche une position libre et utilise le centre de la partie principale en dernier recours. À ce stade, « Fit not checked » indique que les alertes de compatibilité restent au [backlog](../backlog.md#ordre-du-backlog-fonctionnel).

**Démo sous Windows**

1. Dans PowerShell à la racine du projet, lancer `pnpm dev`, puis ouvrir l’adresse locale affichée.
2. Sur le bureau de 140 × 70 cm, ouvrir « Objects ». Ajouter Monitor, Keyboard, Mouse, PC case puis Desk mat. Vérifier le [résultat](../qa/US-010/light-1366.jpg), le compteur et la sélection du tapis.
3. Vérifier que le clavier et la souris reposent sur le tapis. Recharger la page, choisir un bureau d’angle et refaire le parcours. La [vue du bureau en L](../qa/US-010/corner-1600.jpg) montre les cinq objets hors de la découpe.

**Contrôles et limites de la revue**

- La [QA des cinq modèles](../qa/US-008.md) et celle de [l’ajout](../qa/US-010.md) ont contrôlé 20 objets sur RTX 5070 et le rendu mobile en émulation. La [décision 63](../decisions.md) limite le report aux 30 FPS sur smartphone réel pour ces deux stories.
- Le [contrôle de sécurité du lot EXPRESS](../security/scans/sprint-4-express.md) a reçu le verdict **PASS**. Pour SEC-13, les [cinq exécutions sur `main` après fusion](../archive/stories/SEC-13.md#ci-après-fusion) ont réussi. Les signatures Sigstore n’ont pas été vérifiées indépendamment.

## Rétro

**Ce qui a marché.** Les tests des géométries avant l’interface ont détecté les ventilateurs fractionnaires. La séparation des cinq familles d’outils a permis d’isoler les incompatibilités et de fermer les six PR Dependabot remplacées.

**Difficultés.** Deux cycles ont été nécessaires pour conserver le focus, les erreurs et la scène visibles en paysage sur les petits écrans. Les durées de Playwright ont varié selon le runner. La [PR #54](https://github.com/rolkapone/P152/actions/runs/53152995157) a gardé 4 min 02 s de marge. Pour SEC-13, la marge minimale a été de 4 min 05 s sur la PR #59. Aucun test retiré, aucune répartition de la suite et aucun changement du délai de 30 min.

**Suivi des actions du Sprint 3.** La première revue d’US-010 a bien contrôlé les petites hauteurs d’écran. Le planning a signalé l’absence de données de consommation par story. Aucune échéance de sécurité distincte à rapprocher des dates de fusion pour ces trois stories.

| Action proposée | Responsable |
|---|---|
| Vérifier dès le premier passage la reprise après erreur et le dernier bouton à 320 px de hauteur. | QA et design UI |
| Relever la durée du job Playwright sur chaque PR et évaluer une répartition si la marge se réduit. | DevOps |

## Correction avant validation

En démo, le deuxième écran se posait devant le premier et le cachait. Les tests vérifiaient l’absence de collision, pas la visibilité. La [PR #61](https://github.com/rolkapone/P152/pull/61) place les écrans côte à côte, empêche la tour de cacher un écran et refuse l’ajout avec un message quand la place manque. Elle a réussi 917 tests unitaires et la suite Playwright de la CI.

**Leçon.** Regarder une capture de chaque combinaison courante d’objets avant de présenter une story de placement.
