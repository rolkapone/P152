# Dette et suivi (fichier unique)

Regroupe les anciennes sections « Dette et suivi » du backlog (issues de US-003, US-004, US-005, US-006), dédoublonnées et classées par story de rattachement. Les décisions du PO sont dans [decisions.md](decisions.md). Les critères déjà ajoutés aux fiches (par exemple SEC-06) restent dans les fiches : ici, un renvoi.

## Hors story (à rattacher au sprint en cours ou à SEC-06)
- (issu de US-005) Timeouts de 5 s des tests unitaires lourds sous charge (SEC-06, developer).

## Suivi ouvert (constats du Sprint 3, 2026-11-01)
- `shell.spec.ts:76` « follows the system theme » a échoué une fois. À surveiller ; si récidive, ouvrir une story de correction (SEC-06 : tests dépendants de l'état, pas du temps réel).
- Alerte Scorecard #7 (License) : acceptée comme choix du PO, dépôt public avec `LICENSE` propriétaire (décisions 47 et 48, [SEC-07](archive/stories/SEC-07.md)). Aucun paiement. Scorecard #6 (SecurityPolicy) corrigée le 2026-11-02 ; d’après l’audit du 23 novembre, #5 (BranchProtection) et #9 (Maintained) restaient ouvertes. Vérifier leur état actuel avant intervention.
- L’audit du 23 novembre a relevé des échecs de Dependabot pour `docker-compose`. Le suivi des images Playwright et Semgrep reste dans [SEC-06](stories/SEC-06.md).
- (audit du 2026-11-23) `pnpm check` était rouge en local depuis le 2026-11-10 : Prettier lisait les sauvegardes de `equipe/` (non versionné). Corrigé par `.prettierignore`.

## Suivi ouvert (SEC-09, 2026-11-24)
- `eslint-plugin-jsx-a11y` 6.10.2 ne déclare pas ESLint 10 dans ses pairs (avertissement « unmet peer » à l'installation). Il fonctionne et des tests de lint le prouvent ([ADR-OPS-08](architecture/ADR-OPS-08.md)). À monter dès qu'une version déclare ESLint 10 ; à remplacer si un test « third-party rules » de `tests/unit/lint-rules.test.ts` échoue (story en voie RENFORCÉE). Il tire aussi minimatch 3.1.5, hors de la plage de l'avis GHSA-g3hv-75wg-m249. Rattachement proposé : prochain lot de maintenance (developer).
- `typescript-eslint` 8.74.0 (moins de 3 jours le 2026-11-23, refusé par `minimumReleaseAge`) et `globals` 17.14.0 (hors périmètre de SEC-09) non montés : prochain lot de maintenance ou Dependabot.

## SEC-06
- PR de forks, constat antérieur à SEC-03b. Les envois de rapports SARIF vers GitHub peuvent échouer avec le jeton en lecture seule et faire échouer la CI. Vérifier les cas concernés et préserver le verdict des analyses sans élargir les droits des forks. Aucun changement de ces envois dans SEC-03b.
Fiche : [stories/SEC-06.md](stories/SEC-06.md).
- drei (LOW) et dette de test (critères ajoutés à SEC-06, issus de US-004).
- Règle de lint `waitForTimeout` : variantes calculées, alias et déstructuration non couverts (issu de US-005).
- `connectSceneDesk()` (`App.tsx:23`) abonné au niveau du module sans désabonnement (double abonnement HMR, dev seulement) ; SEC-06.

## US-008 et US-009
- **Traité pour US-008** ([PR #52](https://github.com/rolkapone/P152/pull/52)). Les [tests de rendu](../tests/unit/object-layer.test.ts) vérifient que les champs supplémentaires tolérés par `StudioSceneSchema` ne changent ni la forme ni les matériaux des cinq premiers modèles. Voir la [revue de sécurité](security/scans/US-008.md).
- **Ouvert pour [US-009](archive/stories/US-009.md)**. Se limiter aux champs validés dans les quatre générateurs suivants. Répéter les tests dédiés et compléter les contrôles M-04 et SR-05 du [modèle de menaces](security/threat-model.md).
- Ombre de contact jugée lourde sous un bureau vide (mineur QA de US-004) : à l'origine rattachée à US-008 ; traitée par la décision 31 dans US-006.

## US-012 ou US-017
- Mineur QA, prochaine story qui touche `src/` caméra : Reset après Top en mode animé laisse 35 à 43 pixels différents de la vue par défaut (imperceptible) ; lisser la convergence dans `viewRig.ts` (graphics-engineer) ; critère : après Top puis Reset, la capture diffère de la vue par défaut de 0 pixel.
- `clampPoseInto` (`src/render/math/camera.ts`) sans garde explicite si le rayon permis < `minDistance` (inatteignable aujourd'hui ; avec US-012 ou US-017). Non bloquant, issu de la revue de US-006.

## US-018
- Dette US-003 traitée dans US-018. Libellés de la décision 29 (`1 MB` pour 1 Mio, 50 objets), rejet des caractères C1 et bidi dans le nom et les libellés, import unique de Zod dans `src/`. Contrôles dans [setupFiles](../tests/unit/setupFiles.test.ts), [lint-rules](../tests/unit/lint-rules.test.ts) et [save](../tests/e2e/save.spec.ts) pour le mode jitless sous la CSP du vrai build de production.

## US-019 ou US-021
- `sameSetupDesk` (`src/core/commands/desk.ts`) compare des params littéraux : normaliser avant de comparer (revue de US-006, non bloquant).

## US-021 et US-022 (mesures)
- [US-022](stories/US-022.md) couvre la bascule automatique sur ordinateur et le parcours de référence Chromium et Firefox. [ADR-3D-08](architecture/ADR-3D-08.md) décrit les seuils et la simulation. À confirmer dans l’image CI limitée, dix passages sans échec, Firefox sous Xvfb et marge du plancher SwiftShader à partir de `fps-20.json`. Le budget de 60 images/s reste à mesurer sur ordinateur de milieu de gamme.
- La mesure des 30 FPS sur smartphone réel est abandonnée ([décision 68](decisions.md)). Les contrôles mobiles d’[US-007](qa/US-007.md), d’[US-008](qa/US-008.md) et d’[US-010](qa/US-010.md) ont eu lieu en émulation ([décisions 60 et 63](decisions.md)).
- Suivis distincts d’US-022 à conserver pour les contrastes des icônes, la suite complète Firefox et le pic isolé de 33,3 ms non reproduit sur le bureau 180 × 160. Le contrôle Firefox d’US-007 couvre un parcours clavier ciblé.
- US-005 et US-006 ont eu respectivement cinq et deux répétitions locales. La [QA US-007](qa/US-007.md) a réussi 1 440 tests sur 1 440 avec `--repeat-each=10` sous Windows. La [campagne de référence en conteneur limité et le stress local](qa/ci-e2e-runner.md) restent à réaliser pour SEC-06.
- `THREE.Clock` deprecated : créé par `@react-three/fiber` 9.8.2 ; non corrigeable sans R3F plus récent. Suivi à chaque mise à jour de R3F, rattaché à US-022.

## CI
- Répartir la suite Playwright en plusieurs lots exécutés en parallèle, sans retirer de test ni relever le délai de 30 min. Le job a pris de 15 à 25 min au Sprint 4.

## En attente du PO
- Dépendance `dependency-review-action` en v5 (majeure) acceptée par secdevops, hors critère de [SEC-08](archive/stories/SEC-08.md) : à confirmer, puis décision.

## R4 et option i18n
- Nom de catalogue lu en `name.en` seulement (`src/core/catalog/desk.ts`, `deskChoices`) : exception à i18n (texte de catalogue, sans clé), à consigner par ADR ou décision ; reprise avec une 2e langue ([plus tard](backlog-plus-tard.md)).
- INFO (R4) : le `Text` du catalogue accepte les caractères de contrôle ; à durcir avant tout catalogue ouvert.

## Traité (pour mémoire)
- [SEC-13](archive/stories/SEC-13.md), PR #56. Vite 8 utilise Rolldown. L’ancienne version imposée de Rollup a été retirée et Rollup est absent du verrou et du graphe installé ([vérification](security/scans/SEC-13-vite.md)).
- [SEC-13](archive/stories/SEC-13.md), PR #60. Le hook `commit-msg` utilise le chemin fourni par Git. Les [essais](reviews/SEC-13.md) ont réussi dans un dépôt isolé et une copie de travail liée, y compris avec des noms de fichiers contenant des espaces.
- [US-010](archive/stories/US-010.md), PR #54. En mouvement réduit, `animation-duration` vaut désormais `0s` dans les [tokens de conception](design/ui/tokens.css) et ceux de [l’application](../src/ui/styles/tokens.css). Voir le [contrôle UX-10](qa/US-010.md).
- Après [l’échec suivant la PR #53](https://github.com/rolkapone/P152/actions/runs/53077336967/job/164364871476), seul le [test d’endurance des 100 cycles](../tests/unit/object-layer.test.ts) dispose de 10 s. Il a réussi en 3,157 s sur la [PR #54](https://github.com/rolkapone/P152/actions/runs/53152995157). Le suivi des autres tests sous charge reste ouvert dans [SEC-06](stories/SEC-06.md).
- [US-007](archive/stories/US-007.md), PR #49. `deskSpec` tient compte de la hauteur. Les [tests du catalogue](../src/core/catalog/desk.test.ts) rejettent les noms de modèles vides, trop longs ou comportant une langue supplémentaire. Les [captures QA](qa/US-007.md) confirment que « cm » reste sur sa ligne à 1 024 et 1 366 px.
- La règle de position du dock est précisée dans [US-005, UX-7](archive/annexes/US-005-ux-design.md#critères-ux). Les [seuils de couverture](../vite.config.ts) de `src/state` sont fixés à 90 %. Le budget des bundles est acté dans la [décision 43](decisions.md).
- [SEC-06a](archive/stories/SEC-06a.md), PR #47. La garde CodeQL bloque la CI au seuil High. La [preuve négative](reviews/SEC-06a.md) a été obtenue sur la PR #46, fermée sans fusion. L’exécution planifiée du fuzz et sa notification d’échec réelle restent à observer.
- (SEC-09, 2026-11-24) ESLint 10 : minimatch vulnérable sorti de l'arbre, exception clôturée ([exceptions](security/exceptions.md), [ADR-OPS-08](architecture/ADR-OPS-08.md)). Dette de US-003 soldée : `from ".."` accepté dans `core` et test TS7026 par compilation réelle (déjà en place depuis US-005 T0, tests de lint complétés), branche inatteignable de `withDefaults` supprimée.
- SEC-03a : correctif MEDIUM CSP React Aria. US-005 : texte neutre de l'état `failed`, mise à jour maquette / design-system §9 et §14 (info-bulle immédiate au focus clavier), budget de taille du shell : voir [archive/stories/SEC-03a.md](archive/stories/SEC-03a.md) et [archive/stories/US-005.md](archive/stories/US-005.md).
- (US-005) Mode direct du Sprint 3, PR #23 (2026-11-01) : `tokens.css` en mouvement réduit `0s !important`, retrait de `:where(.pane *)`, `fonts.css` en `url()` seul, boutons de la carte d'erreur en pleine largeur. Constat du 2026-11-01 : ces points étaient marqués « faits » mais absents du code ; corrigés en PR #23.
- (SEC-06, LOW #2 secdevops) Repli de `crypto.randomUUID` (`src/app/App.tsx`, secure context uniquement) : TypeError en HTTP sur IP du LAN. Repli `crypto.getRandomValues` et test, PR #23 (D3).
- Fuzz de `parseSetup` (PR #18, 2026-10-31 ; rouvert par la revue sécurité de US-006) : générateur sans clés interdites à toute profondeur, graine fast-check globale (`FC_SEED`). Contre-exemple `extensions.{"".{"".prototype}}` (graine 60940642) couvert ; le parseur était correct, le générateur ne filtrait que le premier niveau (LOW #1 secdevops).
