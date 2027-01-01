# SEC-13 — Maintenance des dépendances, lot 2b : autres majeures  [Must | 5 pts | voie RENFORCÉE]

> **DONE le 2027-01-01** · [Sprint 4](../../sprints/sprint-4.md) · RENFORCÉE · 5 pts hors MVP · 0 cycle de correction. [Décisions 45, 54 et 62](../../decisions.md). Livraison après [SEC-09](SEC-09.md) et [US-010](US-010.md).

En tant qu'équipe, je veux appliquer les majeures restantes, une famille par PR, afin de ne pas cumuler la dette.
## Critères d’acceptation

- [x] Vite 8 et plugin React 6. Build et E2E sous CSP de production réussis, budgets de 195 et 295 kB gz respectés, feuille de style React Aria inchangée et version imposée de Rollup retirée.
- [x] Vitest 5 et couverture V8. Seuils inchangés et tests génératifs réussis avec la graine historique de la PR #12.
- [x] TypeScript 6. Les deux profils compilent sans erreur ni suppression de typage.
- [x] jsdom 30. Tests de composants réussis et couverture inchangée.
- [x] lint-staged 17. Hook de message de commit vérifié dans un dépôt isolé et une copie de travail liée.
- [x] Six PR Dependabot remplacées, reliées à leur livraison et fermées.

## Livraison par famille

Le 1er janvier 2027, chaque famille a reçu une [revue APPROVE](../../reviews/SEC-13.md) et un verdict de sécurité PASS. Pour chacune, `pnpm check` a réussi avec 884 tests locaux et la CI de la PR a réussi avec 150 tests E2E sur 150.

| PR fusionnée | Versions livrées | Sécurité | Durée du job Playwright sur 30 min |
|---|---|---|---|
| [#56](https://github.com/rolkapone/P152/pull/56) | Vite 8.4.6 et plugin React 6.4.0 | [PASS](../../security/scans/SEC-13-vite.md) | 15 min 49 s |
| [#57](https://github.com/rolkapone/P152/pull/57) | Vitest et couverture V8 5.1.2 | [PASS](../../security/scans/SEC-13-vitest.md) | 22 min 42 s |
| [#58](https://github.com/rolkapone/P152/pull/58) | TypeScript 6.0.3 | [PASS](../../security/scans/SEC-13-typescript.md) | 12 min 52 s |
| [#59](https://github.com/rolkapone/P152/pull/59) | jsdom 30.1.3 | [PASS](../../security/scans/SEC-13-jsdom.md) | 25 min 55 s |
| [#60](https://github.com/rolkapone/P152/pull/60) | lint-staged 17.7.1 | [PASS](../../security/scans/SEC-13-lint-staged.md) | 19 min 04 s |

La marge minimale sur ces cinq PR atteint 4 min 05 s sur la PR #59. La suite est restée entière, sans répartition, retrait de test ni changement du délai.

## PR Dependabot

| PR fermées | Reprises dans |
|---|---|
| [#29](https://github.com/rolkapone/P152/pull/29) et [#13](https://github.com/rolkapone/P152/pull/13) | #56 a mis à jour Vite et le plugin ensemble, évitant l’[échec du plugin seul](https://github.com/rolkapone/P152/actions/runs/40268962537/job/121397418933). |
| [#8](https://github.com/rolkapone/P152/pull/8) et [#12](https://github.com/rolkapone/P152/pull/12) | #57 a aligné Vitest et la couverture. Les [29 erreurs de couverture](https://github.com/rolkapone/P152/actions/runs/40268957025/job/121397403804) ne se reproduisent plus. |
| [#5](https://github.com/rolkapone/P152/pull/5) | #59 pour jsdom. |
| [#4](https://github.com/rolkapone/P152/pull/4) | #60 pour lint-staged. |

La [PR #9](https://github.com/rolkapone/P152/pull/9) cible TypeScript 7 et reste distincte de la mise à jour vers TypeScript 6. [#10](https://github.com/rolkapone/P152/pull/10), [#45](https://github.com/rolkapone/P152/pull/45) et [#48](https://github.com/rolkapone/P152/pull/48) restent hors périmètre.

## CI après fusion

Sur `main`, les 14 contrôles sur 14 et les 150 tests E2E sur 150 ont réussi après chacune des cinq fusions. Voir les exécutions GitHub Actions de [#56](https://github.com/rolkapone/P152/actions/runs/53161954226), [#57](https://github.com/rolkapone/P152/actions/runs/53167060630), [#58](https://github.com/rolkapone/P152/actions/runs/53170454740), [#59](https://github.com/rolkapone/P152/actions/runs/53176098261) et [#60](https://github.com/rolkapone/P152/actions/runs/53180926058).

**Limite.** Les signatures Sigstore n’ont pas été vérifiées indépendamment.
