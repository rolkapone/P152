# Sécurité en CI — P152

> **Version 1.5 du 2027-01-02**. Contrôles de sécurité de Deskfit, historique en §9.
> Cadre : ADR-OPS-01 (pnpm, `onlyBuiltDependencies`, `minimumReleaseAge`), ADR-OPS-03 (GitHub Actions, slot `# SECDEVOPS-SLOT`, `ci-ok`), ADR-OPS-06 (Cloudflare Pages, CSP stricte, hooks `VITE_E2E`), ADR-APP-03 (import) dans [`architecture/index.md`](../architecture/index.md) ; threat model [`threat-model.md`](threat-model.md) ; scan [`scans/US-001.md`](scans/US-001.md) ; exécution locale [`docs/ci/local-run-US-001.md`](../ci/local-run-US-001.md).
> **Le devops intègre** : secdevops n'édite pas `.github/`. Depuis US-001, les jobs sont **intégrés** : la source de vérité du YAML est [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml) (bloc `SECDEVOPS-SLOT`) et [`.github/workflows/security-scheduled.yml`](../../.github/workflows/security-scheduled.yml). Ce document fixe la **politique** et l'**état** ; il ne duplique plus le YAML.
> Les résultats de chaque branche sont consignés dans [les scans](scans/). Une vérification locale ne prouve pas l’exécution hébergée de la CI.

## 1. Vue d'ensemble et état réel

Les mentions historiques « Inactif » et « À faire » décrivent le scan initial. Les workflows et les résultats de la PR concernée font foi pour les vérifications hébergées.

| Contrôle | Outil (version épinglée) | Où | Quand | Bloquant | Menaces | État |
|---|---|---|---|---|---|---|
| Secrets (historique complet) | gitleaks 8.30.1 (binaire + SHA-256) | `ci.yml` `sec-secrets` | PR, push `main` | **Toute détection** | M-19 | Vérifié local (aucune fuite, 44 commits, SEC-01) ; hebdo : **Intégré (SEC-01, `security-scheduled.yml` `secrets`)** |
| Secrets (build) | gitleaks 8.30.1 `dir dist` | `ci.yml` `sec-build-hardening` | PR, push `main` | **Toute détection** | M-19 | Vérifié local |
| Secrets (plateforme) | GitHub secret scanning + push protection | réglages du dépôt | à chaque push | **Push refusé** | M-19 | Inactif (SEC-02, **à activer avant le premier push**) |
| SAST code | CodeQL `javascript-typescript`, `security-extended` | `ci.yml` `sec-codeql` | PR, push `main` | **High et Critical** via le lecteur SARIF (§3.2) | M-03, SR-02 | Garde testée localement. Analyse hebdomadaire distincte dans `security-scheduled.yml`. |
| SAST workflows | CodeQL `actions` et zizmor 1.31.1 | `ci.yml` `sec-codeql`, `sec-workflows` | PR, push `main` | **High et Critical** | M-17, M-18 | Archive zizmor contrôlée puis exécutée hors ligne. [Scan SEC-06a](scans/SEC-06a.md) |
| SAST règles projet | Semgrep CE 1.181.0 (image épinglée par digest) : `p/typescript`, `p/react`, `p/javascript`, [`.semgrep/p152.yml`](../../.semgrep/p152.yml) | `ci.yml` `sec-semgrep` | PR, push `main` | règles **ERROR** | M-03, M-11, M-12, SR-01/02 | Chemins vérifiés dans l’image épinglée, voir [SEC-06a](scans/SEC-06a.md). |
| Vulnérabilités dépendances | `pnpm audit --audit-level high` | `ci.yml` `sec-dependencies` + `security-scheduled.yml` `audit` | PR, push `main`, hebdo | **HIGH/CRITICAL** (prod et dev) | M-16 | [Scan SEC-09](scans/SEC-09.md) |
| Vulnérabilités dépendances (2e source) | OSV-Scanner (`google/osv-scanner-action` v2.7.0) | idem | PR, push `main`, hebdo | non (rapport SARIF) | M-16 | Vérifié local (OSV-Scanner 2.7.0) |
| Diff de dépendances en PR | `actions/dependency-review-action` v5.0.0 | `ci.yml` `sec-dependencies` | PR | **HIGH/CRITICAL** + licence hors liste | M-16, M-20, M-21 | Contrôle hébergé sur PR |
| Licences | `pnpm licenses list --prod --json` + [`scripts/check-licenses.mjs`](../../scripts/check-licenses.mjs) | `ci.yml` `sec-dependencies` | PR, push `main` | licence **hors liste blanche** | M-21 | Vérifié local (0 refusée, 0 à revoir) |
| CSP et en-têtes du build | comparaison exacte et règles bash sur `dist/_headers` | `ci.yml` `sec-build-hardening` | PR, push `main` | directive manquante ou interdite, **fichier absent** | M-11, SR-03 | Contrôle intégré depuis SEC-03a |
| `index.html` sans inline ni tiers | bash sur `dist/index.html` | `ci.yml` `sec-build-hardening` | PR, push `main` | script/style inline, URL externe | M-11, M-14 | Vérifié local |
| Hooks de test absents | `check:bundle` (job `build`) + grep `__p152test`, `__p152perf`, `VITE_E2E`, `*.map` | `ci.yml` `build` et `sec-build-hardening` | PR, push `main` | **toute occurrence** | M-12, SR-04 | Vérifié local |
| Mises à jour | Dependabot (npm, github-actions, docker-compose) | [`.github/dependabot.yml`](../../.github/dependabot.yml) | hebdo + alertes | n/a (PR revues) | M-16, M-17 | Inactif ; l'entrée `docker-compose` ne suit rien : **SEC-06** |
| Hygiène du dépôt | OpenSSF Scorecard (`ossf/scorecard-action` v2.5.0) | `security-scheduled.yml` `scorecard` | hebdo | non | M-17, M-20, M-22 | `id-token: write` retiré (SEC-01) |
| Fuzz du parseur | fast-check | `security-scheduled.yml` `fuzz` | lundi 04:23 UTC, lancement manuel possible | échec du job et issue sur `main` | M-01 à M-04 | Graine reproductible dans le résumé du job (§3.6). |
| Conteneurs / IaC | trivy | — | **pas au MVP** (aucune image applicative ni IaC, ADR-OPS-05) ; à activer dès qu'un Dockerfile applicatif ou de l'IaC apparaît (R6) | HIGH/CRITICAL | — | Sans objet |

