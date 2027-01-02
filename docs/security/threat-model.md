# Threat model — P152

> **Version 1.7 · 2 janvier 2027 · [SEC-05](release-mvp.md)**. Révision locale de la branche `feature/SEC-05-release-review`, accueil US-020 inclus. Les [contrôles CI](ci-security.md) décrivent les mécanismes. Les résultats de la version finale restent à compléter.
> Deskfit est une application statique React, Vite et three.js sans compte ni serveur applicatif. Dépôt GitHub public, publication prévue sur Cloudflare Pages avec accord explicite de Carol.
> Réexaminer ce modèle avant publication, à chaque changement d’origine autorisée par la CSP et avant les assets tiers, les liens commerciaux, les comptes, les téléversements ou la réalité augmentée.

## Sommaire

Fichiers : **ce fichier** (MVP : §1 à §6, §8, §9 MVP, §11, §12, §14) ; [threat-model-long-terme.md](threat-model-long-terme.md) (§7 STRIDE R2 à R8, §9 Plus tard) ; [threat-model-annexes.md](threat-model-annexes.md) (§10 amendements, §13 historique des versions).

1. Périmètre et hypothèses
2. Actifs
3. Acteurs de menace
4. Frontières de confiance et flux de données
5. Échelle de risque
6. STRIDE — MVP
7. STRIDE — vision long terme (R2 à R8) : [threat-model-long-terme.md](threat-model-long-terme.md)
8. Exigences de sécurité (SR) et traçabilité
9. Stories de sécurité (reprises au backlog) : MVP ici, « Plus tard (R2 à R8) » dans [threat-model-long-terme.md](threat-model-long-terme.md)
10. Amendements aux stories existantes : [threat-model-annexes.md](threat-model-annexes.md)
11. Risques acceptés
12. Questions pour le PO
13. Historique des versions : [threat-model-annexes.md](threat-model-annexes.md)
14. Conditions avant le premier push

---

## 1. Périmètre et hypothèses

**Dans le périmètre MVP** : le code servi au navigateur (bundle Vite), le pipeline `parseSetup` (ADR-APP-03), la persistance `localStorage` (ADR-APP-04), l'import/export JSON, le catalogue embarqué (données du technical-artist), les générateurs procéduraux (ADR-3D-03), la chaîne de build (pnpm, npm registry, GitHub Actions), le dépôt public, l'hébergement Cloudflare Pages et ses en-têtes (ADR-OPS-06).

**Hypothèses (à reconfirmer à chaque révision)**

- H-S1 Aucun compte, cookie applicatif ou appel tiers identifié dans le code relu. Le trafic du site hébergé reste à vérifier.
- H-S2 Le document reste local. Noms, libellés et extensions peuvent contenir des informations personnelles et sont inclus dans la copie exportée.
- H-S3 Les extensions du navigateur et un poste compromis sont hors périmètre (elles ont un accès total à la page).
- H-S4 Le MVP ne contient aucun binaire d'asset 3D externe (tout est procédural) ; les assets tiers arrivent en R2/R4.
- H-S5 Le dépôt étant public, **le code source n'est pas un secret** : la sécurité ne repose jamais sur l'obscurité (source maps, structure, hooks).
- H-S6 Une seule origine HTTPS prévue sur `<projet>.pages.dev`, sans domaine personnalisé.
- H-S7 Le dépôt est public. La CI est définie dans [ci.yml](../../.github/workflows/ci.yml). La revue locale ne prouve ni les réglages GitHub actuels ni l’état de Cloudflare.

---

## 2. Actifs

