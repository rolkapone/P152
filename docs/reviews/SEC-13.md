# SEC-13 — Revues des cinq familles d’outils

Chaque verdict porte sur la famille indiquée dans la [fiche de maintenance](../archive/stories/SEC-13.md). Les contrôles de sécurité et les résultats GitHub complètent ces revues indépendantes.

## Vite 8 et plugin React 6 — APPROVE

Le 1er janvier 2027, le reviewer confirme la compatibilité de Vite 8.4.6 et du plugin React 6.4.0 avec Node 24 et Vitest 4.1.12. Aucun point bloquant. Les trois fichiers modifiés sont le manifeste, le verrou et les réglages pnpm. Aucun changement dans le code de l’application ni ses dépendances de production.

- Rolldown 1.6.0 remplace Rollup, conformément au [guide de migration de Vite](https://vite.dev/guide/migration). Rollup est absent du verrou et du graphe installé après le retrait de la version imposée. Les 37 nouvelles empreintes concordent avec le registre npm. Les versions ont plus de huit jours et aucun nouveau script d’installation n’est déclaré.
- Le reviewer a vérifié `pnpm check` avec 884 tests, le build E2E et 15 parcours ciblés dont le mobile émulé. Les cinq ajouts fonctionnent en production sous la même CSP, sans erreur console ni sonde de test. La feuille de style React Aria est inchangée.
- Les deux scripts passent de 192 443 et 275 179 octets compressés à 183 615 et 263 154 selon le [calcul du projet](../../config/bundle-budget.mjs). Le rapport de Vite affiche 185,40 et 265,21 kB. Les deux méthodes confirment les plafonds de 195 et 295 kB.

## Vitest 5 et couverture V8 — APPROVE

Le 1er janvier 2027, le reviewer confirme la compatibilité des deux paquets en version 5.1.2 avec Node 24, Vite 8 et jsdom 27. Le manifeste et le verrou sont les seuls fichiers modifiés. Les douze empreintes ajoutées concordent avec le registre, les versions dépassent les 72 heures et aucune ne déclare de nouveau script d’installation.

- `pnpm check` réussit avec les 884 tests des 59 fichiers. Les seuils restent identiques. Les 129 fichiers couverts gardent 2 372 lignes sur 2 864 et 1 507 branches sur 1 671.
- Les fonctions couvertes passent de 542 à 541 sur 668. Vitest 4 attribuait deux appels à [getDerivedStateFromError](../../src/render/Viewport.tsx#L34) bien que le corps de la méthode n’ait jamais été exécuté dans ces tests. Vitest 5 en compte zéro. Le [scénario d’échec](../../tests/e2e/scene-states.spec.ts) est vérifié dans le navigateur.
- Les [29 erreurs de couverture de la PR #12](https://github.com/rolkapone/P152/actions/runs/40268957025/job/121397403804) ne se reproduisent plus. Les neuf tests génératifs réussissent avec la graine historique `-2135101290`. La revue laisse la suite E2E à la CI de la PR.

## TypeScript 6 — APPROVE

Le 1er janvier 2027, le reviewer confirme que le manifeste et le verrou introduisent une seule version de TypeScript, la 6.0.3. Les paquets concernés l’acceptent. L’empreinte npm, la licence Apache-2.0 et le délai de 72 heures sont vérifiés. Aucun script d’installation n’est ajouté.

- Les deux profils compilent sans erreur sur les mêmes 201 et 35 fichiers, sans suppression de typage. Les versions 5.9.3 et 6.0.3 refusent les douze erreurs introduites pour la vérification. Le noyau continue à refuser les API du navigateur, de Node et JSX.
- Les 884 tests de `pnpm check` réussissent, ainsi que les 156 tests de lint rejoués séparément. Les deux scripts pèsent toujours 183,6 et 263,2 kB compressés. L’avertissement lié à `eslint-plugin-jsx-a11y` reste suivi dans la [dette](../dette.md).
- Les tests navigateur sont confiés à la CI. La [PR #9](https://github.com/rolkapone/P152/pull/9) concerne TypeScript 7 et reste distincte.

## jsdom 30 — APPROVE

Le 1er janvier 2027, le reviewer confirme la compatibilité des 37 paquets du graphe jsdom avec Node 24.15.0 d’après leurs contraintes. Les six relations entre les dépendances CSS sont satisfaites. Le manifeste et les prérequis suivent le [minimum de jsdom 30](https://github.com/jsdom/jsdom/releases/tag/v30.0.0) pour Node 24.

- Les 16 nouvelles empreintes concordent avec npm. Toutes les versions dépassent les 72 heures et relèvent des licences MIT, MIT-0 ou BlueOak-1.0.0. Aucun nouveau script d’installation.
- Sous Node 24.24.0, les 884 tests de `pnpm check` réussissent. Les 297 tests de composants rejoués séparément passent également. Les rapports LCOV sont identiques sur les 129 fichiers, les seuils et le poids des scripts restent inchangés.
- L’avertissement de `getContext()` en l’absence du module facultatif `canvas` persiste sans échec associé. La revue n’a pas exécuté les tests sous Node 24.15.0. Les tests navigateur sont confiés à la CI.

## lint-staged 17 et contrôle des messages de commit — APPROVE

Le 1er janvier 2027, le reviewer valide la mise à jour vers lint-staged 17.7.1 et le correctif du hook `commit-msg`. Les trois nouvelles empreintes concordent avec npm. Toutes les versions dépassent douze jours, relèvent de la licence MIT et n’ajoutent aucun script d’installation.

- L’ancien chemin échouait dans une copie de travail liée. Le [hook](../../package.json) passe désormais entre guillemets le [chemin fourni par Git](https://git-scm.com/docs/githooks#_commit_msg). Le [script](../../scripts/commit-msg.mjs) refuse un argument absent.
- Neuf contrôles indépendants des messages valides, invalides et manquants ont réussi. Les journaux des essais confirment les commits à vide et le formatage de fichiers dont le nom contient des espaces dans le dépôt isolé et sa copie liée. L’index du projet est intact.
- Les 884 tests de `pnpm check` réussissent. Les neuf tests génératifs passent avec la graine `-1518004969` de [l’échec de la PR #4](https://github.com/rolkapone/P152/actions/runs/40268757872/job/121396798143). Les dix fichiers du site compilé restent identiques. Les tests navigateur sont confiés à la CI.