Agrégation : le job `security` (`permissions: {}`) échoue si un `sec-*` est en `failure`, `cancelled` ou `skipped` (SEC-01) ; `ci-ok` exige directement le succès de `security` et de la matrice `sec-codeql`. Le job `assets` (budgets, licences des assets, LFS) reste propriété du devops/technical-artist ; secdevops le considère comme un contrôle de conformité (M-28).

### 1.1 Versions épinglées (relevé du 2026-10-19, kickoff (voir l'historique))

Source de vérité : les workflows. Toutes les actions sont épinglées par SHA de commit complet, version en commentaire ; les 12 SHA ont été comparés à leur tag par `git ls-remote` au scan US-001 (12/12 conformes).

| Élément | Version | Utilisé par |
|---|---|---|
| `actions/checkout` | v7.0.1 | jobs qui lisent le code du dépôt |
| `actions/setup-node` / `pnpm/action-setup` | v7.1.0 / v6.1.0 | `quality`, `unit`, `build`, `assets`, `e2e`, `sec-dependencies`, `audit`, `fuzz` |
| `actions/upload-artifact` / `actions/download-artifact` | v7.0.2 / v8.0.2 | `unit`, `build`, `e2e` / `sec-build-hardening` |
| `github/codeql-action` (`init`, `analyze`, `upload-sarif`) | v4.39.1 | `sec-codeql`, `sec-semgrep`, `sec-dependencies`, `security-scheduled.yml` |
| `actions/dependency-review-action` | v5.0.0 | `sec-dependencies` |
| `google/osv-scanner-action` | v2.7.0 | `sec-dependencies`, `audit` |
| `ossf/scorecard-action` | v2.5.0 | `scorecard` |
| gitleaks | 8.30.1, SHA-256 `linux_x64` vérifié contre le fichier de checksums officiel | `sec-secrets`, `sec-build-hardening` |
| zizmor | 1.31.1, SHA-256 de l’archive `x86_64-unknown-linux-gnu` vérifié avant extraction | `sec-workflows` |
| Image `semgrep/semgrep` | 1.181.0 + digest `sha256` | `sec-semgrep` |
| Image `mcr.microsoft.com/playwright` | v1.64.1-noble + digest `sha256` | `e2e` |
| Node / pnpm | 24 (`.nvmrc`) / 10.34.7 (`packageManager`) | tous les jobs Node |

## 2. Politique de sévérité

| Sévérité | En PR | Sur `main` (scan hebdo) | Suite |
|---|---|---|---|
| Secret | **Bloque** | Bloque + incident | Révocation et rotation **immédiates** (dépôt public : le secret est considéré compromis), puis nettoyage |
| CRITICAL | **Bloque** | Correctif sous 24 h | Retour à l'implémenteur |
| HIGH | **Bloque** | Correctif sous 7 jours | Retour à l'implémenteur |
| MEDIUM | Signalé | Backlog sous 30 jours | Item proposé au scrum-master |
| LOW / info | Signalé | Backlog au mieux | Item proposé au scrum-master (ex. SEC-06) |

