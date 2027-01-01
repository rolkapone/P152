# SEC-13 — Revues des cinq familles d’outils

Chaque verdict porte sur la famille indiquée dans la [fiche de maintenance](../stories/SEC-13.md). Les contrôles de sécurité et les résultats GitHub complètent ces revues indépendantes.

## Vite 8 et plugin React 6 — APPROVE

Le 1er janvier 2027, le reviewer confirme la compatibilité de Vite 8.4.6 et du plugin React 6.4.0 avec Node 24 et Vitest 4.1.12. Aucun point bloquant. Les trois fichiers modifiés sont le manifeste, le verrou et les réglages pnpm. Aucun changement dans le code de l’application ni ses dépendances de production.

- Rolldown 1.6.0 remplace Rollup, conformément au [guide de migration de Vite](https://vite.dev/guide/migration). Rollup est absent du verrou et du graphe installé après le retrait de la version imposée. Les 37 nouvelles empreintes concordent avec le registre npm. Les versions ont plus de huit jours et aucun nouveau script d’installation n’est déclaré.
- Le reviewer a vérifié `pnpm check` avec 884 tests, le build E2E et 15 parcours ciblés dont le mobile émulé. Les cinq ajouts fonctionnent en production sous la même CSP, sans erreur console ni sonde de test. La feuille de style React Aria est inchangée.
- Les deux scripts passent de 192 443 et 275 179 octets compressés à 183 615 et 263 154 selon le [calcul du projet](../../config/bundle-budget.mjs). Le rapport de Vite affiche 185,40 et 265,21 kB. Les deux méthodes confirment les plafonds de 195 et 295 kB.