| Id  | Actif                                                                                          | Propriété à protéger         | Criticité MVP                                             | Criticité long terme            |
| --- | ---------------------------------------------------------------------------------------------- | ---------------------------- | --------------------------------------------------------- | ------------------------------- |
| A1  | Intégrité du code servi (bundle JS/CSS, `index.html`, `_headers`)                              | Intégrité                    | **Haute** : un bundle altéré touche tous les utilisateurs | Haute (+ vol de sessions en R6) |
| A2  | Setups des utilisateurs (localStorage, fichiers exportés)                                      | Disponibilité, intégrité     | Moyenne (perte de travail)                                | Haute en R6 (données de compte) |
| A3  | Disponibilité de l'application (onglet utilisable, site en ligne)                              | Disponibilité                | Basse                                                     | Moyenne                         |
| A4  | Dépôt, workflows CI, artefacts `dist`, tags de release                                         | Intégrité                    | Haute                                                     | Haute                           |
| A5  | Jeton de publication et comptes GitHub et Cloudflare du PO                                     | Confidentialité              | Haute                                                     | Critique                        |
| A6  | Conformité juridique : licences des dépendances et assets, RGPD, droit de la consommation, DSA | Conformité                   | Moyenne                                                   | Haute                           |
| A7  | Données du catalogue (dimensions, règles de placement)                                         | Intégrité (décision d'achat) | Basse                                                     | Moyenne (R5 : prix)             |
| A8  | Comptes, sessions, données personnelles (email, pseudo, IP, photos), contenus UGC              | Confidentialité, intégrité   | n/a                                                       | Critique (R6/R7)                |
| A9  | Budget financier : coût IA, stockage, bande passante, revenus d'affiliation                    | Disponibilité financière     | n/a                                                       | Haute (R5/R7)                   |
| A10 | Réputation et confiance (neutralité vis-à-vis des marques)                                     | Intégrité                    | Basse                                                     | Haute (R5)                      |

---

## 3. Acteurs de menace

| Id  | Acteur                                                          | Motivation / capacité                                                                                                                                                                                         | Présent dès                             |
| --- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| T-U | Utilisateur légitime imprudent                                  | Importe un fichier reçu d'un inconnu, poste partagé                                                                                                                                                           | MVP                                     |
| T-F | Attaquant distant « fichier piégé »                             | Diffuse un setup JSON malveillant (forum, Discord, « regarde mon setup ») ; capacité faible à moyenne                                                                                                         | MVP                                     |
| T-S | Attaquant supply chain                                          | Paquet npm compromis ou typosquatté, GitHub Action compromise, asset 3D piégé ; capacité élevée, attaques massives et opportunistes (cas réels 2025 : tj-actions/changed-files, vague « Shai-Hulud » sur npm) | MVP                                     |
| T-C | Contributeur externe malveillant                                | PR depuis un fork, issues, injection dans les workflows du dépôt public                                                                                                                                       | MVP                                     |
| T-A | Agent IA de l'équipe (erreur, pas malveillance)                 | Commit d'un secret, ajout d'une dépendance inventée ou mal orthographiée (« slopsquatting »), affaiblissement de la CSP ou d'un contrôle CI pour « faire passer » un test                                     | MVP                                     |
| T-H | Attaquant visant les comptes d'infrastructure                   | Vol d'identifiants GitHub/Cloudflare du PO, jeton CI exfiltré → déploiement d'un bundle malveillant                                                                                                           | MVP (dès le premier push / déploiement) |
| T-B | Bots et scrapers                                                | Spam, création de comptes en masse, abus de quotas, scraping du catalogue/prix                                                                                                                                | R5/R6                                   |
| T-M | Utilisateur authentifié malveillant                             | IDOR, XSS stockée via UGC, contenus illicites, harcèlement, abus de l'IA                                                                                                                                      | R6/R7                                   |
| T-I | Initié privilégié (modérateur, admin) ou compte admin compromis | Accès aux données, suppression, fuite                                                                                                                                                                         | R6                                      |
| T-P | Fournisseur tiers (IA, affiliation, flux produits, BaaS)        | Fuite, usage des données pour entraînement, panne, données erronées                                                                                                                                           | R5/R7                                   |

---

## 4. Frontières de confiance et flux de données

### 4.1 MVP

```
 Contributeurs/agents ──(git push, PR)──► [TB5] Dépôt GitHub public ──► GitHub Actions (CI)
                                                    ▲                       │  ▲
 Registre npm, Actions tierces, images ──[TB4]──────┘───────────────────────┘  │ (deps, actions)
                                                                            │ dist/ (artefact testé)
                                                                  [TB6] wrangler + CLOUDFLARE_API_TOKEN
                                                                            ▼
                                                     Cloudflare Pages <projet>.pages.dev (CDN, _headers)
                                                                            │ HTTPS (.dev préchargé HSTS)
                                                                   [TB1]    ▼
 ┌──────────────────────────── Navigateur de l'utilisateur (origine unique) ─────────────────────────────┐
 │  index.html + bundle ─► ui/ ─► state/ (dispatch, reducers purs) ─► render/ (three.js, WebGL/GPU)    │
 │                                  │   ▲                                                                │
 │                                  ▼   │ parseSetup (taille, JSON, enveloppe, migrations, Zod strict,   │
 │                     [TB3] localStorage  sémantique catalogue)                                         │
 │                                      ▲                                                                │
 │   [TB2] Fichier choisi par l'utilisateur (.json) ── File.size ≤ 1 Mio ──┘     export : Blob → download │
 │   [TB2'] événement `storage` d'un autre onglet ──► parseSetup                                          │
 └──────────────────────────────────────────────────────────────────────────────────────────────────────┘
```

TB5 est en place. TB6 décrit le circuit prévu par [deploy.yml](../../.github/workflows/deploy.yml), à vérifier sur les services concernés.

| Frontière | Côté non fiable → côté fiable                     | Contrôle principal                                                                                                                     |
| --------- | ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| TB1       | CDN/réseau → navigateur                           | HTTPS (`.dev` préchargé HSTS, en-tête HSTS servi en plus par SEC-03a), CSP stricte, en-têtes versionnés                                |
| TB2       | Fichier importé → état de l'app                   | `parseSetup` unique (ADR-APP-03)                                                                                                       |
| TB2'      | Autre onglet → état                               | `parseSetup` à la relecture                                                                                                            |
| TB3       | `localStorage` → état                             | `parseSetup` pour le document, valeurs autorisées pour les préférences, y compris dans `public/appearance.js` avant React              |
| TB4       | Code tiers (npm, Actions, images, assets) → build | lockfile gelé, scripts d'install en liste blanche, `minimumReleaseAge`, SCA, épinglage SHA/digest, revue des nouvelles dépendances     |
| TB5       | Contributeurs (forks) → dépôt et CI               | `pull_request` uniquement (jamais `pull_request_target`), approbation des workflows de forks, rulesets sur `main`, CODEOWNERS (SEC-02) |
| TB6       | CI → hébergement                                  | Envoi direct par Wrangler depuis un tag. Environnement protégé et portée du jeton à confirmer (M-23).                                  |

### 4.2 Long terme (ajouts)

| Frontière | Apparaît en | Description                                                                        |
| --------- | ----------- | ---------------------------------------------------------------------------------- |
| TB7       | R4/R5       | Catalogue/assets distants → app (intégrité, CSP `connect-src`)                     |
| TB8       | R5          | App → sites marchands (liens sortants, affiliation) ; backend → flux produits/prix |
| TB9       | R6          | Navigateur → API/BaaS (authN, authZ, validation serveur)                           |
| TB10      | R6          | Utilisateur A → contenus vus par l'utilisateur B (UGC, galerie, liens de partage)  |
| TB11      | R7          | Upload (photo, glTF) → stockage → workers de traitement → fournisseur IA           |
| TB12      | R8          | Capteurs de l'appareil (caméra, suivi spatial) → page WebXR                        |

---

## 5. Échelle de risque

Risque = vraisemblance × impact, avant mesure (« brut ») puis après mesure (« résiduel »).

|                           | Impact faible | Impact moyen | Impact élevé |
| ------------------------- | ------------- | ------------ | ------------ |
| **Vraisemblance élevée**  | MEDIUM        | HIGH         | CRITICAL     |
| **Vraisemblance moyenne** | LOW           | MEDIUM       | HIGH         |
| **Vraisemblance faible**  | LOW           | LOW          | MEDIUM       |

Les niveaux de risque décrivent les menaces. Seuls les écarts constatés figurent dans le [rapport de revue](release-mvp.md). « Testé » désigne un contrôle local, « relu » un examen du code, « configuré » une règle présente dont l’exécution finale reste à prouver. Les chemins abrégés renvoient à des fichiers du dépôt.

---

## 6. STRIDE — MVP

### 6.1 Import/export JSON et stockage local (TB2, TB2', TB3)

**M-01 · Fichier trop lourd, profond ou dense** (D, brut LOW)

Testé. `src/persistence/setupFiles.ts:13` vérifie la taille avant lecture. `parseSetup.ts:193-236,245-260` borne texte et JSON normalisé à 1 Mio, profondeur à 16, objets à 50. `FitMarks.tsx:15` limite les hachures à 64. **Résiduel** LOW. Le calcul et la liste des collisions peuvent rester coûteux. Voir M-08 après édition.

**M-02 · Pollution de prototype** (T/E, brut MEDIUM)

Testé. `src/core/json/guard.ts:8-12,40-71` parcourt aussi tableaux et extensions. Rejet de `__proto__`, `constructor`, `prototype`. Schéma strict, extensions conservées sans fusion. `parseSetup.fuzz.test.ts:206-238`. **Résiduel** LOW. Revoir avant toute interprétation des extensions.

**M-03 · HTML ou texte trompeur dans un nom ou un libellé** (T/I, brut HIGH)

Relu. `setupV1.ts:37,83,112`, `patterns.ts` et `setupFiles.test.ts` couvrent longueur (80), contrôles et bidi. Texte React dans `StudioShell.tsx:104-105`, `objectNames.ts:8`, `fitText.ts`. Les balises de `HelpContent.tsx` proviennent des traductions locales. **Résiduel** LOW. Un libellé valide peut imiter un autre nom. Rendu de balises littérales à tester en interface.

**M-04 · Géométrie excessive ou montage incohérent** (D, brut MEDIUM)

Testé. `src/core/io/parseSetup.ts:63-166` contrôle catalogue, nombres, ventilateurs, identifiants et prise VESA exclusive. `tests/unit/{monitor-case,input-devices,accessories,monitor-arm}.test.ts` vérifient les neuf types. **Résiduel** LOW. Les champs studio supplémentaires sont testés sur cinq types seulement (§6.6).

**M-05 · Contenu ou trace dans les erreurs** (I, brut LOW)

Relu. `setupFiles.ts:16-17` et `FileControls.tsx:135-151` ne transmettent à l’affichage que le code traduit par `src/locales/en/errors.json`. `tests/e2e/save.spec.ts:347` non rejoué. **Résiduel** LOW. Les chemins de diagnostic internes doivent rester hors écran et journaux.

**M-06 · Sauvegarde falsifiée ou concurrente** (T, brut LOW)

Testé. `localSetup.ts:30-50,67-73` relit la clé via `parseSetup`, compare avant écriture et copie l’illisible dans `recovered` avant remplacement. `saving.ts:60-103` suspend sur conflit et recontrôle avant acceptation. `src/app/saving.test.ts:163-203,270`. **Résiduel** LOW. Une donnée valide n’est pas authentifiée. Lecture et écriture séparées, [aucun verrou garanti](https://html.spec.whatwg.org/multipage/webstorage.html).

**M-07 · Profil partagé** (I, brut LOW)

Accepté. `src/locales/en/help.json:30-42` et `HelpContent.tsx:106-125` expliquent conservation, export et effacement. **Résiduel** LOW. New setup reste annulable. Préférences, copie de secours et téléchargements peuvent survivre.

**M-08 · Échec de sauvegarde et copie inutilisable après édition** (D, brut MEDIUM)

Corrigé et testé. `src/persistence/localSetup.ts` et `setupFiles.ts` refusent au-delà de 1 Mio, avec un message. `src/app/saving.test.ts`. **Résiduel** LOW. Un document agrandi au-delà de la limite ne peut plus être sauvegardé ni exporté avant réduction ou annulation. L’ancienne version reste enregistrée.

**M-09 · Nom de fichier ou chemin imposé** (T, brut LOW)

Relu et testé. `src/persistence/setupFiles.ts:27-37` crée un Blob JSON, fixe `deskfit-setup.json` et révoque l’URL. `src/app/saving.test.ts:332`. **Résiduel** LOW. La copie inclut les noms et extensions du document partagé.

**M-10 · Contestation d’une action** (R, brut n/a)

Hors périmètre. `src/app/App.tsx` utilise le dépôt local, sans compte ni opération serveur. **Résiduel** n/a. Aucun historique opposable. Revoir en R6.

**M-31 · Préférences falsifiées au démarrage** (T, brut LOW)

Relu. `public/appearance.js:3-10` accepte seulement light, dark et le drapeau 1. `localPreferences.ts:42-59` filtre aussi les volets, l’astuce et l’accueil. Repli sur défaut testé dans `localPreferences.test.ts`. **Résiduel** LOW. Affichage ou accueil modifié. La règle stockage de `.semgrep/p152.yml:61-63` se limite à `src/`.

### 6.2 Application dans le navigateur (code servi, TB1)

**M-11 · CSP ou en-têtes absents** (E, brut MEDIUM)

Local testé. `config/security-headers.mjs` produit `_headers` et configure Vite. Scripts et styles de même origine sans exécution en ligne. `tests/unit/security-headers.test.ts`, `check-headers.test.ts`, `ci.yml:314-361`. **Résiduel** LOW local. Réponses Pages, redirections et Observatory ouverts. Le script contrôle aussi le type des scripts et des styles.

**M-12 · Sondes de test publiées** (E/I, brut LOW)

Testé sur build neuf. `SceneCanvas.tsx:21` conditionne PerfProbe à VITE_E2E. `scripts/check-bundle.mjs:8-29` refuse six marqueurs. `ci.yml:314-322` en recherche trois indépendamment. `deploy.yml:99-109` reprend le dossier de production. **Résiduel** LOW. Liste de symboles connus. Contrôler à nouveau l’artefact final.

**M-13 · Interface intégrée dans un site tiers** (T, brut LOW)

Local testé. `config/security-headers.mjs:17` interdit les ancêtres de cadre. `security-headers.test.ts` fixe la directive attendue. **Résiduel** LOW si l’en-tête est bien servi sur Pages.

**M-14 · Liens ou modules externes, fuite de données** (I, brut LOW)

Relu. Ancres internes dans `SkipLinks.tsx:42-45`, retour local dans `public/404.html:9`. Imports littéraux dans `Viewport.tsx:28`, `SceneOverlay.tsx:20`, `AlertSettings.tsx:20`, `HelpButton.tsx:17`, `FileControls.tsx:13`. Polices locales et politique sans référent. **Résiduel** LOW. Le serveur voit les requêtes de ressources. Trafic réel et disponibilité des modules à vérifier.

**M-15 · Publication des sources et commentaires** (I, brut LOW)

Testé. `vite.config.ts:17`, `ci.yml:320`. Aucun fichier `.map` sur les 21 fichiers locaux. **Résiduel** LOW accepté. Dépôt public et code client lisible.

**M-29 · Substitution de la police** (T/E, brut LOW)

Testé. `tests/unit/fonts.test.ts:19-55` vérifie l’empreinte du sous-ensemble Inter, son origine et la licence OFL. [Provenance](../design/3d/licences-assets.md). **Résiduel** LOW. Revalider chaque nouvelle version binaire.

### 6.3 Chaîne d'approvisionnement, dépôt et CI (TB4, TB5)

**M-16 · Paquet compromis ou vulnérable** (T/E, brut HIGH)

CI configurée. Verrou gelé, délai de trois jours et scripts limités dans `pnpm-workspace.yaml`. Wrangler 4.177.0 verrouillé séparément sous `tools/deploy/`, installation sans scripts. `ci.yml:225-280` prévoit audits et OSV. **Résiduel** MEDIUM. Les outils exécutent du code tiers, dont des modules natifs. Scans locaux des deux verrous sans vulnérabilité connue le 2 janvier 2027, à refaire sur `main`. [Historique Vite](scans/SEC-13-vite.md).

**M-17 · Action ou outil tiers remplacé** (T/E, brut HIGH)

Relu. Actions épinglées, identifiants non persistés, archives de gitleaks et zizmor contrôlées dans `.github/workflows/ci.yml`. Droits de lecture dans `deploy.yml:7-20,64-66,135-137`. **Résiduel** LOW. Épingler ne garantit pas la fiabilité initiale. Suivi des images ouvert dans [la dette](../dette.md).

**M-18 · Contribution externe exécutée avec privilèges** (E, brut MEDIUM)

Relu. `ci.yml` traite les PR sans clé Pages. `deploy.yml:3-15` filtre dépôt et création de tag. `check-release.ts:25-68` exige une CI push de main et un artefact unique. **Résiduel** LOW. Rapports de fork non fiables. Envoi SARIF parfois refusé. Approbation des contributeurs à reconfirmer.

**M-19 · Secret dans le dépôt ou le site** (I, brut HIGH)

CI configurée. `.gitignore`, `ci.yml:98-125,362-373` prévoient exclusions et recherche dans l’historique puis le site. Seule l’étape d’envoi lit les secrets Pages dans `deploy.yml:120-129`. **Résiduel** LOW sous contrôle. Recherche sans résultat sur la PR du MVP, à refaire sur `main`. Réglages distants non vérifiés. Révoquer et remplacer tout secret exposé immédiatement.

**M-20 · Modification discrète des contrôles ou du verrou** (T, brut MEDIUM)

Partiel. `.github/CODEOWNERS` couvre le dépôt et nomme les chemins sensibles. `ci.yml:470-472` agrège les contrôles. [Garde CodeQL](scans/SEC-06a.md) en CI. **Résiduel** LOW. Propriétaire unique. Relire règles, scripts, hooks et exclusions même si la CI réussit.

**M-21 · Licence incompatible** (T, brut MEDIUM)

CI configurée. `scripts/check-licenses.mjs` pour la production, `ci.yml:252-255,279-280` pour la revue et les exceptions ciblées de l’outil de publication. **Résiduel** LOW. Résultat final à fournir. Les exceptions Wrangler ne valent pas pour l’application.

**M-22 · Compte GitHub compromis** (S/T, brut MEDIUM)

Partiel. [Réglages SEC-02](sec-02-reglages.md), [revue antérieure](scans/SEC-02.md). Protection de main et double authentification non revérifiées à distance. **Résiduel** MEDIUM tant que les droits, dérogations et accès administrateur restent à confirmer.

**M-30 · Icônes Lucide compromises** (T/E, brut LOW)

Testé. Version exacte dans `package.json:41`, imports locaux, licence ISC et configuration des mentions contrôlées par `tests/unit/fonts.test.ts:59-72`. **Résiduel** LOW. Réexaminer la dépendance à chaque mise à jour comme M-16.

### 6.4 Hébergement et déploiement (TB6)

**M-23 · Mauvaise version ou publication non autorisée** (T/S, brut HIGH)

Préparé. `deploy.yml:41-57,86-129,159-167` isole préparation, envoi et contrôle. `check-release.ts:71-129` exige activation, tag sur la tête de main et même CI verte. `check-dist.ts:7-31` lie chemins et octets, refuse liens et règles incompatibles. Tests `check-release.test.ts`. **Résiduel** MEDIUM avant validation des tags, de production, du jeton et de la double authentification. Le tag fournit le workflow. Dernier contrôle et envoi distincts. Un échec après envoi impose la [restauration](deploiement.md).

**M-24 · Aperçu public non maîtrisé** (I, brut LOW)

Local uniquement. `security-headers.mjs` ajoute noindex en mode preview. `tests/unit/check-release.test.ts:176` refuse ces règles en production. **Résiduel** LOW. Noindex ne restreint pas l’accès. Isoler compte et clé avant tout aperçu distant.

**M-25 · Imitation ou réutilisation de l’adresse** (S, brut LOW)

Prévu. `deploy.yml:93-95,167` borne le nom et contrôle l’hôte pages.dev. [Guide](deploiement.md) de conservation du projet. **Résiduel** LOW accepté. Noms voisins possibles. Ne pas supprimer le projet une fois l’URL diffusée.

**M-26 · Indisponibilité de l’hébergeur** (D, brut LOW)

Accepté. [ADR-OPS-06](../architecture/ADR-OPS-06.md) et [guide de retour arrière](deploiement.md). **Résiduel** LOW. Repli non essayé. Une restauration de version ne traite pas une panne générale.

### 6.5 Assets 3D et catalogue (MVP)

**M-27 · Catalogue altéré ou incohérent** (T, brut LOW)

Testé. `embeddedCatalogSource.ts` embarque les JSON puis appelle `validateCatalog` au chargement. `src/core/catalog/validate.test.ts:27-114` vérifie fichiers bruts, prototypes, bornes et valeurs par défaut. **Résiduel** LOW. Le texte du catalogue reste de confiance. Durcir avant ouverture à des tiers.

**M-28 · Asset sans licence démontrée** (T, brut LOW)

Partiel. Géométries procédurales, [registre des licences](../design/3d/licences-assets.md), `tests/unit/fonts.test.ts`. `scripts/check-assets.mjs` ne vérifie que le seuil LFS. **Résiduel** LOW. La provenance reste à examiner manuellement pour chaque ajout.

### 6.6 Synthèse MVP

[SEC-05](release-mvp.md) distingue les constats observés des risques estimés. M-08 est corrigé. Pour M-11, `scripts/check-headers.ts` compare les règles, les octets et le type MIME des scripts et des styles. Les protections distantes de M-22 et M-23 restent à confirmer avant activation.

#### Entrées non fiables

- **Oui** pour le lecteur unique des documents, le filtrage des préférences, les bornes à l’import, le rendu texte et les erreurs fixes (M-01 à M-06, M-31). **Oui** pour la réouverture des exports (M-08).
- **Oui en local** pour les en-têtes et l’absence des sondes dans le build (M-11 et M-12). **Non vérifié** sur l’URL publique. Scans du 2 janvier sans constat ouvert HIGH ou CRITICAL, à refaire sur `main` (M-16 et M-19, [relevé](release-mvp.md#scans)).

#### Tests à ajouter

Le jeu malveillant passe aussi par l’interface (`tests/e2e/import-malicious.spec.ts`). Les cas suivants compléteraient la couverture actuelle.

- M-03 et M-05. Importer des noms et libellés valides contenant des balises littérales, des doublons et des marques de traduction. Vérifier texte, alertes, historique et absence de lien ou d’élément créé. Vérifier aussi qu’une clé refusée n’est jamais recopiée.
- M-06 et M-31. Rejouer le corpus au démarrage puis sur événement de stockage, contrôler l’original si la copie de secours échoue. Comparer les préférences invalides avant et après démarrage de React.
- M-04. Étendre `tests/unit/object-layer.test.ts:256` aux quatre accessoires. La scène de référence de `src/render/scene/objectSamples.ts:16-22` ne contient que les cinq premiers types.

## 8. Exigences de sécurité (SR) et traçabilité

| Id    | Exigence                                                                                 | Release | Couverture                             | État au 2 janvier 2027                                                 |
| ----- | ---------------------------------------------------------------------------------------- | ------- | -------------------------------------- | ---------------------------------------------------------------------- |
| SR-01 | Lecture unique des documents                                                             | MVP     | M-01 à M-06, M-31                      | Fichier et stockage via `parseSetup`. Préférences filtrées séparément. |
| SR-02 | Pas de code généré ni d’injection HTML                                                   | MVP     | M-03, M-05, `src/core/schema/zod.ts:8` | Zod jitless, texte React. Scans à compléter.                           |
| SR-03 | CSP stricte et en-têtes                                                                  | MVP     | M-11, M-13, M-14                       | Serveur Vite vérifié. E2E non rejoués, URL publique ouverte.           |
| SR-04 | Sondes absentes en production                                                            | MVP     | M-12, M-15                             | Build local neuf vérifié. Revoir la livraison finale.                  |
| SR-05 | Géométrie bornée                                                                         | MVP     | M-04, M-27                             | Neuf types testés. Couverture des champs studio à compléter (§6.6).    |
| SR-06 | Aucun secret exposé                                                                      | MVP     | M-19                                   | Scan final ouvert.                                                     |
| SR-07 | Dépendances, actions et licences                                                         | MVP     | M-16 à M-18, M-21, M-28 à M-30         | Contrôles présents. Scans ouverts.                                     |
| SR-08 | Dépôt public protégé                                                                     | MVP     | M-18 à M-22                            | SEC-02 historique. Réglages actuels non vérifiés.                      |
| SR-09 | Déploiement protégé                                                                      | MVP     | M-23 à M-26                            | SEC-03b préparée. Contrôles hébergés ouverts.                          |
| SR-10 | Information sur le stockage local                                                        | MVP     | M-07, M-08                             | Help → Privacy disponible. Export hors limite refusé.                 |
| SR-11 | Assets tiers : provenance, licence, validation, ré-export                                | R4      | SEC-11, SEC-12                         | —                                                                      |
| SR-12 | Liens sortants issus du seul catalogue de confiance, liste blanche, affiliation déclarée | R5      | SEC-20, SEC-21                         | —                                                                      |
| SR-13 | AuthN/sessions, authZ par défaut refusée et testée, RGPD/DSA, anti-abus, journalisation  | R6      | SEC-30 à SEC-36                        | —                                                                      |
| SR-14 | Uploads isolés, IA côté serveur, photos minimisées                                       | R7      | SEC-40 à SEC-42                        | —                                                                      |
| SR-15 | AR à permissions minimales                                                               | R8      | SEC-50                                 | —                                                                      |

---

## 9. Stories de sécurité (reprises au backlog)

Les stories ci-dessous sont reprises dans [`docs/backlog.md`](../backlog.md) avec ces identifiants. **Le backlog fait foi** pour la priorité, l'estimation, les critères d'acceptation détaillés (y compris ceux de SEC-10 à SEC-50, sous chaque id) et le statut ; cette section donne l'origine (menaces couvertes) et un résumé.

### MVP

| Id      | Titre               | Priorité / pts | Menaces                       | Résumé et état                                                                                                               |
| ------- | ------------------- | -------------- | ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| SEC-01  | Sécurité en CI      | Must, 3        | M-03, M-11, M-12, M-16 à M-21 | Contrôles dans [ci.yml](../../.github/workflows/ci.yml) et [suivi planifié](../../.github/workflows/security-scheduled.yml). |
| SEC-02  | Dépôt GitHub public | Must, 1        | M-17 à M-20, M-22             | [Réglages](sec-02-reglages.md). Garde CodeQL dans la CI depuis SEC-06a.                                                      |
| SEC-03a | En-têtes et CSP     | Must, 1        | M-11, M-13, M-14              | Le plugin Vite génère directement `dist/_headers`.                                                                           |
| SEC-03b | Publication         | Must, 1        | M-23, M-24                    | [Préparation locale](../stories/SEC-03b.md). Activation ouverte.                                                             |
| SEC-04  | Stockage local      | Should, 1      | M-07, H-S2                    | Aide et vue Privacy intégrées (PR #92).                                                                                      |
| SEC-05  | Revue de sécurité   | Must, 1        | Toutes                        | [Rapport](release-mvp.md) et [critères restant à prouver](../stories/SEC-05.md).                                             |
| SEC-06  | Durcissement CI     | Could, 2       | M-16, M-17, M-19              | [ESLint](scans/SEC-09.md), [garde CodeQL et fuzz](scans/SEC-06a.md), [suivi des images](../stories/SEC-06.md).               |

## 11. Risques acceptés

| Id   | Risque                                                 | Justification                                                                                    | Réévaluer                         |
| ---- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------ | --------------------------------- |
| M-07 | Setups lisibles sur un poste partagé                   | Pas de compte au MVP ; information (SEC-04)                                                      | R6                                |
| M-15 | Code et structure publics                              | Dépôt public par choix du PO                                                                     | —                                 |
| M-25 | Réutilisation éventuelle du nom `*.pages.dev`          | Pas de domaine personnalisé (décision PO) ; parade : ne jamais supprimer le projet Pages         | Si un domaine est choisi (SEC-37) |
| M-26 | Dépendance à Cloudflare                                | Repli Netlify documenté                                                                          | Avant 1.0                         |
| H-S3 | Extensions de navigateur malveillantes                 | Hors de portée d'une application web                                                             | —                                 |
| INFO | `cooldown` Dependabot de 3 jours (zizmor recommande 7) | Aligné sur `minimumReleaseAge` (ADR-OPS-01) ; les mises à jour de sécurité ne sont pas retardées | SEC-06 / fin MVP                  |

---

## 12. Questions pour le PO

Questions **ouvertes, long terme, non bloquantes** pour le MVP (reprises dans `docs/backlog.md`, « Questions encore ouvertes ») :

1. **Affiliation (R5)** : accepter des liens d'affiliation est-il compatible avec la promesse « neutre vis-à-vis des marques » ? Si oui, la déclaration « affiliate links » et un classement indépendant de la commission sont-ils acceptés comme règle produit ?
2. **Âge minimum (R6)** : le public gaming inclut des mineurs ; quel âge minimum pour créer un compte (13, 15 ou 16 ans) ?
3. **Hébergement des données (R6/R7)** : exiger une localisation dans l'UE pour le backend et le fournisseur IA, même si cela coûte plus cher ?

## 14. Conditions avant le premier push

Étape historique du Sprint 2. Voir [SEC-02](scans/SEC-02.md) et [les contrôles initiaux](ci-security.md#6-dépôt-github-sec-02-avec-laccord-du-po). Pour la première publication, suivre le [guide actuel](deploiement.md) et les [contrôles restants](release-mvp.md#contrôles-restants).
