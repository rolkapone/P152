# ADR-OPS-08 — Passage à ESLint 10 : `defineConfig`, aucun plugin remplacé, pair de `jsx-a11y` non déclaré

> Index des ADR : [index.md](index.md). Statut : **Accepté** le 2026-12-31 après la [revue de sécurité SEC-09](../security/scans/SEC-09.md). Précise [ADR-OPS-02](ADR-OPS-02.md), dont le reste est inchangé (flat config, Prettier, hooks, `--max-warnings 0`).

**Contexte.** L'avis GHSA-g3hv-75wg-m249 (minimatch `>=7.0.0 <11.0.1`, déni de service par motif de glob) touchait minimatch 10.2.6, tiré par `typescript-eslint`. Le correctif n'existe qu'en minimatch 11, que seules les versions récentes d'ESLint 10 et de `typescript-eslint` acceptent. Une exception de sécurité courait jusqu'au 2026-11-30 ([exceptions](../security/exceptions.md), décision 46). `minimumReleaseAge` refuse toute version publiée depuis moins de 3 jours (ADR-OPS-01).

**Décision initiale du 24 novembre 2026.**

| Paquet | Avant | Après | Remarque |
|---|---|---|---|
| `eslint` | 9.39.5 | 10.15.0 | publié le 2026-11-13 |
| `@eslint/js` | 9.39.5 | 10.0.1 | |
| `typescript-eslint` | 8.72.0 | 8.73.0 | 8.74.0 (2026-11-23) a moins de 3 jours |
| `eslint-plugin-react-hooks` | 7.1.1 | inchangé | déclare ESLint 10 dans ses pairs |
| `eslint-config-prettier` | 10.1.8 | inchangé | pair `eslint >=7` |
| `eslint-plugin-jsx-a11y` | 6.10.2 | inchangé | **pair `^3` à `^9` : ESLint 10 non déclaré** (voir ci-dessous) |

- **Aucun plugin remplacé, aucune nouvelle dépendance directe**, aucun script d'installation (`onlyBuiltDependencies` inchangé).
- **Configuration** : `eslint.config.js` utilise `defineConfig` de `eslint/config` à la place de `tseslint.config`, déprécié par `typescript-eslint`. La configuration résolue (14 fichiers témoins) ne diffère que par ce qu'ESLint 10 change lui-même. Trois règles ajoutées à `eslint:recommended`, gardées en erreur et testées sur un échantillon : `no-unassigned-vars`, `no-useless-assignment`, `preserve-caught-error`. Deux options par défaut : `no-shadow-restricted-names` passe `reportGlobalThis` de `false` à `true` (plus strict), `no-constant-binary-expression` reçoit la nouvelle option `checkRelationalComparisons: false` (comportement inchangé). **Aucune règle désactivée ni abaissée**, aucun fichier source retouché pour le lint.
- **Dépendances transitives** : 13 paquets entrent dans le lockfile, tous tirés par `eslint` 10 ou `minimatch` 11. Cache de lint d'`eslint` : `file-entry-cache` 11 et `flat-cache` 6 (nouvelles majeures), puis `cacheable`, `@cacheable/memory`, `@cacheable/utils`, `keyv` 5, `@keyv/bigmap`, `@keyv/serialize`, `hookified` (deux versions), `qified`, `hashery`. Par `minimatch` 11 : `@isaacs/nonrecursive-glob-match`. Par `eslint-scope` 9 : `@types/esrecurse`. `@eslint/eslintrc` et ses dépendances sortent ; le lockfile passe de 530 à 525 paquets.
- **minimatch** : 10.2.6 sort de l'arbre, remplacé par 11.0.9 (`eslint`, `@eslint/config-array`, `@typescript-eslint/typescript-estree`). `pnpm audit` : aucune vulnérabilité. OSV-Scanner 2.7.0 sur `pnpm-lock.yaml`, sans entrée `[[IgnoredVulns]]` : aucun avis ; le même scan sur le lockfile d'avant la montée signale bien 1 avis (minimatch 10.2.6), ce qui valide la mesure. L'exception est clôturée.
- **minimatch 3.1.5 reste dans l'arbre**, par `eslint-plugin-jsx-a11y` seul (`minimatch ^3.1.2`). Cette version est hors de la plage de l'avis et n'est signalée par aucun des deux outils.