**Exceptions** (faux positif vérifié, vulnérabilité non atteignable, ex. CVE d'un serveur de dev Vite jamais exposé) : uniquement avec identifiant (GHSA/CVE/règle), justification, approbateur secdevops et **date d'expiration ≤ 30 jours**, consignées dans `docs/security/exceptions.md` (créé à la première exception ; aucune exception en cours depuis le 2026-11-24, voir le fichier) et dans l'outil :
- `pnpm audit` : `auditConfig.ignoreGhsas` (dans `pnpm-workspace.yaml`) ;
- OSV-Scanner : `osv-scanner.toml` `[[IgnoredVulns]]` avec `ignoreUntil` et `reason` ;
- Semgrep : commentaire `// nosemgrep: <id> -- <raison>` ;
- CodeQL permet un rejet motivé dans Code scanning. Cette décision côté GitHub ne change pas les données du SARIF local lu par la garde (§3.2).
- gitleaks : `[[allowlists]]` de `.gitleaks.toml` (jamais pour un vrai secret).

Une vulnérabilité se corrige de préférence par montée de version, pas par exception : c'est ce qui a été fait en US-001 (avis critiques `tinypool` via Vitest 3.2.7 → **Vitest 4.1.12** et `@vitest/coverage-v8` 4.1.12).

## 3. Détail des contrôles

### 3.1 Secrets — gitleaks
- Historique **complet** (`fetch-depth: 0`) : un secret supprimé dans un commit ultérieur reste exploitable.
- Configuration : [`.gitleaks.toml`](../../.gitleaks.toml) (règles par défaut + jeton Cloudflare + variables `VITE_*` nommées comme des secrets, car **toute variable `VITE_*` est publique** ; allowlist des valeurs factices de `.env.example`). Règles projet validées par un canari au scan US-001.
- Binaire téléchargé depuis la release officielle, **version épinglée et somme SHA-256 vérifiée** (pas d'action tierce : `gitleaks-action` demande une licence pour les comptes d'organisation).
- Second passage sur `dist/` (`gitleaks dir`) : attrape un secret injecté au build par une variable d'environnement.
- Hebdomadaire sur `main` : job `secrets` de `security-scheduled.yml` (SEC-01), même binaire et même checksum que la CI.
- Local : le hook pre-commit (`simple-git-hooks`) ne lance que `lint-staged` ; gitleaks n'est pas installé sur le poste. Recommandé mais non bloquant : `gitleaks git --pre-commit --staged --redact`. **Obligatoire avant le premier push** : scan de toutes les branches (§6.1).

### 3.2 SAST — CodeQL + Semgrep + zizmor
- **CodeQL** analyse `javascript-typescript` et `actions` avec `security-extended`, en excluant `tests/fixtures/**` et `dist/**`. Dans chaque job de la matrice, [`check-codeql.mjs`](../../scripts/check-codeql.mjs) lit le répertoire produit par `analyze`. Il résout chaque règle dans son composant et bloque tout résultat de score `security-severity` ≥ 7,0, sauf `baselineState: absent` ou suppression `accepted`. Le niveau SARIF seul ne décide pas du verdict. Un rapport absent, illisible ou ambigu échoue. Le job hebdomadaire `codeql` reste distinct.
- **Semgrep CE** (`--metrics=off`) : deux passes, une complète en SARIF (toutes sévérités, Code scanning), une bloquante `--severity ERROR --error`. Règles projet [`.semgrep/p152.yml`](../../.semgrep/p152.yml) : 9 règles, dont 3 ERROR (`p152-dom-html-sink`, `p152-react-dangerously-set-inner-html`, `p152-dynamic-code`) et 6 WARNING (stockage hors `src/persistence/`, `JSON.parse` hors `src/core/io/`, hooks de test, `message` listener, `Math.random` pour des ids, `http://`). Elles doublent volontairement les règles ESLint (`no-eval`, etc.) : ESLint peut être désactivé localement par un commentaire, Semgrep est revu par secdevops. Les chemins sont ancrés à la racine. Avant le scan, [`check-semgrep-paths.py`](../../scripts/check-semgrep-paths.py) vérifie neuf cas dans l’image de CI. Le rapport SARIF doit être non vide avant envoi.
- **zizmor** analyse les workflows au seuil *high*. Le job vérifie l’empreinte de l’archive officielle avant extraction dans le répertoire temporaire du runner. Le jeton en lecture seule est limité à l’étape d’audit en ligne.

### 3.3 Dépendances (SCA) et licences
- `pnpm audit --audit-level high` (lit le lockfile) : **bloquant**, dépendances de prod **et** de dev (les outils de build et de test s'exécutent en CI et produisent le bundle ; l'incident `tinypool` de US-001 touchait justement une dépendance de dev). En cas d'indisponibilité du service d'audit, le job échoue (pas de faux vert) et est relancé.
- OSV-Scanner sur `pnpm-lock.yaml` : seconde base de données, **non bloquant** au départ (rapport SARIF) ; à rendre bloquant après un sprint d'observation si le bruit est faible.
- `dependency-review-action` (PR seulement) : bloque l'**introduction** d'une dépendance HIGH/CRITICAL ou sous licence non autorisée, affiche le score OpenSSF.
- Licences : liste blanche MIT, MIT-0, ISC, 0BSD, BSD-2/3-Clause, Apache-2.0, Zlib, CC0-1.0, Unlicense, BlueOak-1.0.0, Python-2.0. À revoir (avertissement) : MPL-2.0, CC-BY-3.0/4.0. Tout le reste (GPL, AGPL, LGPL, SSPL, BUSL, CC-BY-NC, inconnu) bloque. Format JSON de `pnpm licenses list` en pnpm 10.34.7 : vérifié au scan US-001.
- Les garde-fous d’installation de l’ADR-OPS-01 restent définis dans [`pnpm-workspace.yaml`](../../pnpm-workspace.yaml). Seuls `esbuild` et `simple-git-hooks` sont autorisés par `onlyBuiltDependencies`. Le délai `minimumReleaseAge` reste de 4 320 minutes (3 jours). La version temporairement imposée de Rollup a été retirée avec [SEC-13, famille Vite](scans/SEC-13-vite.md).
- **Revue humaine de toute nouvelle dépendance directe** (secdevops, à chaque story) : le paquet existe et correspond au dépôt source attendu, âge et activité, nombre de mainteneurs, scripts d'installation, poids, alternative sans dépendance. C'est la principale parade au typosquatting et aux noms inventés par un agent (M-16, acteur T-A).

### 3.4 Contrôle du build (`sec-build-hardening`)
Exécuté sur l'artefact `dist` du job `build` (celui-là même qui serait déployé) :
1. **Hooks de test** : aucune occurrence de `__p152test`, `__p152perf` ni `VITE_E2E` dans `dist/`, aucun fichier `*.map` (prérequis `build.sourcemap: false`, en place dans `vite.config.ts`). Ce contrôle double volontairement `check:bundle` du job `build` : c'est la vérification indépendante de secdevops.
2. **`dist/_headers`** présent et contenant :
   - CSP avec `default-src 'self'`, `script-src 'self'`, `object-src 'none'`, `base-uri 'none'`, `form-action 'none'`, `frame-ancestors 'none'` ;
   - nulle part `'unsafe-inline'`, `'unsafe-eval'`, `'unsafe-hashes'` ; dans `script-src` ni `*`, ni `data:`, ni `blob:`, ni `http:`/`https:` ;
   - `'wasm-unsafe-eval'` : **avertissement** jusqu'à l'ADR de SEC-10, ensuite accepté ;
   - `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Resource-Policy: same-origin`. L'empreinte et la comparaison exacte à `renderHeadersFile()` couvrent aussi HSTS, les règles de cache et l'absence de `X-Robots-Tag` en production.
3. **`dist/index.html`** : aucun `<script>` sans `src`, aucun `<style>`, aucun attribut `style=`, aucun `src`/`href` vers `http(s)://` ou `//` (pas de CDN, polices auto-hébergées).
4. **gitleaks** sur `dist/`.

Le plugin Vite émet directement `dist/_headers`. Son absence bloque la CI. Le contrôle indépendant impose un an minimum pour HSTS et les E2E échouent sur toute violation CSP. Voir [ADR-OPS-06](../architecture/ADR-OPS-06.md) pour le cache et le traitement des erreurs.

### 3.5 Épinglage et mises à jour
- **Actions** : épinglées par SHA de commit complet avec la version en commentaire (`uses: actions/checkout@<sha40> # v7.0.1`). Résolution d'un tag : `git ls-remote https://github.com/<owner>/<repo> refs/tags/<tag>` (prendre le SHA du commit ; pour un tag annoté, la ligne `^{}`). Activer l'option de dépôt « Require actions to be pinned to a full-length commit SHA » (SEC-02).
- **Images** : épinglées par digest (`image:tag@sha256:...`), résolu par `docker buildx imagetools inspect <image:tag>`. Mettre à jour tag et digest ensemble. Les images utilisées en `container:` de workflow ne sont suivies par aucun écosystème Dependabot actif (l'entrée `docker-compose` n'a pas de fichier compose à surveiller) → SEC-06 (script de vérification ou Renovate).
- **Outils téléchargés**. Les binaires gitleaks et zizmor ont une version exacte et une empreinte SHA-256 vérifiée avant extraction. Lors d’une mise à jour, comparer l’archive avec l’empreinte publiée par le projet.
- **Dependabot** retenu (natif, gratuit, aligné sur ADR-OPS-01) plutôt que Renovate ; Renovate reste le repli si le support du lockfile pnpm 10 ou des `container:` pose problème. `cooldown` de 3 jours aligné sur `minimumReleaseAge` (zizmor recommande 7 : écart accepté, threat model §11) ; les mises à jour de **sécurité** ne sont pas retardées.

### 3.6 Permissions et déclencheurs
- Workflow : `permissions: contents: read` par défaut ; seuls les jobs qui publient du SARIF ont `security-events: write` ; l'agrégateur `security` a `permissions: {}`.
- `fuzz` ne dispose que de `contents: read`. Le job du lundi enregistre une graine aléatoire sur 32 bits et la commande de reproduction dans le résumé avant d’exécuter `parseSetup.fuzz.test.ts`. Les PR conservent la graine fixe. Seul `notify-fuzz` reçoit `issues: write`, après échec sur `main`, sans checkout, sans artefact de PR et sans recopier la sortie des tests.
- `checkout` avec `persist-credentials: false` : en place sur les jobs `sec-*` et `e2e`, désormais aussi sur `quality`, `unit`, `build`, `assets` (SEC-01 ; zizmor `artipacked` : 4 → 0).
- `id-token: write` dans `security-scheduled.yml` (`scorecard`) retiré (SEC-01) : `publish_results: false` ne l'exige pas.
- **Jamais** de `pull_request_target`, ni de `workflow_run` qui consomme un artefact de PR (sauf ADR + revue secdevops) : aucun dans les workflows actuels.
- Aucun contexte non fiable (`github.event.*`, `head_ref`) interpolé dans un `run:` ; les contextes utilisés passent par `env:`.
- Aucun secret de publication dans `ci.yml`. Seule l'étape d'envoi de [`deploy.yml`](../../.github/workflows/deploy.yml) lit les deux secrets de l'environnement `production`.
- Les PR de forks (dépôt public) s'exécutent avec un jeton en lecture seule : l'envoi SARIF peut y échouer ; c'est attendu, le résultat du scan reste visible dans le log.

#### SEC-03b — publication préparée, non activée

- Le job `build` nomme son artefact `dist-<SHA-256>` pour sept jours. [check-dist.ts](../../scripts/check-dist.ts) hache les chemins triés et les empreintes des fichiers. Le job `sec-build-hardening` recalcule ce nom sur le dossier téléchargé avant ses contrôles. Aucun déploiement de `dist-e2e`.
- `DEPLOY_ENABLED` est une variable du dépôt. Seule la chaîne exacte `true` autorise la préparation puis l’envoi. La protection des tags `v*` doit précéder les secrets car le tag fournit le workflow. L’environnement `production` impose en plus l’approbation de Carol ([guide](deploiement.md)). Ce verrou ne remplace ni la protection des tags ni celle de `main`.
- Trois machines distinctes. `prepare` prend ses scripts sur `main`. [check-release.ts](../../scripts/check-release.ts) lit ensemble le tag distant (objet et commit) et la tête distante de `main`. Il exige l’égalité avec la révision déclenchante et la copie de `main`, la dernière CI `push` verte de cette révision et son job `ci-ok`. Un ancien commit, un dossier expiré ou ambigu sont refusés.
- Seul `publish` utilise l’environnement. Il extrait de `main` uniquement les fichiers nécessaires aux vérifications et à Wrangler. Le site reste un dossier de données hors de la copie Git. Chaque job reprend l’artefact de la même CI et recalcule son empreinte. Juste avant l’étape d’envoi, nouvelle vérification de l’identité de la CI et de l’artefact puis relecture distante du tag et de `main`. Ce contrôle et l’envoi ne sont pas atomiques. Retour arrière par Pages uniquement.
- **Outil retenu**. Wrangler 4.177.0 et son arbre sont verrouillés sous `tools/deploy`, avec `ws` forcé en 8.23.4. `npm ci --ignore-scripts` installe hors de l’application, avant l’accès aux secrets. Le code de Wrangler et de ses dépendances reste de confiance lors de l’envoi. L’action officielle `cloudflare/wrangler-action` ajouterait un intermédiaire ayant accès au jeton, un SHA à vérifier et une modification des actions autorisées par [SEC-02](sec-02-reglages.md).
- Dependabot suit séparément `/tools/deploy`. En CI et chaque semaine, `npm audit` bloque à partir de High sur ce verrou et OSV reçoit les deux verrous. Le contrôle de licences pnpm porte sur l’application livrée. Les 14 paquets `@img/sharp*` sous LGPL du verrou sont exceptés un par un dans Dependency Review : outil exécuté en CI, sans modification et jamais livré avec l’app. La liste de licences de l’application ne change pas. La CI installe et démarre Wrangler sous Linux sans scripts d’installation, dans un job sans secret.
- `check`, sans environnement ni secret Cloudflare, exécute [check-headers.ts](../../scripts/check-headers.ts) avec la configuration de la révision approuvée. Rejeu avec `node scripts/check-headers.ts URL --dist dist --retry`. Chaque fichier sauf `_headers` est comparé octet par octet. Page à `/`, alias `/index.html` identique ou redirection stricte vers cette racine, `404.html` à `/404`, erreur HTTP 404 distincte, avec le même contenu que `404.html` sur le site publié (`--retry`). Les en-têtes d’une redirection ne sont pas contrôlés, seule sa destination compte. Dix essais maximum, quatre secondes entre essais, dix secondes par requête et 90 secondes au total. Échec après envoi, restauration immédiate.
- **Aperçu local** via `pnpm preview` après compilation, contrôle avec `--preview`. Le mode `vite build --mode preview` produit des règles d’aperçu refusées en production. Aucun aperçu distant.
- **Arrêt d’urgence** : annuler l’exécution dans Actions. Retirer `DEPLOY_ENABLED` ne stoppe pas forcément un envoi déjà lancé. **À vérifier en ligne** avec le PO avant activation, protections GitHub, tag annoté, téléchargement entre workflows, compatibilité du verrou et des scans. Les scripts d’installation de `esbuild` et `workerd` sont désactivés. Le verrou liste leurs binaires Linux x64 optionnels. Vérifier leur disponibilité et le fonctionnement de Wrangler sans ces scripts. Vérifier aussi la branche publique `main`, l’adresse du projet et après autorisation les réponses de Pages, notamment `/index.html`, `/404` et la restauration.

## 4. Correspondance spécification → workflows

| Spécification (§3) | Implémentation | Écart |
|---|---|---|
| §3.1 gitleaks historique | `ci.yml` `sec-secrets` | gitleaks hebdo : `security-scheduled.yml` `secrets` (SEC-01) |
| §3.1 / §3.4 gitleaks `dist` | `ci.yml` `sec-build-hardening`, dernier step | — |
| §3.2 CodeQL | `ci.yml` `sec-codeql` (matrice `javascript-typescript`, `actions`) | Garde locale du SARIF dans chaque job de la matrice. Analyse hebdomadaire dans le job `codeql` de `security-scheduled.yml`. |
| §3.2 Semgrep | `ci.yml` `sec-semgrep` (deux passes) | — |
| §3.2 zizmor | `ci.yml` `sec-workflows` | version et empreinte fixées (SEC-06a) |
| §3.3 audit, dependency-review, OSV, licences | `ci.yml` `sec-dependencies` ; `security-scheduled.yml` `audit` | — |
| §3.4 hooks, `_headers`, `index.html` | `ci.yml` `sec-build-hardening` | contrôles HSTS et CSP actifs |
| Agrégation | `ci.yml` `security`, puis `ci-ok` | `skipped` traité comme un échec dans `security` ; `ci-ok` exige déjà `success` strict (SEC-01) |
| §3.5 Dependabot | `.github/dependabot.yml` | entrée `docker-compose` sans effet (SEC-06) |
| §3.6 permissions et fuzz | `ci.yml`, `security-scheduled.yml` | isoler la création d’issue des jobs qui exécutent du code |

Toute modification du bloc `SECDEVOPS-SLOT` passe par une revue secdevops (CODEOWNERS une fois SEC-02 en place).

## 5. Fichiers de configuration sécurité

| Fichier en place (fait foi) | Propriétaire | Brouillon d'origine (kickoff, figé) |
|---|---|---|
| [`.gitleaks.toml`](../../.gitleaks.toml) | secdevops | [`ci/gitleaks.toml`](ci/gitleaks.toml) |
| [`.semgrep/p152.yml`](../../.semgrep/p152.yml) | secdevops | [`ci/semgrep-p152.yml`](ci/semgrep-p152.yml) |
| [`scripts/check-licenses.mjs`](../../scripts/check-licenses.mjs) | devops (règles : secdevops) | [`ci/check-licenses.mjs`](ci/check-licenses.mjs) |
| [`.github/dependabot.yml`](../../.github/dependabot.yml) | devops | v1.0 de ce document |
| [`.github/workflows/security-scheduled.yml`](../../.github/workflows/security-scheduled.yml) | devops (contenu : secdevops) | v1.0 de ce document |
| `config/security-headers.mjs` → `dist/_headers` | devops + secdevops | créé (SEC-03a) : le plugin Vite émet `dist/_headers` (pas de `public/_headers`) et configure `preview.headers` |
| `CODEOWNERS`, `SECURITY.md` | devops, avec l'accord du PO | **à créer (SEC-02)** |

Les brouillons de [`docs/security/ci/`](ci/) ne sont plus maintenus (ils peuvent déjà différer des fichiers en place : formatage, en-tête). **Toute modification se fait dans les fichiers en place.** Ils portent un bandeau « Obsolète, voir les fichiers en place » (SEC-01) et pourront être supprimés (des tâches du sprint 1 y font encore référence).

## 6. Dépôt GitHub (SEC-02, avec l'accord du PO)

### 6.1 Ordre du premier push (Sprint 2)

Le premier push publie d'un coup tout l'historique local. Ordre à respecter (repris du threat model §14) :

1. **SEC-03a mergée** dans `main` : `dist/_headers` généré ; `sec-build-hardening` rejoué en local et vert.
2. **Scan final des secrets** sur toutes les branches locales : `gitleaks git --config .gitleaks.toml --log-opts=--all --redact .` sans fuite ; `git ls-files` ne contient aucun `.env` (seul `.env.example`).
3. **MFA actif sur les comptes GitHub et Cloudflare du PO** (passkey ou clé de sécurité de préférence), avant la création du dépôt et du projet Pages.
4. Création du dépôt **public** par le PO (vide). **Avant le push** : secret scanning et **push protection** actifs, Dependabot alerts, **private vulnerability reporting**.
5. Fait par SEC-01 : `persist-credentials: false` sur tous les `checkout`, retrait de `id-token: write`, gitleaks et CodeQL hebdomadaires.
6. Push ; puis réglages ci-dessous (§6.2) ; puis SEC-01 : PR de test avec 4 échecs volontaires (faux secret, `innerHTML`, dépendance HIGH, `__p152test` dans `dist`), SARIF visibles dans Code scanning.

### 6.2 Réglages

- [ ] MFA sur tous les comptes avec droit d'écriture (passkey ou clé de sécurité de préférence).
- [ ] Ruleset `main` : PR obligatoire (fusion par « Create a merge commit » = `--no-ff`), check `ci-ok` requis, (règle « code scanning » retirée du ruleset sur décision du PO, 2026-10-31 : garde CodeQL ≥ High dans la CI, SEC-06a), force-push et suppression interdits. Note : avec PR obligatoire, le merge `--no-ff` du devops se fait via la PR et non par push direct.
- [ ] Secret scanning + **push protection**, Dependabot alerts et security updates, **private vulnerability reporting**, `SECURITY.md` (canal de signalement, délai de réponse, périmètre).
- [ ] Actions : jeton par défaut en lecture seule, « Require approval for all outside collaborators », création/approbation de PR par Actions désactivée, épinglage SHA obligatoire si l'option est proposée.
- [ ] `CODEOWNERS` : `.github/`, `.semgrep/`, `.gitleaks.toml`, `config/security-headers.mjs`, `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `.npmrc`, `scripts/check-*.mjs`.
- [ ] Environnements `preview` et `production` (SEC-03b) : secrets Cloudflare uniquement ici ; `production` avec approbation du PO et tags `v*`. Déploiement par envoi direct (wrangler) de l'artefact testé, sans l'intégration Git de Cloudflare. URL `*.pages.dev` (pas de domaine personnalisé) : ne jamais supprimer le projet Pages une fois l'URL diffusée (threat model M-25).

## 7. Commandes locales (Windows, Git Bash) et état de vérification

Prérequis Git Bash pour les hooks et pnpm : `export PATH="/c/Program Files/nodejs:$APPDATA/npm:$PATH"` (si `$APPDATA` est au format Windows, utiliser le chemin `/c/Users/<user>/AppData/Roaming/npm`).

| Outil | Installation | Commande | État au 2026-10-19 |
|---|---|---|---|
| pnpm audit / licences | inclus avec pnpm 10.34.7 | `pnpm audit --audit-level high` ; `pnpm licenses list --prod --json > licenses.json && node scripts/check-licenses.mjs licenses.json` | Exécuté (US-001) |
| gitleaks | `winget install Gitleaks.Gitleaks` (vérifier l'id avec `winget search gitleaks`), `scoop install gitleaks`, ou binaire de la release officielle avec contrôle SHA-256 | `gitleaks git --config .gitleaks.toml --log-opts=--all --redact .` ; `gitleaks dir --redact dist` | Exécuté depuis un binaire vérifié dans le scratchpad (non installé sur le poste) |
| OSV-Scanner | binaire Windows de la release officielle ou `scoop install osv-scanner` | `osv-scanner scan --lockfile=pnpm-lock.yaml` | Exécuté (idem) |
| zizmor | archive officielle avec empreinte vérifiée, voir `ci.yml` | `zizmor --offline --min-severity high .github/workflows/` | Contrôle hors ligne réalisé pour SEC-06a |
| Semgrep | image de `ci.yml` épinglée par digest, dépôt monté en lecture seule dans `/src`, répertoire de travail `/src` | `python3 scripts/check-semgrep-paths.py` puis `semgrep scan --disable-version-check --metrics=off --config .semgrep/ --exclude tests/fixtures --exclude dist .` | Règles locales vérifiées pour SEC-06a. Packs distants et envoi SARIF dans la CI. |
| CodeQL, dependency-review, Scorecard | services GitHub | tests locaux du lecteur avec `pnpm test tests/unit/check-codeql.test.ts` | Vérification des analyses sur GitHub |
| trivy | non requis au MVP | — | Sans objet |

Points restant à confirmer au premier passage sur GitHub (confiance moyenne) : support du lockfile pnpm 10 par Dependabot, comportement de `dependency-review-action` sur le graphe pnpm, remontée SARIF des PR de forks.

## 8. Suivi des findings du scan US-001

| Finding (sévérité) | Traitement |
|---|---|
| `dist/_headers` absent (contrôle bloquant) | SEC-03a, Sprint 2 en tête, avant le premier push |
| `persist-credentials` manquant sur 4 jobs (LOW) | **Corrigé (SEC-01)** |
| `id-token: write` superflu (LOW) | **Corrigé (SEC-01)** |
| gitleaks et CodeQL hebdomadaires absents (LOW) | **Corrigé (SEC-01)** |
| zizmor sans empreinte (LOW) | **Corrigé (SEC-06a)** |
| Digests d'images non suivis par Dependabot (LOW) | SEC-06 |
| ESLint 9 déprécié (LOW) | **Corrigé (SEC-09)** : ESLint 10, [ADR-OPS-08](../architecture/ADR-OPS-08.md) |
| `cooldown` Dependabot 3 jours (INFO) | Accepté (threat model §11) |
| Agrégateur `security` et `skipped` (INFO) | **Corrigé (SEC-01)** |
| En-tête « Brouillon » obsolète dans `.gitleaks.toml` et `scripts/check-licenses.mjs` (INFO) | `.gitleaks.toml` corrigé par secdevops (US-002) ; `scripts/check-licenses.mjs` : en-tête déjà à jour, brouillons de `docs/security/ci/` bannérisés (SEC-01) |
| Override `rollup: 4.64.7` (INFO) | Suivi historique du risque R8, retrait prévu à partir du 2026-10-23. Retrait vérifié le 2027-01-01 dans [SEC-13, famille Vite](scans/SEC-13-vite.md). |

## 9. Historique des versions

| Version | Date | Changements |
|---|---|---|
| 1.0 | 2026-10-19 | Spécification initiale (kickoff) avec YAML proposé pour le slot, `dependabot.yml` et workflow hebdomadaire |
| 1.1 | 2026-10-19 | US-002 : état réel des contrôles et versions épinglées (§1, §1.1) ; YAML retiré au profit des workflows qui font foi (§4) ; décision `_headers` bloquant et SEC-03a ; ajout du contrôle HSTS avec SEC-03a ; findings LOW → SEC-06 (§8) ; Vitest 4.1.12 ; ordre du premier push (§6.1) ; état des vérifications locales (§7) |
| 1.2 | 2026-10-20 | Revue US-002 cycle 1 : MFA GitHub et Cloudflare du PO avant la création du dépôt (§6.1) |
| 1.3 | 2026-10-20 | SEC-01 : findings LOW de SEC-06 absorbés (persist-credentials, id-token, `skipped` = échec, gitleaks et CodeQL hebdomadaires) ; exécution locale consignée dans [`docs/ci/local-run-SEC-01.md`](../ci/local-run-SEC-01.md) ; Semgrep et CodeQL non vérifiés ; restent en SEC-06 : zizmor sans empreinte, digests d'images non suivis, migration ESLint |
| 1.4 | 2026-12-31 | SEC-06a. Garde SARIF CodeQL, fuzz planifié, notification isolée, ancrage Semgrep et empreinte zizmor. |
| 1.5 | 2027-01-02 | SEC-03b. Empreinte de production, CORP, préparation du workflow sur tag et contrôle HTTP. |
