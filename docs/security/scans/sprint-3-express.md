Sprint 3 — lot EXPRESS — VERDICT: PASS

Contrôle du 31 décembre 2026. Relecture des changements fusionnés en voie EXPRESS et des PR documentaires du sprint. La correction directe #23 est incluse car elle a reçu une revue EXPRESS. Aucun constat CRITICAL ou HIGH dans ce périmètre.

## Périmètre et exécutions GitHub

Les liens ci-dessous pointent vers les exécutions de PR associées à la dernière version de chaque branche avant fusion. Les jobs `security` et `ci-ok` ont réussi dans les sept cas.

| PR et CI | Relecture | Étape Playwright |
|---|---|---|
| [#22](https://github.com/rolkapone/P152/actions/runs/41260795793) | Planning, fiches et maquette US-007 hors du build applicatif | Réussie |
| [#23](https://github.com/rolkapone/P152/actions/runs/41263189884) | Mode direct, styles locaux et repli UUID | Réussie |
| [#24](https://github.com/rolkapone/P152/actions/runs/41264768357) | SEC-07, licence du projet et métadonnées | Réussie |
| [#25](https://github.com/rolkapone/P152/actions/runs/41264023278) | Filtrage des changements documentaires en CI | Réussie |
| [#27](https://github.com/rolkapone/P152/actions/runs/41268979171) | Suivi du sprint, dette et fiches | Ignorée comme prévu, documentation seule |
| [#37](https://github.com/rolkapone/P152/actions/runs/45282082512) | Suivi du sprint et exclusion du dossier local d’équipe par Prettier | Réussie |
| [#44](https://github.com/rolkapone/P152/actions/runs/53034953645) | Suivi du sprint, décisions et fiches du catalogue | Ignorée comme prévu, documentation seule |

Les PR #26, #43 et #47 ont leurs propres [contrôles SEC-08](SEC-08.md), [SEC-09](SEC-09.md) et [SEC-06a](SEC-06a.md). La PR de simulation #46 n’a pas été fusionnée.

## Vérifications

- **Secrets et fichiers.** Gitleaks 8.30.0 a contrôlé 27 commits entre la fin du Sprint 2 et la fusion de #44, sans détection. Aucun fichier privé dans les sept diffs analysés. Les auteurs et committers des branches respectent l’identité noreply du dépôt.
- **Interfaces et entrées.** La maquette HTML de #22 reste dans `docs/`. Ses chaînes HTML d’illustration ne sont pas incluses dans l’application. La saisie dans l’application fait l’objet du [scan US-007](US-007.md). En #23, la police est locale, les styles n’ajoutent aucune origine ni ressource externe.
- **Identifiants.** Le repli de #23 utilise `crypto.getRandomValues` lorsque `randomUUID` est indisponible. Le formatage vérifie la longueur et applique les bits de version et de variante. Aucun recours à `Math.random`. Semgrep sur les six fichiers TS/TSX de `src/` et les trois tests externes modifiés de #23 ne signale aucune anomalie.
- **Licences.** La seule modification au manifeste dans le lot ajoute `UNLICENSED` au projet déjà privé. `README.md` renvoie à `LICENSE`, qui distingue les licences tierces. Le choix du PO sur l’alerte Scorecard est tracé dans [SEC-07](../../archive/stories/SEC-07.md). Aucun changement de dépendance ni de verrou. Audit et licences de production revérifiés dans US-007.
- **CI.** La PR #25 conserve les contrôles de sécurité et les permissions. Le calcul du périmètre E2E compare aussi les anciens chemins lors des renommages. Un diff vide, un changement hors documentation ou un push sur `main` conserve les tests complets. La PR #37 n’exclut le dossier interne que du formatage.

## Écart historique

Les PR #22, #23, #24, #25, #27 et #37 comportent au total 17 mentions de coautorat ajoutées par l’ancien outil. Elles précèdent la consigne actuelle et ne figurent ni dans #44 ni dans les huit commits fonctionnels et documentaires contrôlés pour US-007. Aucun historique n’a été réécrit. Continuer à vérifier les messages des nouveaux commits avant livraison.