**Pair non satisfait de `eslint-plugin-jsx-a11y` 6.10.2.**
- *Fait* : sa dernière version (2024-10-26) ne liste pas ESLint 10 ; `pnpm install` affiche un avertissement « unmet peer ». L'avertissement est laissé visible (pas de `peerDependencyRules.allowedVersions`).
- *Risque* : une règle d'accessibilité qui cesserait de signaler sans erreur, aujourd'hui ou après une mise à jour mineure d'ESLint 10.
- *Preuve* : le plugin n'utilise que `context.options`, `context.report` et `context.settings`, tous conservés par ESLint 10 (les API retirées, `context.getScope`, `getSourceCode`, `getFilename`…, n'y figurent pas). `tests/unit/lint-rules.test.ts` (« third-party rules still report under ESLint 10 ») vérifie à chaque `pnpm check` que `jsx-a11y/alt-text`, `click-events-have-key-events` et `aria-role` signalent toujours, ainsi que `react-hooks`, `typescript-eslint`, `no-eval` et les trois nouvelles règles recommandées.
- *Condition de sortie* : dès qu'une version du plugin déclare ESLint 10, la monter et retirer cette note. Si l'un de ces tests échoue, ou si le plugin n'a toujours pas suivi à l'arrivée d'ESLint 11, le remplacer : nouvelle dépendance, donc story en voie RENFORCÉE. Suivi dans [dette.md](../dette.md).

**Conséquences.** (+) Plus aucune version vulnérable de minimatch ; outillage de lint sur une majeure maintenue (ESLint 9 est en maintenance) ; trois règles recommandées de plus. (−) Un avertissement de pair à chaque installation tant que `jsx-a11y` n'a pas publié ; `typescript-eslint` reste une version mineure derrière jusqu'au prochain lot de maintenance.

**Alternatives écartées.**
1. **Rester en ESLint 9 et forcer minimatch 11 par `overrides`** : majeure de minimatch non prévue par ESLint 9 et ses paquets ; un lint qui casse ou qui se tait sans prévenir est pire que l'avis lui-même.
2. **Remplacer `eslint-plugin-jsx-a11y` dès maintenant** : une dépendance nouvelle et des règles à re-régler, alors que le plugin fonctionne et que des tests le prouvent.
3. **Faire taire l'avertissement de pair** (`peerDependencyRules`) : masquerait le signal qui rappelle la condition de sortie.
4. **Prolonger l'exception** (plan B de la story) : inutile, la montée passe sans désactiver de règle.

## Mise à jour du 31 décembre 2026 avant livraison

De nouveaux avis ont été signalés après la revue de novembre. Pour corriger les versions touchées, seule la dépendance directe de développement `vite` passe de 7.3.7 à 7.3.8. Les autres corrections restent dans les plages permises par les paquets parents.

| Chaîne concernée | Versions retenues dans le verrou |
|---|---|
| ESLint et cross-env | `cross-spawn` 7.1.1 |
| jsdom | `ws` 8.23.4 et `parse5` 8.1.1, qui requiert désormais `entities` 9.0.0 ou compatible |
| ESLint et TypeScript | `minimatch` 11.0.25, qui requiert au minimum `@isaacs/nonrecursive-glob-match` 1.1.13 et `brace-expansion` 5.1.6 |
| Babel, TypeScript et make-dir | `semver` 6.3.2 et 7.8.6 selon la majeure attendue |

Les dix versions ont plus de 72 h selon les dates de publication du registre npm. La plus récente, `minimatch` 11.0.25, date du 25 décembre à 21 h 29 UTC. Aucun de ces paquets ne déclare de script `preinstall`, `install` ou `postinstall`. Les dérogations, les réglages pnpm et les seuils restent inchangés.

Avec Node 24.24.0 et pnpm 10.34.7, `pnpm install --frozen-lockfile` et `pnpm check` réussissent. Les 746 tests passent et les deux bundles compressés pèsent 184,7 et 269,1 kB. Sur le verrou corrigé, `pnpm audit` et OSV ne signalent aucune vulnérabilité connue.
