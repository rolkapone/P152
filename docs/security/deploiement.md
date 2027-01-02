# Publier Deskfit sur Cloudflare Pages

GitHub conserve le code et vérifie chaque version. Cloudflare Pages montre le site au public. Les menus et l’offre gratuite restent **à vérifier en ligne**. Si une protection manque ou qu’un paiement est demandé, arrête-toi.

## 1. Préparer les accès une seule fois

1. **Laisse la publication bloquée.** La version de Wrangler, l’outil d’envoi, est fixée. Le réglage `DEPLOY_ENABLED` sert de verrou. Laisse-le absent jusqu’à ton accord.
2. Crée un compte Cloudflare réservé à Deskfit. Active tout de suite la **double authentification** dans la sécurité du profil. Elle ajoute une deuxième preuve d’identité au mot de passe. Conserve les codes de secours hors ligne. Vérifie aussi cette protection sur GitHub.
3. Dans **Workers & Pages**, choisis **Pages → Direct Upload** (envoi de fichiers). Prépare un projet gratuit sans le relier à GitHub. Choisis `main`, la branche qui contient le code validé, comme branche publique. Note le nom du projet, son adresse `https://NOM.pages.dev` et le numéro du compte (**Account ID**). Si créer le projet impose déjà de publier, arrête-toi.
4. **Avant de créer une clé ou de saisir des secrets**, fais vérifier les protections de GitHub dans **rolkapone/P152 → Settings → Rules → Rulesets**. Un **tag** est une étiquette de version. Exige une règle active pour `v*`, toutes les étiquettes commençant par « v ». Seuls les responsables autorisés doivent pouvoir les créer. Interdis les déplacements et suppressions. Ces étiquettes déterminent aussi les instructions de publication.
5. Ouvre **Settings → Environments**. Un environnement regroupe les autorisations d’une destination. Crée `production` pour le site public. Dans **Required reviewers**, désigne-toi comme seule personne devant approuver. Interdis le contournement. Vérifie que tu peux approuver si tu lances toi-même l’envoi. Dans **Deployment branches and tags**, autorise uniquement les tags `v*`, aucune branche. Enregistre et fais vérifier ces protections avant de continuer.
6. Dans Cloudflare, ouvre **API Tokens → Create Token → Custom token**. Ce jeton est une clé d’envoi. Accorde uniquement **Account → Cloudflare Pages → Edit** sur le seul compte Deskfit. Cette clé peut modifier tous les sites du compte.
7. Dans l’environnement GitHub `production`, ajoute deux **Environment secrets** (valeurs confidentielles). Colle la clé dans `CLOUDFLARE_API_TOKEN` et le numéro du compte dans `CLOUDFLARE_ACCOUNT_ID`. Ajoute le nom seul du projet comme **Environment variable** `CLOUDFLARE_PROJECT_NAME`. Ne partage jamais la clé en conversation, en capture ou dans les réglages généraux du dépôt.
8. Garde les aperçus sur le poste. Un futur aperçu public demandera un environnement `preview`, une clé et un compte distincts.

## 2. Autoriser une publication

1. Note la dernière version publique fiable. Attends l’accord sécurité et les tests automatiques (**CI**) au vert sur la version la plus récente de `main`. Les fichiers vérifiés sont disponibles sept jours.
2. Quand tu veux publier, ouvre **Settings → Secrets and variables → Actions → Variables** dans le dépôt. Crée la variable `DEPLOY_ENABLED` avec la valeur exacte `true`. Demande à l’équipe de poser le tag sur cette dernière version. Si `main` change, attends de nouveaux tests et utilise une nouvelle étiquette.
3. Ouvre **Actions → Deskfit production → Review deployments**. Vérifie avec l’équipe que le tag correspond à la dernière révision de `main`. Au moindre doute, refuse. Sinon, sélectionne `production` puis **Approve and deploy**.
4. Attends le contrôle final de tous les fichiers. Pour tout arrêter en cours de route, clique sur **Cancel workflow**. **S’il est rouge ou interrompu après l’envoi, le site peut déjà être public. Restaure immédiatement la version précédente.** Après chaque tentative, supprime `DEPLOY_ENABLED` pour bloquer les prochains envois. Si tout est vert, ouvre le site, ajoute un objet puis recharge la page.

## 3. Restaurer le site ou remplacer la clé

- **Retour arrière immédiat** — Dans le projet Cloudflare Pages, ouvre **Deployments**, choisis la dernière version publique fiable puis **Rollback** (restaurer). Si aucune version saine n’existe, demande immédiatement la suspension de l’accès. Conserve le projet et son adresse. Supprime `DEPLOY_ENABLED`, préviens l’équipe et fais vérifier le site restauré. Ne déplace aucun tag.
- **Remplacement prévu** — Reprends les étapes 6 et 7, remplace uniquement la clé, puis révoque l’ancienne dans Cloudflare.
- **Clé exposée** — Révoque-la immédiatement, bloque les envois et préviens l’équipe. Vérifiez les derniers envois et restaurez le site si besoin avant de créer une nouvelle clé.
