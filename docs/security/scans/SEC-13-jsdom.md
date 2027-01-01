SEC-13 · jsdom 30 — VERDICT: PASS

Revue renforcée du 1er janvier 2027 sur le commit technique de `feature/SEC-13-jsdom` comparé à `main`. Les changements concernent le manifeste, le verrou et les prérequis Node du README et de l’ADR-OPS-01. Aucun constat bloquant ni dérogation.

| Sévérité | Source | Emplacement | Problème | Correction ou décision | Confiance |
|---|---|---|---|---|---|
| INFO | Revue de Vitest | `vite.config.ts:23–36` | L’environnement jsdom de Vitest autorise les scripts présents dans le HTML. | Conserver les données de test non fiables sous forme de texte. Aucune exécution de balise script observée. | Haute |
| INFO | Semgrep | `src/render/scene/PerfProbe.tsx:2,55,178,208` | Quatre mentions de la sonde E2E déjà présentes sur `main`. | Conserver les contrôles du build. La sonde reste absente de la production. | Haute |

## Verrou, moteur et dépendances CSS

- `package.json:9,70` fixe jsdom 30.1.3 et Node `>=24.15.0 <25`, en accord avec `README.md:7` et [ADR-OPS-01](../../architecture/ADR-OPS-01.md). `.npmrc:1` conserve `engine-strict=true`. La CI utilise la branche 24 de `.nvmrc`.
- Les plages de versions des 502 résolutions admettent Node 24.15.0 et 24.24.0. La version 24.14.9 échoue pour jsdom, deux paquets `@asamuzakjp` et `w3c-xmlserializer`. Le minimum a été vérifié par contraintes. Les essais ont tourné sous Node 24.24.0 et pnpm 10.34.7.
- Le verrou passe de 509 à 502 résolutions, avec 16 ajouts, 23 retraits et 486 entrées conservées à l’identique. Toutes portent une intégrité SHA-512 sans autre source. Versions directes conformes au manifeste, paquets et graphe identiques au verrou installé. Les dépendances de production ne changent pas.
- Les 16 ajouts appartiennent au graphe de 37 paquets de jsdom. Les six relations de dépendance paire CSS sont satisfaites par `@csstools/css-parser-algorithms` et `@csstools/css-tokenizer` 4.0.3 ainsi que `css-tree` 3.2.1. Le module facultatif `canvas` reste absent.

## Provenance, scripts et licences

- Les 16 archives officielles npm ont été lues en mémoire. Les noms, versions, [signatures npm](https://docs.npmjs.com/about-registry-signatures/), empreintes SHA-512 et 1 179 fichiers installés concordent. Les huit attestations SLSA publiées mentionnent les dépôts attendus et les mêmes empreintes. Les huit autres versions n’annoncent pas d’attestation.
- La version la plus récente, `lru-cache` 11.6.8, avait 159 heures pour un minimum de 72 (`pnpm-workspace.yaml:8`). [jsdom 30.1.3](https://registry.npmjs.org/jsdom/30.1.3) a été publié le 15 octobre 2026. Le registre indique le dépôt `jsdom/jsdom`, six mainteneurs et plus de 150 millions de téléchargements du paquet sur la semaine terminée le 31 décembre.
- Aucun `preinstall`, `install`, `postinstall` ni `binding.gyp` dans les ajouts. Les scripts `prepare` de jsdom, Undici, `lru-cache` et `whatwg-url` concernent la préparation des paquets. Seules les installations d’`esbuild` et `simple-git-hooks` restent autorisées à exécuter des scripts. Aucun travail de compilation en attente dans les métadonnées pnpm.
- Aucun nouveau module natif. Undici 8.14.1 embarque dans son JavaScript quatre variantes WebAssembly des analyseurs HTTP llhttp et Milo, avec et sans SIMD. Ces fichiers font partie des archives vérifiées. Les 16 manifestes déclarent 14 licences MIT, une MIT-0 et une BlueOak-1.0.0. La notice ISC de Milo est incluse. Les 81 entrées de production passent `scripts/check-licenses.mjs` sans refus ni réexamen.

## Entrées non fiables et isolation

- **Nouvelle entrée applicative, non.** Aucun changement de code, d’import, de stockage, de traitement d’erreur ou de réseau. Le projet DOM de `vite.config.ts:27–35` ne surcharge ni le document initial, ni les ressources, ni l’agent utilisateur. Aucun appel à `JSDOM.fromURL`, injection de HTML externe ou chargement volontaire de script distant trouvé dans les tests de composants.
- **Scripts et réseau contrôlés, oui.** L’adaptateur jsdom de Vitest 5.1.2 crée un document vide avec `runScripts: "dangerously"`. `jsdom/lib/api.js:250–273` laisse le chargement automatique de ressources désactivé. Les requêtes explicites restent possibles. Ne pas traiter cet environnement de test comme un bac à sable pour du HTML externe.
- **Observation à l’exécution, oui.** Les 297 tests de composants des 24 fichiers passent sur deux exécutions. La seconde a enregistré 24 créations de fenêtres dans les processus de test. Aucun événement de connexion cliente Node, de requête HTTP ou Undici, ni d’exécution de balise script par jsdom. Les compteurs ont été chargés pour la durée du contrôle seulement. L’avertissement `getContext()` dû à l’absence de `canvas` reste sans échec associé.
- **Production, oui.** `pnpm why jsdom --prod` ne relève aucun chemin. Les dix fichiers de `dist` ne montrent ni émulateur, ni analyseurs WebAssembly d’Undici, ni sonde de test ou carte de sources. Les en-têtes correspondent à `renderHeadersFile()` sans `unsafe-inline` ni `unsafe-eval`. Les scripts conservent les poids de la [famille TypeScript](SEC-13-typescript.md), soit 183 615 et 263 154 octets gzip.

## Contrôles de livraison

- `pnpm audit` ne signale aucun avis, développement compris. OSV-Scanner 2.7.0 ne signale rien sur les 502 paquets sans exclusion. TLS vérifié avec les autorités système, certificat public approuvé par Windows monté temporairement en lecture seule pour OSV.
- Gitleaks 8.30.0 sans fuite sur le commit technique, `dist` et `coverage`. Identités GitHub noreply conformes, aucun coautorat ni chemin privé. Semgrep 1.181.0 avec règles locales hors réseau sur 172 fichiers, aucune erreur ni alerte ERROR. Manifeste, verrou et prérequis vérifiés séparément.
- La [revue](../../reviews/SEC-13.md) confirme les 884 tests, les seuils inchangés et les résultats LCOV identiques. La [PR #5](https://github.com/rolkapone/P152/pull/5) reste à rapprocher de la livraison.

**Limites.** Les compteurs Node ne constituent pas une capture du trafic système. Pas de validation indépendante des signatures Sigstore ni d’exécution sous Node 24.15.0. Aucun accès GitHub, build ou test navigateur relancé. E2E et contrôles hébergés restent à confirmer.
