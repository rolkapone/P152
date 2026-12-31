# ADR-OPS-08 — Passage à ESLint 10 : `defineConfig`, aucun plugin remplacé, pair de `jsx-a11y` non déclaré

> Index des ADR : [index.md](index.md). Statut : **Proposé** (SEC-09, 2026-11-24 ; à accepter à la revue). Précise [ADR-OPS-02](ADR-OPS-02.md), dont le reste est inchangé (flat config, Prettier, hooks, `--max-warnings 0`).

**Contexte.** L'avis GHSA-g3hv-75wg-m249 (minimatch `>=7.0.0 <11.0.1`, déni de service par motif de glob) touchait minimatch 10.2.6, tiré par `typescript-eslint`. Le correctif n'existe qu'en minimatch 11, que seules les versions récentes d'ESLint 10 et de `typescript-eslint` acceptent. Une exception de sécurité courait jusqu'au 2026-11-30 ([exceptions](../security/exceptions.md), décision 46). `minimumReleaseAge` refuse toute version publiée depuis moins de 3 jours (ADR-OPS-01).

**Décision.**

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
