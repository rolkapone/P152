SEC-13 · TypeScript 6 — VERDICT: PASS

Revue renforcée du 1er janvier 2027 sur le commit technique de `feature/SEC-13-typescript` comparé à `main`. Deux fichiers modifiés, le manifeste et le verrou. Aucun constat bloquant ni dérogation.

| Sévérité | Source | Emplacement | Problème | Correction ou décision | Confiance |
|---|---|---|---|---|---|
| INFO | Semgrep | `src/render/scene/PerfProbe.tsx:2,55,178,208` | Quatre mentions de la sonde E2E déjà présentes sur `main`. | Conserver la règle et le contrôle de production. La sonde reste absente de `dist`. | Haute |

## Verrou, provenance et licences

- `package.json:74` et `pnpm-lock.yaml:2248,4709` remplacent TypeScript 5.9.3 par 6.0.3. Les 508 autres résolutions restent identiques. Les 509 entrées portent une intégrité SHA-512 sans autre source. Le graphe du verrou installé par pnpm 10.34.7 concorde avec le verrou versionné.
- Les onze paquets qui déclarent TypeScript comme dépendance paire admettent 6.0.3. Les différences dans les références de `i18next` et `react-i18next` proviennent uniquement de leur paire optionnelle TypeScript. Leurs versions ne changent pas. Aucun import du compilateur trouvé dans leurs modules JavaScript.
- La [version publiée sur npm](https://registry.npmjs.org/typescript/6.0.3) renvoie au [dépôt Microsoft](https://github.com/microsoft/TypeScript). Publication du 16 avril 2026, au-delà des 72 heures exigées par `pnpm-workspace.yaml:8`. Sept mainteneurs déclarés et plus de 440 millions de téléchargements du paquet sur la semaine terminée le 31 décembre 2026.
- [Signature npm](https://docs.npmjs.com/about-registry-signatures/) vérifiée avec les clés publiques du registre. Empreinte de l’archive conforme au verrou. Les 140 fichiers installés correspondent à l’archive, sans fichier supplémentaire. Aucune attestation SLSA identifiée. Le contrôle porte sur l’archive distribuée et ne démontre pas la reproductibilité depuis les sources.
- Le manifeste et `LICENSE.txt` indiquent Apache-2.0. Le paquet n’a aucune dépendance d’exécution, aucun script d’installation ou de préparation et aucun module natif ou WASM. Les commandes `tsc` et `tsserver` sont des lanceurs JavaScript. Les scripts autorisés restent limités à `esbuild` et `simple-git-hooks`. Les 81 entrées de production passent `scripts/check-licenses.mjs` sans refus ni réexamen.

## Entrées non fiables et typage

- **Nouveau lecteur ou changement d’exécution, non.** Aucun changement applicatif, réseau, stockage, journal, gestion d’erreur ou validation de données. Le compilateur intervient dans le développement et la CI. Le changement de version n’ajoute aucune suppression de diagnostic. Le `@ts-expect-error` de `src/ui/i18n/config.test.ts:22` vérifiait déjà le rejet d’une clé de traduction inconnue.
- **Profils stricts, oui.** `pnpm typecheck` relancé sous Node 24.24.0, sortie 0. `tsc --showConfig` confirme 201 fichiers pour le projet et 35 pour le noyau. Les deux profils conservent `strict`, `noEmit` et le réglage préexistant `skipLibCheck`. Aucun `noCheck` activé. `tsconfig.core.json` conserve ES2023 sans bibliothèque DOM ni types ambiants.
- **Refus exercés, oui.** Neuf essais indépendants en mémoire avec l’API du compilateur. Le noyau accepte le cas valide et refuse DOM, Node, JSX, accès indexé non vérifié, propriété optionnelle explicitement indéfinie et valeur nulle. Le profil général refuse aussi une valeur indéfinie et un paramètre implicitement `any`. Ces contrôles complètent `tests/unit/lint-rules.test.ts:136–151` et la [revue](../../reviews/SEC-13.md).

## Contrôles de livraison

- `pnpm audit` ne signale aucun avis à tous les niveaux de gravité, développement compris. OSV-Scanner 2.7.0 ne signale rien sur les 509 paquets sans exclusion. TLS vérifié avec les autorités système, certificat public approuvé par Windows monté temporairement en lecture seule pour OSV.
- Gitleaks 8.30.0 sans fuite sur le commit technique et `dist`. Identités GitHub noreply conformes, aucun coautorat ni fichier privé. Semgrep 1.181.0 avec règles locales hors réseau sur 172 fichiers, aucune erreur ni alerte ERROR. Manifeste et verrou vérifiés séparément.
- **Production, oui.** Les en-têtes de `dist` correspondent à `renderHeadersFile()`, sans `unsafe-inline` ni `unsafe-eval`. Les dix fichiers ne montrent ni compilateur, ni carte de sources, ni marqueur de test interdit. Les scripts conservent les poids de la [famille Vitest](SEC-13-vitest.md), soit 183 615 et 263 154 octets gzip.
- La [PR #9](https://github.com/rolkapone/P152/pull/9) vise TypeScript 7.0.2 selon la [fiche](../../archive/stories/SEC-13.md). Elle reste distincte de cette livraison.

**Non vérifié ici.** Aucun accès GitHub, build ou test navigateur relancé. E2E, CodeQL, Dependency Review, règles Semgrep distantes et CI de PR restent à confirmer.
