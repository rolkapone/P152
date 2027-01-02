# Deskfit · Revue de sécurité du MVP

2 janvier 2027 · SEC-05 · Branche `feature/SEC-05-release-review`, accueil US-020 inclus. La version finale de `main` reste à contrôler.

## Avis pour Carol

- **Fusionner le MVP — GO côté code relu.** Aucun constat bloquant dans ce périmètre. Les scans sont propres. Attendre la réussite des contrôles automatiques de la PR avant de fusionner. Un secret ou un résultat HIGH ou CRITICAL suspend cet avis.
- **Mettre en ligne — NO-GO.** Garder la publication désactivée. Il manque le bilan sur `main`, les protections en ligne de SEC-03b et l’accord de Carol. Le contrôle de l’adresse publique viendra après le premier envoi autorisé.

## Ce que Deskfit protège

Le bureau reste dans ce navigateur, sans compte. L’import demande confirmation avant remplacement. Les noms sont affichés comme du texte. Le fichier ne choisit ni les liens ni le code chargé. L’export crée un fichier local nommé `deskfit-setup.json`.

Un autre onglet qui change la sauvegarde déclenche une nouvelle lecture et un choix en cas de conflit. Deux écritures exactement simultanées restent possibles. Sur un poste partagé, toute personne utilisant le même profil peut retrouver le bureau. **Help → Privacy** explique comment effacer les données et les copies.

## Constats de la revue locale

**CRITICAL — aucun identifié. HIGH — aucun identifié.** Les scans restent distincts.

**MEDIUM, corrigé — Deskfit pouvait annoncer un export réussi alors que la copie ne se rouvrait pas.** Il fallait partir d’un fichier de 1 Mio, des centaines de fois plus gros qu’un bureau normal, puis l’agrandir. L’export est maintenant refusé avec un message, au lieu de produire une copie inutilisable ([M-08](threat-model.md#61-importexport-json-et-stockage-local-tb2-tb2-tb3)).

**LOW, corrigé — Le contrôle après publication ne vérifiait pas le type annoncé pour les scripts et les styles.** [Un type erroné les ferait bloquer par le navigateur](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/X-Content-Type-Options). Le contrôle échoue désormais dans ce cas.

## Contrôles effectués

- **352 tests réussis dans 23 fichiers**, dont les **34 cas refusés** du [jeu malveillant](../../tests/fixtures/setups/malicious/cases.ts) via [l’import unitaire](../../tests/unit/setupFiles.test.ts). Taille, clés interdites, nombres extrêmes, montage cyclique, texte HTML en clé inconnue et version future. Autres essais sur données aléatoires, stockage altéré, préférences, géométrie et règles de publication.
- **Import dans la vraie interface.** Chaque fichier du jeu malveillant passe par le menu File : refus affiché, bureau inchangé, même nombre d’éléments dans la page une fois le message fermé ([test](../../tests/e2e/import-malicious.spec.ts)).
- **Version de production reconstruite localement** dans un dossier temporaire. Sur 21 fichiers, aucun marqueur de test interdit ni fichier de correspondance avec les sources. Contrôles du contenu, de l’empreinte et des en-têtes réussis sur Vite local, y compris l’erreur 404. Le dossier `dist/` préexistant était différent.
- **Relecture** des affichages, liens, modules chargés à la demande et du circuit GitHub → Cloudflare. Les tests simulent les décisions de publication. Aucun envoi effectué. [Preuves et tests proposés](threat-model.md#66-synthèse-mvp).

## Scans

Relevés le 2 janvier 2027 sur la version réunissant toutes les stories du MVP. À refaire sur `main` après fusion.

| Contrôle | Résultat |
| --- | --- |
| Audit des dépendances de Deskfit et de Wrangler | 0 vulnérabilité connue |
| Base OSV, 579 paquets des deux fichiers de verrouillage | 0 vulnérabilité connue |
| Secrets, historique et version livrée (gitleaks) | aucun |
| Semgrep | 0 erreur, 4 avertissements attendus sur les sondes de test, absentes du site livré |
| CodeQL | 0 HIGH. Deux MEDIUM sur les journaux du script de contrôle, corrigés ici |
| Licences des dépendances livrées | 0 refusée |

Les alertes Scorecard et OSV encore affichées sur GitHub datent du 31 octobre et du 30 novembre. Elles visent des versions remplacées depuis. Scorecard signale aussi que la protection de `main` n’est pas maximale, ce qui reste à décider avec Carol avant la mise en ligne.

## Contrôles restants

1. **Avant l’envoi**, confirmer sur GitHub et Cloudflare la double authentification, les restrictions des tags et de l’environnement de production, l’approbation de Carol, les droits de la clé et la correspondance avec la dernière version validée de `main`.
2. **Après l’envoi**, contrôler sur l’adresse HTTPS les fichiers, les en-têtes, le cache, la redirection éventuelle de `/index.html` et la page 404. Relever la note Mozilla HTTP Observatory (A+ visé), essayer l’ajout et le rechargement. En cas d’échec après envoi, suivre immédiatement le [guide de restauration](deploiement.md).
