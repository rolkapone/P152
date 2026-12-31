# SEC-09 — Maintenance des dépendances, lot 2a : ESLint 10  [Must | 3 pts | voie RENFORCÉE]

> **DONE le 2026-12-31** · Sprint 3 · RENFORCÉE · 3 pts · [PR #43](https://github.com/rolkapone/P152/pull/43) fusionnée après un cycle de correction. Décisions [45 et 46](../../decisions.md). Dépend de [SEC-08](SEC-08.md) et reprend la migration ESLint de [SEC-06](../../stories/SEC-06.md).

En tant qu'équipe, je veux passer à ESLint 10 afin de lever l'exception minimatch avant le 2026-11-30.
Critères d'acceptation :
- [x] ESLint 10 et plugins compatibles installés ; `pnpm lint` vert sans désactiver de règle ; ADR consigné (versions, plugins remplacés).
- [x] `pnpm audit` et OSV : minimatch vulnérable absent de l'arbre ; l'exception de [exceptions](../../security/exceptions.md) est clôturée.
- [x] *(dette US-003)* La règle de frontières de couches n'interdit plus `from ".."` dans `core` (`eslint.config.js`), avec un test du lint ; le test TS7026 devient un vrai test de compilation ; branche inatteignable de `withDefaults` supprimée ou couverte.
- [x] Les règles maison (`waitForTimeout`, imports interdits) gardent leurs tests dans `tests/unit/lint-rules.test.ts`.
- [x] `pnpm check` vert (746 tests), [revue APPROVE](../../reviews/SEC-09.md), [revue approfondie PASS](../../security/scans/SEC-09.md) du verrou et des scripts d'installation. Les 14 jobs CI de la PR ont réussi.

La [clôture de l'exception minimatch](../../security/exceptions.md) date du 24 novembre sur la branche de travail. La fusion sur `main` est intervenue après l'échéance du 30 novembre. Les corrections de décembre figurent dans [ADR-OPS-08](../../architecture/ADR-OPS-08.md).
