SEC-13 · Vitest 5 et couverture V8 — VERDICT: PASS

Revue renforcée du 1er janvier 2027 sur le commit technique de `feature/SEC-13-vitest` comparé à `main`. Seuls le manifeste et le verrou changent. Aucun constat bloquant ni dérogation.

| Sévérité | Source | Emplacement | Problème | Correction ou décision | Confiance |
|---|---|---|---|---|---|
| INFO | Revue des rapports | `.github/workflows/ci.yml:33–51` | Le rapport HTML reprend des sources et exécute ses propres scripts. | Conserver l’artefact séparé du site et le traiter comme non fiable sur une PR externe. | Haute |
| INFO | Semgrep | `src/render/scene/PerfProbe.tsx:2,55,178,208` | Quatre mentions de la sonde E2E déjà présentes sur `main`. | Conserver la règle et le contrôle de production. La sonde reste absente de `dist`. | Haute |

## Dépendances et provenance

- `package.json:62,77` fixe `vitest` et `@vitest/coverage-v8` à 5.1.2. Le fournisseur de couverture exige exactement cette version de Vitest. Le moteur accepte Node 24.24.0 et Vite 8.4.6. Aucune modification des dépendances de production.
- Le verrou passe de 523 à 509 résolutions, avec 12 ajouts, 26 retraits et 497 entrées conservées à l’identique. Les 509 intégrités sont en SHA-512, sans autre source. Versions directes conformes au manifeste, paquets et graphe identiques au verrou installé par pnpm 10.34.7.
- Les 12 archives de `registry.npmjs.org` ont été contrôlées en mémoire. Les noms, versions, [signatures npm](https://docs.npmjs.com/about-registry-signatures/), empreintes SHA-512 et 266 fichiers installés concordent. Les 11 attestations SLSA publiées indiquent les dépôts attendus et les mêmes empreintes. `js-tokens` 10.0.3 ne publie pas d’attestation.
- La version la plus récente, `magic-string` 1.5.4, avait 85 heures lors du contrôle. La limite reste de 72 heures (`pnpm-workspace.yaml:8`). Les deux outils directs renvoient à [vitest-dev/vitest](https://github.com/vitest-dev/vitest). Le registre indique respectivement cinq et quatre mainteneurs, avec plus de 60 millions de téléchargements chacun sur la semaine terminée le 31 décembre 2026.
- Aucun script `preinstall`, `install`, `postinstall` ou `prepare`, aucun `binding.gyp`, binaire natif ou module WASM dans les ajouts. La liste de scripts autorisés reste limitée à `esbuild` et `simple-git-hooks`. Les 12 manifestes déclarent MIT. Les 81 entrées de production passent `scripts/check-licenses.mjs` sans refus ni réexamen.
- Le rapport HTML embarque séparément Readex Pro sous [SIL OFL 1.1](https://openfontlicense.org/open-font-license-official-text/). Les deux copies de la police conservent le texte de licence et le copyright fournis par `@vitest/istanbul-lib-report` 2.2.0. Cette police n’entre pas dans le site.

## Entrées non fiables et couverture

- **Changement des entrées applicatives, non.** Aucun changement de code, d’import, de stockage, de réseau, de CSP ou de traitement des erreurs dans Deskfit. Les seuils de `vite.config.ts:37–50` et la graine par défaut de `tests/unit/setup/fastCheck.ts:7` restent inchangés.
- **Sources des rapports délimitées, oui.** Les 129 chemins LCOV correspondent à des fichiers suivis sous `src/`. Le contrôle des pages HTML et du LCOV n’a retrouvé ni chemin de poste local ni adresse électronique. Les 322 pages référencent six scripts locaux, sans script en ligne ni chargement de ressource distante identifié.
- **Ressources distinctes du site, oui.** Les 24 fichiers annexes du rapport et de sa copie LCOV correspondent aux ressources du paquet, après ajout de l’en-tête de commentaire prévu pour les scripts. Le tri réécrit le HTML des en-têtes du tableau (`sorter.js:83`). Le thème utilise une liste de valeurs admises et conserve la préférence dans le stockage local ou un cookie (`theme.js:96–118`). Ces comportements sont propres au rapport.
- **Isolation en CI, oui.** `.gitignore:4` exclut `coverage/`. Le job de tests publie son artefact pour 14 jours avec les droits de lecture du dépôt. Le job de compilation crée `dist` séparément. Le contrôle de production télécharge uniquement `dist` (`.github/workflows/ci.yml:46–72,280–283`). Aucun rapport HTML issu d’une PR ne doit servir de page du site.
- **Écart de couverture expliqué, oui.** Le LCOV actuel compte 2 372 lignes sur 2 864, 1 507 branches sur 1 671 et 541 fonctions sur 668. `getDerivedStateFromError` est à zéro appel, comme son corps à la ligne 35 de `src/render/Viewport.tsx`. La [revue](../../reviews/SEC-13.md) explique l’ancien décompte de deux appels et confirme les 884 tests. Le scénario d’échec existe dans `tests/e2e/scene-states.spec.ts:45`.

## Historique et contrôles de livraison

- [PR #8](https://github.com/rolkapone/P152/pull/8) ouverte et non fusionnable au contrôle. Son [journal](https://github.com/rolkapone/P152/actions/runs/40268839130/job/121397046343) montre Vitest 5.0.5 avec couverture 4.1.12 et 29 erreurs de format, un objet reçu à la place du texte attendu.
- [PR #12](https://github.com/rolkapone/P152/pull/12) ouverte et non fusionnable au contrôle. Son [journal](https://github.com/rolkapone/P152/actions/runs/40268957025/job/121397403804) montre Vitest 4.1.12 avec couverture 5.0.5 et 29 erreurs `coverageFilesDirectory`. L’échec génératif distinct concerne une clé interdite avec la graine `-2135101290`. Le générateur filtre désormais les clés imbriquées et les tests négatifs vérifient leur rejet (`src/core/io/parseSetup.fuzz.test.ts:89–100,232–255`). La revue confirme la réussite des neuf tests avec cette graine. Relier les deux PR à la livraison avant clôture.
- `pnpm audit` ne signale aucun avis, développement compris. OSV-Scanner 2.7.0 ne signale rien sur les 509 paquets sans exclusion. TLS vérifié avec les autorités système, certificat public approuvé par Windows monté temporairement en lecture seule pour OSV.
- Gitleaks 8.30.0 sans fuite sur le commit technique, `coverage` et `dist`. Identités GitHub noreply conformes, aucun coautorat ni fichier privé. Semgrep 1.181.0 avec règles locales hors réseau sur 172 fichiers, aucune erreur ni alerte ERROR. Manifeste et verrou vérifiés séparément.
- Les dix fichiers de `dist` ne contiennent ni rapport de couverture, ni binaire natif, ni carte de sources, ni marqueur de test interdit. En-têtes identiques à `renderHeadersFile()`. Scripts de 183 615 et 263 154 octets gzip, comme [après la mise à jour de Vite](SEC-13-vite.md).

**Non vérifié ici.** Pas de seconde validation cryptographique des attestations Sigstore. Aucun build ou test applicatif relancé pour ce scan. Les E2E, CodeQL, Dependency Review, règles Semgrep distantes et CI de PR restent à confirmer.
