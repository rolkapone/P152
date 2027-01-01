SEC-13 · Vite 8 et plugin React 6 — VERDICT: PASS

Revue renforcée du 1er janvier 2027 sur le commit technique de `feature/SEC-13-vite` comparé à `main`. Seuls le manifeste, le verrou et les réglages pnpm changent. Aucun constat bloquant ni dérogation.

| Sévérité | Source | Emplacement | Problème | Correction ou décision | Confiance |
|---|---|---|---|---|---|
| INFO | Revue des licences | `pnpm-lock.yaml` | 12 entrées Lightning CSS sous MPL-2.0 | Usage de compilation accepté, sans redistribution du compilateur dans le site. | Haute |
| INFO | Semgrep | `src/render/scene/PerfProbe.tsx:2,55,178,208` | Quatre mentions de la sonde E2E déjà présentes sur `main` | Conserver les contrôles. Aucun marqueur dans la production. | Haute |

## Résolution et provenance

- `package.json:61,76` fixe Vite 8.4.6 et `@vitejs/plugin-react` 6.4.0. Le plugin demande Vite `^8.0.0` et la version retenue expose `./internal`. Node 24.24.0 satisfait les deux moteurs. Les dépendances directes de production restent identiques.
- Le [changement de compilateur de Vite](https://vite.dev/guide/migration) introduit Rolldown 1.6.0. Le retrait de la version imposée de Rollup 4.64.7 est justifié. Aucune résolution Rollup dans le verrou, aucun chemin actif dans `pnpm why rollup`. Les anciens répertoires locaux du magasin virtuel pnpm ne sont plus référencés.
- Comparaison des verrous de 525 à 523 résolutions, avec 37 ajouts, 39 retraits et aucune réécriture des 486 entrées conservées. Les 523 résolutions portent une intégrité SHA-512, sans autre source. Les versions directes correspondent au manifeste. Les paquets et le graphe du verrou installé concordent avec le verrou versionné.
- Les 37 archives ont été lues en mémoire depuis `registry.npmjs.org`, sans exécuter leur contenu. Noms, versions, empreintes SHA-512 et [signatures du registre](https://docs.npmjs.com/about-registry-signatures/) vérifiés pour chacune. La plus récente, Vite 8.4.6 publiée le 24 décembre 2026, dépasse 200 heures pour un minimum de 72 heures (`pnpm-workspace.yaml:8`).
- Les 24 attestations SLSA publiées mentionnent les dépôts attendus et les mêmes empreintes, dont les 17 paquets de Rolldown et de ses plateformes. Pas d’attestation annoncée pour Lightning CSS et ses 11 variantes ni pour `source-map-js`. Les signatures npm ont été vérifiées indépendamment de ce rapprochement des métadonnées SLSA.
- Le registre recense trois mainteneurs pour chacun des deux outils directs et quatre pour Rolldown. Les trois dépôts correspondent aux projets Vite et Rolldown. Chacun de ces paquets dépasse 140 millions de téléchargements sur la semaine terminée le 31 décembre 2026.

## Scripts, binaires et licences

- Aucun `preinstall`, `install`, `postinstall` ni `binding.gyp` à la racine des 37 archives. `lightningcss` déclare `prepare: patch-package`. Le projet consomme son archive publiée. La liste des scripts autorisés reste limitée à `esbuild` et `simple-git-hooks` (`pnpm-workspace.yaml:4–6`). Aucun travail de compilation en attente dans les métadonnées pnpm.
- Rolldown référence 16 paquets de plateforme, dont une variante WASI, et Lightning CSS 11. Vite utilise aussi `napi-windows-process-start-time` 0.1.0 pour lire la date de démarrage d’un processus Windows. Les 224 fichiers comparés des 12 paquets ajoutés présents localement sont identiques aux archives, dont les quatre fichiers `.node` de Rolldown, Lightning CSS et du module Windows pour x64 et ARM64.
- Ces binaires peuvent exécuter du code lors de la compilation malgré la restriction des scripts d’installation. Le chargeur Rolldown accepte `NAPI_RS_NATIVE_LIBRARY_PATH`. Aucun remplacement de chemin dans les workflows, les scripts projet ou l’environnement examiné. Conserver l’installation verrouillée et les jobs de compilation sans secret.
- Les manifestes des 37 archives indiquent 23 licences MIT, une Apache-2.0, une BSD-3-Clause et 12 MPL-2.0. Les 12 dernières ont été revues selon la [politique du dépôt](../ci-security.md) et la [FAQ Mozilla, question 5](https://www.mozilla.org/en-US/MPL/2.0/FAQ/). Les références à Lightning CSS dans `dist` se limitent à des variables CSS générées. Revoir la licence si le compilateur lui-même est distribué.
- Les 81 entrées de `pnpm licenses list --prod --json` passent `scripts/check-licenses.mjs` sans refus ni réexamen. Les notices de production restent dans `dist/THIRD_PARTY_LICENSES.md`.

## Entrées non fiables et livraison

- **Nouveau lecteur ou changement de validation, non.** Aucun changement applicatif, réseau, stockage, journal, traitement d’erreur ou format de données. Le seul nouveau périmètre de confiance est l’outillage de compilation.
- **CSP et isolation, oui.** `vite.config.ts:14–20` conserve le plugin d’en-têtes et désactive les cartes de sources. Les fichiers `_headers` de production et E2E correspondent exactement à `renderHeadersFile()`, sans `unsafe-inline` ni `unsafe-eval`. `public/react-aria-pressable.css` et ses deux copies sont identiques à `main`.
- Aucun binaire natif, fichier WASM, carte de sources ni marqueur interdit par `scripts/check-bundle.mjs:8–24` dans la production. La sonde reste cantonnée au build E2E. Poids gzip vérifiés de 183 615 et 263 154 octets, sous les plafonds de 195 000 et 295 000. La [revue](../../reviews/SEC-13.md) consigne les tests et les parcours sous CSP.
- **Audits complets, oui.** `pnpm audit` ne relève aucun avis, toutes sévérités et dépendances de développement comprises. OSV-Scanner 2.7.0 analyse les 523 paquets sans exclusion ni alerte. TLS reste vérifié avec les autorités système, dont le certificat public de confiance Windows monté temporairement en lecture seule pour OSV.
- Gitleaks 8.30.0 sans fuite sur le commit technique et `dist`. Identités GitHub noreply conformes, aucun coautorat ni chemin privé. Semgrep 1.181.0 avec règles locales hors réseau sur 172 fichiers, dont la configuration Vite. Aucune erreur d’analyse ni alerte ERROR. Les trois fichiers de dépendances ont fait l’objet des vérifications spécifiques ci-dessus.
- Les PR Dependabot [#29](https://github.com/rolkapone/P152/pull/29) et [#13](https://github.com/rolkapone/P152/pull/13) restent ouvertes. Le [journal de #13](https://github.com/rolkapone/P152/actions/runs/40268962537/job/121397418933) confirme l’échec sur `./internal` avec le plugin 6.1.2 et Vite 7.3.7. Relier les deux PR à la livraison avant clôture. L’incident de [#12](https://github.com/rolkapone/P152/pull/12) relève de la famille Vitest.

**Non vérifié ici.** Aucun binaire tiers exécuté pour la revue des archives, aucune reconstruction depuis les sources ni validation indépendante des signatures Sigstore des attestations. Aucun test applicatif relancé. CodeQL, Dependency Review, règles Semgrep distantes et CI de PR restent à confirmer.
