# Backlog — P152 (nom provisoire du produit : « Deskfit »)

## Plan de release

| Indicateur | Valeur |
|---|---|
| Points MVP (Must + Should) | **99** (Must 89, Should 10) ; +1 pt : SEC-03a passe de 1 à 2 pts (correctif CSP React Aria, finding MEDIUM US-004) ; **+3 pts le 2026-10-20 : US-005 passe de 5 à 8 pts** (design natif v0.4, décision 32) |
| Dont stories sécurité (SEC-01 à SEC-05) | 9 (Must 8, Should 1) |
| Points « Could » MVP (hors total, bonus) | 9 (US-021, US-023, SEC-06) |
| Maintenance et licence hors total MVP (ajoutées le 2026-11-01) | SEC-07 1, SEC-08 2, SEC-09 3, SEC-13 5, SEC-06a 3 (extrait de SEC-06 : SEC-06 passe à 2) = 14 pts, comptés dans la vitesse mais pas dans les 99 |
| Points livrés | **88 / 99 = 88,9 %**. Par sprint : 16, 16, 3, 11, 15, 13 et 14 pts MVP. |
| Vitesse moyenne | **15 pts par sprint**, maintenance incluse (16 + 16 + 12 + 16 + 15 + 13 + 14 sur sept sprints, soit 14,6). |
| Dernier sprint validé | [Sprint 7](sprints/sprint-7.md#revue) validé le 2 janvier 2027, **14 / 14 pts livrés** : US-013 (3), US-019 (3), US-018 (3), US-016 (3), US-024 (2). |
| Sprint en cours | Aucun. Sprint 8 proposé, à engager par le PO : US-025 (2), US-020 (3), US-022 (3), SEC-04 (1), SEC-03b (1), SEC-05 (1), soit 11 pts. |
| Projection MVP | 11 pts restants, soit un sprint. SEC-03b et SEC-05 dépendent de l’accord du PO pour la mise en ligne. |
| Dernière mise à jour | 2027-01-02, Sprint 7 validé. |

Détail du recalcul : 83 pts (kickoff) + SEC-01 (3) + SEC-02 (1) + SEC-03a (2 depuis la fin du Sprint 1) + SEC-03b (1) + SEC-04 (1) + SEC-05 (1) + US-024 (2, réglages d'alertes) + US-025 (2, Help et préférences d'affichage) = 96, puis +3 (US-005 5 → 8, restylage natif v0.4) = **99**. Les autres éléments issus de US-004 (dette, mineurs QA) sont des critères ajoutés à des stories existantes ou à SEC-06 (Could), sans point supplémentaire.
Hypothèse : le premier déploiement public n'a lieu qu'à la fin du MVP (SEC-03a avant le premier push, SEC-03b avant ce déploiement, SEC-05 juste avant la release).

Légende : priorité MoSCoW, estimation en points (1, 2, 3, 5, 8). Tags `[UI]` = écran, `[3D]` = scène/rendu/assets.
Convention de langue : documents en français ; textes visibles dans l'app en **anglais** (libellés cités entre guillemets = texte UI anglais). Unités métriques (mm/cm), **sauf la diagonale d'écran affichée en pouces avec son équivalent en mm** (décision 8).
Les critères UX/UI de ce document viennent de `docs/design/ux/principes.md`, `docs/design/ux/wireframes-mvp.md` (W1 à W11) et `docs/design/ui/design-system.md`. Maquettes : `docs/design/ui/maquettes/index.html` ; DA 3D : `docs/design/3d/direction-artistique.md` ; catalogue : `docs/design/3d/assets-mvp.md` et `assets/catalog/`.

## Questions pour le PO

Questions A à F de fin de Sprint 1 : **répondues le 2026-10-20** (voir [decisions.md](decisions.md), n° 22 à 28) ; G reste ouverte. Détail dans `docs/sprints/sprint-1.md`, section « Questions pour le PO ») : A. dépôt GitHub et premier push ; B. e-mail nominatif ou noreply dans les commits ; C. Docker pour Semgrep ; D. ombre de contact ; E. texte de l'état `failed` ; F. contenu du Sprint 2 ; G. questions long terme.

Aucune question ouverte pour le Sprint 2 : la question 1 (bornes du bureau) est **tranchée par le PO le 2026-10-20** ([décision 30](decisions.md) : rectangulaire 800–2400 × 500–1000 × 600–1300 mm ; angle 1200–2400 × 1000–2000 mm).

