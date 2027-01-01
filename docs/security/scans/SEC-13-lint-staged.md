SEC-13 · lint-staged 17 — VERDICT: PASS

Revue renforcée du 1er janvier 2027 sur les deux commits techniques de `feature/SEC-13-lint-staged` comparés à `main`. Le changement porte sur le manifeste, le verrou et le contrôle local des messages de commit. Aucun constat bloquant ni dérogation.

| Sévérité | Source | Emplacement | Problème | Correction ou décision | Confiance |
|---|---|---|---|---|---|
| INFO | Revue des hooks | `package.json:26–34`, `scripts/commit-msg.mjs:4–14` | Le chemin fixe du message échouait dans une copie de travail liée. | Correction vérifiée. Le hook utilise le chemin fourni par Git et refuse l’absence d’argument. | Haute |
| INFO | Semgrep | `src/render/scene/PerfProbe.tsx:2,55,178,208` | Quatre mentions de la sonde E2E déjà présentes sur `main`. | Sonde absente de la production. Conserver le contrôle en CI. | Haute |

## Verrou, provenance et licences

- `package.json:71` fixe lint-staged 17.7.1 en développement. Le verrou passe de 502 à 478 résolutions, dont 475 conservées à l’identique, 27 retraits et trois ajouts. `yaml` 2.9.1 devient facultatif et `picomatch` 4.0.7 reste inchangé. Les dépendances directes de production ne changent pas.
- Les 478 entrées portent une intégrité SHA-512 sans source alternative. Les versions directes, les résolutions et le graphe installé correspondent au manifeste et au verrou. Les contraintes admettent Node 24.15.0 et 24.24.0. Vérifications exécutées sous Node 24.24.0, pnpm 10.34.7 et Git 2.56.0 pour Windows, supérieur au minimum 2.32.0.
- Les trois archives du registre npm correspondent aux [signatures npm](https://docs.npmjs.com/about-registry-signatures/), aux empreintes verrouillées et aux 58 fichiers installés. Trois lanceurs supplémentaires créés localement par pnpm ciblent le binaire YAML. Les attestations SLSA de lint-staged et tinyexec indiquent les dépôts attendus et les mêmes empreintes. Aucune attestation annoncée pour string-argv.

| Version | Dépôt déclaré | Mainteneurs | Publication UTC | Licence |
|---|---|---:|---|---|
| [lint-staged 17.7.1](https://registry.npmjs.org/lint-staged/17.7.1) | `lint-staged/lint-staged` | 2 | 2026-12-20 | MIT |
| [string-argv 0.4.0](https://registry.npmjs.org/string-argv/0.4.0) | `mccormicka/string-argv` | 2 | 2026-09-29 | MIT |
| [tinyexec 1.6.0](https://registry.npmjs.org/tinyexec/1.6.0) | `tinylibs/tinyexec` | 1 | 2026-12-19 | MIT |

La version la plus récente a 291 heures pour un minimum de 72 (`pnpm-workspace.yaml:8`). [npm dénombre 34 millions de téléchargements de lint-staged](https://api.npmjs.org/downloads/point/2026-12-25:2026-12-31/lint-staged) sur la semaine terminée le 31 décembre. Les trois archives incluent leur licence, sans module natif, `binding.gyp`, `preinstall`, `install` ni `postinstall`. Le script `prepare` de tinyexec sert à la compilation du paquet. Seuls esbuild et simple-git-hooks restent autorisés à exécuter des scripts d’installation. Aucune compilation en attente.

## Entrées non fiables et hooks

- **Nouvelle entrée applicative, non.** Aucun changement de code client, d’import, de réseau, de stockage, de traitement d’erreurs ou de CSP. Les hooks s’exécutent localement avec les droits du développeur. Relire toute nouvelle configuration avant de la lancer sur une contribution externe.
- **Chemin du message transmis comme argument unique, oui.** `package.json:30` cite `"$1"` selon le [contrat de Git](https://git-scm.com/docs/githooks#_commit_msg). `scripts/commit-msg.mjs:4–14` lit directement le fichier en UTF-8 et vérifie la première ligne. Aucun contenu n’est exécuté. Le message invalide est repris dans le terminal local comme auparavant. Le chemin peut légitimement sortir de la copie de travail.
- **Chemins des fichiers indexés séparés des commandes, oui.** Les commandes de `package.json:32–35` sont fixes. `lint-staged/lib/getStagedFiles.js:44,68,104` lit les chemins délimités par NUL, exclut liens symboliques et sous-modules et résout les chemins absolus. `getSpawnedTask.js:83,101` analyse la commande avant d’ajouter les chemins au tableau d’arguments. Sous Windows, `tinyexec/dist/main.mjs:131–154` protège les arguments des lanceurs batch et désactive l’expansion différée.
- **Essais indépendants, oui.** Six cas du hook installé passés via le shell de Git, sans modifier l’index. Rejet du chemin absent, du fichier vide et du titre invalide. Acceptation d’un titre conforme avec fins de ligne CRLF, d’une fusion et d’un message avec corps. Le chemin temporaire avec espaces, apostrophe, parenthèses et esperluette passe aussi par tinyexec avec `prettier --check`.
- **Copie liée, oui, sur preuves du développeur.** Les journaux avant et après correction montrent l’échec initial puis, dans le dépôt isolé et sa copie liée, le refus d’un mauvais titre sans changement de tête, le commit à vide valide et le formatage d’un fichier avec espaces. L’essai à vide dans le projet conserve la tête et l’index. Voir la [revue](../../reviews/SEC-13.md) pour les 884 tests et la reproduction de la graine historique de [#4](https://github.com/rolkapone/P152/pull/4).

## Contrôles de livraison

- `pnpm audit` ne signale aucun avis, développement compris. OSV-Scanner 2.7.0 ne signale rien sur les 478 paquets sans exclusion. TLS validé avec les autorités système, certificat public approuvé par Windows monté temporairement en lecture seule pour OSV. Les 81 entrées de production passent `scripts/check-licenses.mjs` sans refus ni réexamen.
- Gitleaks 8.30.0 sans fuite sur les deux commits, `dist` et `coverage`. Identités GitHub noreply conformes, aucun coautorat ni chemin privé. Semgrep 1.181.0 hors réseau avec neuf règles locales sur 175 fichiers, dont `scripts/commit-msg.mjs`. Aucune erreur ni alerte ERROR.
- `pnpm why --prod lint-staged` ne trouve aucun chemin. Les dix fichiers du site compilé ne montrent ni outil des hooks, ni sonde, ni carte de sources. Les en-têtes correspondent à `renderHeadersFile()` sans `unsafe-inline` ni `unsafe-eval`. Les scripts conservent les poids de la [famille jsdom](SEC-13-jsdom.md), soit 183 615 et 263 154 octets gzip.

**Non vérifié.** Signatures Sigstore non validées indépendamment. Aucun commit, build, `pnpm check` ou test navigateur relancé lors du contrôle de sécurité. Les contrôles hébergés, les E2E et le rapprochement de la PR #4 restent à confirmer par DevOps.
