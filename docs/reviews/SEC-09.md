SEC-09 — VERDICT: APPROVE

## Revue de livraison du 31 décembre 2026

Le reviewer confirme APPROVE sur `feature/SEC-09-eslint-10-livraison`. Le contenu intégré correspond aux sept commits locaux, avec une identité Git conforme. Les tests de lint couvrent maintenant les trois nouvelles règles sur des exemples invalides puis corrigés. L’ADR et la justification de la clôture de l’exception ont été complétés.

`pnpm check` réussit avec 746 tests dans 50 fichiers. Les bundles compressés pèsent 184,7 et 269,1 kB pour des plafonds de 195 et 295 kB. Les trois essais de compatibilité de `jsx-a11y` réussissent malgré sa plage de versions déclarée. La revue ne relance pas les E2E locaux sur ce diff sans changement d’interface. Voir aussi la [revue de sécurité](../security/scans/SEC-09.md) et les contrôles de la PR.

## Correction 1 du 31 décembre 2026

APPROVE après mise à jour de Vite et des dépendances transitives signalées par les scans. Les dix versions retenues respectent la période de 72 h. Les 17 références transitives examinées respectent leurs plages. Aucun script d’installation ni dérogation supplémentaire. Le développeur a relancé `pnpm check` avec succès et le reviewer a confirmé 207 tests ciblés, les budgets des bundles et `git diff --check`.

## Revue initiale

Cycle 1, voie RENFORCÉE, branche `feature/SEC-09-eslint-10` (4 commits, auteur et committer en noreply). Revue du 2026-11-24, en lecture seule.

## Bloquant

- Aucun.

## Non bloquant

- `docs/architecture/ADR-OPS-08.md:3` et `docs/architecture/index.md:59` : ADR-OPS-08 accepté côté revue ; passer « Proposé » à « Accepté » avant la PR, après l'avis du secdevops.
- `docs/architecture/ADR-OPS-08.md:19` : « identique à trois règles près » est incomplet. ESLint 10 change aussi deux options par défaut : `no-shadow-restricted-names` (`reportGlobalThis` false → true, plus strict) et `no-constant-binary-expression` (nouvelle option `checkRelationalComparisons: false`). Aucun affaiblissement ; une ligne à ajouter.
- `docs/architecture/ADR-OPS-08.md` ne cite pas les 13 paquets transitifs nouveaux (`file-entry-cache` 11, `flat-cache` 6, `cacheable`, `@cacheable/memory`, `@cacheable/utils`, `keyv` 5, `@keyv/bigmap`, `@keyv/serialize`, `hookified` ×2, `qified`, `hashery`, `@isaacs/nonrecursive-glob-match`, `@types/esrecurse`), tous tirés par `eslint` 10 ou `minimatch` 11.
- `docs/security/exceptions.md:10` : « hors de la plage » est vrai aujourd'hui (OSV : 7.0.0 à 11.0.1, avis modifié le 2026-11-04), mais l'alerte code scanning #12 visait bien minimatch 3.1.5 avant cette révision. Mentionner la révision de l'avis pour la traçabilité.
- `tests/unit/lint-rules.test.ts:421-430` : les 3 tests des règles ajoutées par ESLint 10 vérifient la sévérité dans la config, pas un signalement ; un échantillon de code par règle prouverait le comportement.
- `tests/unit/lint-rules.test.ts:402-419` : 3 règles `jsx-a11y` échantillonnées sur 34 ; suffisant avec la preuve d'API ci-dessous, à élargir si le plugin reste sans version compatible.
- Docs périmés, hors diff : `docs/security/ci-security.md:63` (« une exception en cours ») et `:206` (« ESLint 9 déprécié → SEC-06 ») ; `docs/stories/SEC-06.md:13` (critère absorbé encore ouvert) ; `docs/architecture/transverse.md:95` ; `docs/ETAT.md:45` et `:43` (bundle mesuré sur la branche : 184,7 / 269,1 kB gz).
- Hors périmètre : `pnpm-workspace.yaml` garde l'override `rollup: 4.64.7`, dont le rappel de retrait date du 2026-10-23.

## Vérifications faites

- `pnpm check` : vert (Prettier, ESLint `--max-warnings 0`, deux `tsc`, 743 tests / 50 fichiers, build, bundle 184,7 / 269,1 kB gz sous 195 / 295).
- Config résolue ESLint 9.39.5 contre 10.15.0, sur 25 fichiers témoins : 0 règle retirée ou abaissée, 3 ajoutées en erreur ; fichiers ignorés, plugins, parser et globals identiques. Aucun `eslint-disable`, `@ts-ignore` ni `"off"` dans le diff.
- `eslint-plugin-jsx-a11y` 6.10.2 : n'utilise que `context.options`, `context.report` et `context.settings` ; aucun accès à `sourceCode` ni aux API retirées. Pair `^3` à `^9` confirmé.
- `src/core/io/parseSetup.ts` : branche réellement inatteignable (`checkEntry` rejette toute entrée absente avant `normalize`). Test différentiel ancien / nouveau : 20 035 entrées (33 fixtures, 20 000 mutations à graine fixe), 1 498 acceptées, 0 différence. `parseSetup` n'est importé par aucun module hors `core` : E2E non relancés par la revue (122 verts côté developer).
- Tests ajoutés : 15 cas, sans dépendance au temps ; graine fast-check fixe.
- `pnpm audit` : aucune vulnérabilité connue. `pnpm why minimatch` : 3.1.5 (`jsx-a11y` seul) et 11.0.9 ; 10.2.6 absent.
- Lockfile : en phase avec `package.json` (`--frozen-lockfile`), aucune source hors registre, aucun `requiresBuild`.
- Docs du diff : aucun SHA, aucune adresse e-mail ; ADR, exceptions, dette et fiche cohérents entre eux.
- Non vérifié par la revue : OSV-Scanner en Docker, dates de publication et licences des paquets (secdevops).

## Critères d'acceptation

- [x] ESLint 10 et plugins, lint vert sans règle désactivée, ADR consigné — comparaison de config résolue, `pnpm lint`, ADR-OPS-08
- [x] minimatch vulnérable absent, exception clôturée — `pnpm audit`, `pnpm why`, `osv-scanner.toml`, `exceptions.md` et [scan OSV du verrou final](../security/scans/SEC-09.md)
- [x] Dette US-003 : `from ".."` dans `core`, TS7026 par compilation réelle, branche de `withDefaults` supprimée — tests unitaires, fuzz, différentiel
- [x] Règles maison : tests conservés — diff de `lint-rules.test.ts` : 38 ajouts, 0 retrait
- [x] `pnpm check` vert et [revue approfondie PASS](../security/scans/SEC-09.md) après correction 1.