### Questions ouvertes à long terme (non bloquantes pour le MVP, issues du threat model §12)
- **Affiliation (R5)** : des liens d'affiliation sont-ils compatibles avec la promesse de neutralité vis-à-vis des marques ? Si oui, déclaration « affiliate links » et classement indépendant de la commission ?
- **Âge minimum des comptes (R6)** : 13, 15 ou 16 ans ?
- **Hébergement des données dans l'UE (R6/R7)** : exigé pour le backend et le fournisseur IA, même à coût supérieur ?

---


## Ordre du backlog fonctionnel

**Le placement à la main fait partie du cœur du MVP.** Le bras à pince de base reste dans [US-009](archive/stories/US-009.md). Les variantes de bras et de positions d’écran seront estimées à part, plus tard, avec les assets ([US-125](backlog-plus-tard.md#us-125)). Le périmètre et les points restent inchangés.

L’ordre suit les [décisions 64, 67 et 73](decisions.md). Le Sprint 7 est livré, le Sprint 8 reste à engager.

| Sprint | Stories | Pts |
|---|---|---:|
| S5 (livré) | US-009, US-011, US-012 | 15 |
| S6 (livré) | US-014, US-015, US-017 | 13 |
| S7 (livré) | US-013, US-019, US-018, US-016, US-024 | 14 |
| S8 (proposé) | US-025, US-020, US-022, SEC-04, SEC-03b, SEC-05 | 11 |

US-025 précède US-020, qui en dépend. Tout saut ou changement d’ordre requiert l’accord du PO.

## Stories

Statuts au 2 janvier 2027. Chaque ligne renvoie à la fiche de la story. La voie « — » reste à attribuer au planning pour les stories ouvertes. Voir la [dette](dette.md), les [décisions du PO](decisions.md) et les [versions suivantes](backlog-plus-tard.md).

| Id | Titre | Tags | Voie | Pts | Statut | Sprint | Fiche |
|---|---|---|---|---|---|---|---|
| US-001 | Setup repo, build et CI | — | — | 3 | DONE | S1 | [fiche](archive/stories/US-001.md) |
| US-002 | Threat model initial | — | — | 2 | DONE | S1 | [fiche](archive/stories/US-002.md) |
| US-003 | Architecture socle et modèle de données du setup | — | — | 3 | DONE | S1 | [fiche](archive/stories/US-003.md) |
| SEC-01 | Pipeline sécurité en CI | — | — | 3 | DONE | S1 | [fiche](archive/stories/SEC-01.md) |
| SEC-02 | Durcissement du dépôt GitHub public | — | RENFORCÉE | 1 | DONE | S2 | [fiche](archive/stories/SEC-02.md) |
| SEC-03a | Génération des en-têtes de sécurité (`_headers`, CSP) et CSP de React Aria | — | — | 2 | DONE | S2 | [fiche](archive/stories/SEC-03a.md) |
| SEC-03b | Déploiement sécurisé sur Cloudflare Pages | — | — | 1 | TODO | — | [fiche](stories/SEC-03b.md) |
| SEC-06 | Durcissement CI (reste, après extraction de SEC-06a) | — | — | 2 | TODO | — | [fiche](stories/SEC-06.md) |
| SEC-06a | Garde CodeQL, fuzz hebdomadaire, ancrage Semgrep | — | RENFORCÉE | 3 | DONE | S3 | [fiche](archive/stories/SEC-06a.md) |
| SEC-07 | Licence propriétaire du dépôt | — | EXPRESS | 1 | DONE | S3 | [fiche](archive/stories/SEC-07.md) |
| SEC-08 | Maintenance des dépendances, lot 1 | — | STANDARD | 2 | DONE | S3 | [fiche](archive/stories/SEC-08.md) |
| SEC-09 | Maintenance, lot 2a : ESLint 10 | — | RENFORCÉE | 3 | DONE | S3 | [fiche](archive/stories/SEC-09.md) |
| SEC-13 | Maintenance, lot 2b : autres majeures | — | RENFORCÉE | 5 | DONE | S4 | [fiche](archive/stories/SEC-13.md) |
| SEC-04 | Mention « vos données restent dans ce navigateur » | [UI] | — | 1 | TODO | — | [fiche](stories/SEC-04.md) |
| SEC-05 | Revue de sécurité avant la release MVP | — | — | 1 | TODO | — | [fiche](stories/SEC-05.md) |
| US-004 | Scène 3D de base et caméra orbitale | [UI][3D] | — | 5 | DONE | S1 | [fiche](archive/stories/US-004.md) |
| US-005 | Shell de l'application en anglais | [UI] | RENFORCÉE | 8 | DONE | S2 | [fiche](archive/stories/US-005.md) |
| US-006 | Choisir un bureau dans un catalogue | [UI][3D] | STANDARD | 5 | DONE | S2 | [fiche](archive/stories/US-006.md) |
| US-007 | Dimensions personnalisées du bureau | [UI] | STANDARD | 3 | DONE | S3 | [fiche](archive/stories/US-007.md) |
| US-008 | Modéliser 5 objets 3D paramétrables (écran, boîtier PC, clavier, souris, tapis) | [3D] | STANDARD | 8 | DONE | S4 | [fiche](archive/stories/US-008.md) |
| US-009 | Modéliser 4 objets 3D paramétrables (support manette, bras d’écran, paire d’enceintes, lampe) | [3D] | STANDARD | 5 | DONE | S5 | [fiche](archive/stories/US-009.md) |
| US-010 | Ajouter un objet à la scène | [UI][3D] | STANDARD | 3 | DONE | S4 | [fiche](archive/stories/US-010.md) |
| US-011 | Panneau de propriétés de l'objet | [UI] | STANDARD | 5 | DONE | S5 | [fiche](archive/stories/US-011.md) |
| US-012 | Déplacer un objet à la souris | [3D] | STANDARD | 5 | DONE | S5 | [fiche](archive/stories/US-012.md) |
| US-013 | Sélectionner, pivoter, dupliquer, supprimer | [UI][3D] | STANDARD | 3 | DONE | S7 | [fiche](archive/stories/US-013.md) |
| US-014 | Détection de débordement du bureau | [3D] | STANDARD | 3 | DONE | S6 | [fiche](archive/stories/US-014.md) |
| US-015 | Détection d'encombrement et collisions | [3D] | STANDARD | 5 | DONE | S6 | [fiche](archive/stories/US-015.md) |
| US-016 | Alertes de profondeur utile | [3D] | STANDARD | 3 | DONE | S7 | [fiche](archive/stories/US-016.md) |
| US-017 | Affichage des alertes | [UI][3D] | STANDARD | 5 | DONE | S6 | [fiche](archive/stories/US-017.md) |
| US-024 | Réglages des alertes (écran « Alert settings ») | [UI] | STANDARD | 2 | DONE | S7 | [fiche](archive/stories/US-024.md) |
| US-018 | Sauvegarde locale et restauration | [UI] | RENFORCÉE | 3 | DONE | S7 | [fiche](archive/stories/US-018.md) |
| US-019 | Annuler / rétablir | [UI] | STANDARD | 3 | DONE | S7 | [fiche](archive/stories/US-019.md) |
| US-020 | Écran d'accueil et démarrage guidé | [UI] | — | 3 | TODO | — | [fiche](stories/US-020.md) |
| US-025 | Help, thème et préférences d'affichage | [UI] | — | 2 | TODO | — | [fiche](stories/US-025.md) |
| US-022 | Budgets de performance et tests E2E de référence | — | — | 3 | TODO | — | [fiche](stories/US-022.md) |
| US-021 | Utilisation tactile sur tablette (à réétudier) | [UI] | — | 5 | TODO | — | [fiche](stories/US-021.md) |
| US-023 | Capture d'écran du setup | [UI][3D] | — | 2 | TODO | — | [fiche](stories/US-023.md) |

## Notes par epic

- **Epic D — Modélisation 3D.** Les 9 modèles procéduraux originaux sont compris dans les 8 et 5 points d’US-008 et US-009. Leurs [budgets par objet](design/3d/assets-mvp.md#synthèse) s’appliquent dès le MVP. [US-124 en R4](backlog-plus-tard.md#us-124) couvre la création de modèles originaux plus détaillés, hors des 99 points du MVP.

- **Epic F — Alertes « ça rentre ? »** (US-014 à US-017, US-024) : seules les alertes de niveau **Error** rendent le verdict « Doesn't fit » ; les **Warning** et **Info** sont des conseils ("tips"). Error = débordement, chevauchement, profondeur de bureau insuffisante ; Warning = encombrement > seuil, zone libre insuffisante ; Info = confort (décision 8, [decisions.md](decisions.md)).
- **Vigilance [US-014](archive/stories/US-014.md).** En vue Top, la perspective peut faire paraître le haut d’une tour hors du plateau. Vérifier son emprise au sol. Sur un plateau de 1 400 mm, une tour de 210 mm centrée à −535 mm garde 60 mm à gauche (700 − 535 − 105).
