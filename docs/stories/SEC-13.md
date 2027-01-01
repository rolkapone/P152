# SEC-13 — Maintenance des dépendances, lot 2b : autres majeures  [Must | 5 pts | voie RENFORCÉE]

> **IN PROGRESS** · [Sprint 4](../sprints/sprint-4.md) · RENFORCÉE · 5 pts hors MVP · [Décisions 45, 54 et 62](../decisions.md). Dépend de [SEC-09](../archive/stories/SEC-09.md). [US-010](US-010.md) livrée. Première branche prévue pour Vite et son plugin React, `feature/SEC-13-vite`.

En tant qu'équipe, je veux appliquer les majeures restantes, une famille par PR, afin de ne pas cumuler la dette.
Critères d'acceptation (une PR et un `pnpm check` vert par famille, dans cet ordre) :
- [ ] Vite 8 + plugin-react 6 : build, preview et E2E sous CSP de production verts ; bundle ≤ 195 / 295 kB gz (décision 43) ; `public/react-aria-pressable.css` inchangé. Retirer l’override `rollup` après vérification de la résolution et tester le verrou obtenu ([dette](../dette.md)).
- [ ] Vitest 5 + coverage 5 : seuils de couverture inchangés ; aucun test dépendant du temps réel.
- [ ] TypeScript 6 : zéro erreur, aucune suppression de typage ajoutée.
- [ ] jsdom 30 — vérifier les tests des composants et les seuils de couverture.
- [ ] lint-staged 17 — vérifier le hook de commit par un essai à vide, y compris dans un worktree ([dette](../dette.md)).
- [ ] Pour chaque PR Dependabot correspondante, vérifier son état actuel. Traiter #12 et #13 (échecs historiques) ou documenter la raison de leur fermeture. Relier chaque PR remplacée à la PR de livraison avant clôture.

## PR Dependabot

Relevé GitHub du 1er janvier 2027. Dix PR Dependabot sont ouvertes. Vérifier de nouveau leur état avant chaque famille.

| Famille | PR ouvertes et précautions |
|---|---|
| Vite 8 et plugin React 6 | [#29](https://github.com/rolkapone/P152/pull/29) et [#13](https://github.com/rolkapone/P152/pull/13). Le plugin 6 seul sur Vite 7 [échouait sur l’export `./internal`](https://github.com/rolkapone/P152/actions/runs/40268962537/job/121397418933). Mettre à jour la paire ensemble. |
| Vitest 5 et couverture 5 | [#8](https://github.com/rolkapone/P152/pull/8) et [#12](https://github.com/rolkapone/P152/pull/12). La [CI historique de #12](https://github.com/rolkapone/P152/actions/runs/40268957025/job/121397403804) combinait Vitest 4 et couverture 5. Distinguer les 29 erreurs `coverageFilesDirectory` de l’échec du test génératif. |
| TypeScript 6 | [#9](https://github.com/rolkapone/P152/pull/9) propose **TypeScript 7.0.2**. La conserver séparée de la migration vers la version 6. |
| jsdom 30 | [#5](https://github.com/rolkapone/P152/pull/5) |
| lint-staged 17 | [#4](https://github.com/rolkapone/P152/pull/4) |

Les trois autres PR concernent [@eslint/js #10](https://github.com/rolkapone/P152/pull/10), [l’outillage groupé #45](https://github.com/rolkapone/P152/pull/45) et [les actions CI #48](https://github.com/rolkapone/P152/pull/48). Elles ne correspondent pas aux cinq familles de cette fiche.

## Livraison par famille

1. Vérifier les versions installées, les PR encore ouvertes et la compatibilité des versions cibles avant chaque famille. Garder l’ordre des critères. Les 5 pts couvrent le lot complet.
2. Pour chaque famille, isoler la montée de version et le verrou dans une branche et une PR. Relancer `pnpm check`, joindre les preuves demandées et vérifier les contrôles CI. En cas d’écart, consigner le blocage avant la famille suivante.
3. Soumettre chaque PR à la revue de code et à la revue de sécurité approfondie des dépendances, scripts d’installation et licences. Actualiser le modèle de menaces. Associer à la fiche le numéro de chaque PR, ses verdicts et la date de fusion.
4. DevOps rapproche les résultats des PR Dependabot et documente leur traitement. Ne clore le lot qu’une fois toutes les familles vérifiées.
