# SEC-06a — Garde CodeQL, fuzz hebdomadaire et ancrage Semgrep  [Could | 3 pts | voie RENFORCÉE]

> **DONE le 2026-12-31** · Sprint 3 · RENFORCÉE · 3 pts · [PR #47](https://github.com/rolkapone/P152/pull/47) fusionnée sans cycle de correction. Décisions [40 et 44](../../decisions.md).

En tant qu'équipe, je veux remettre la garde CodeQL en CI et durcir les contrôles récurrents afin de compenser la règle retirée du ruleset.
Critères d'acceptation :
- [x] La garde lit le SARIF CodeQL de chaque langage et bloque `ci-ok` à partir du seuil High (7,0). Une alerte simulée a fait échouer les deux analyses et les contrôles agrégés sur la [PR de test #46](https://github.com/rolkapone/P152/pull/46), fermée sans fusion.
- [x] Le workflow hebdomadaire de fuzz de `parseSetup` consigne une graine aléatoire et prévoit la création d'une issue en cas d'échec sur `main`. Les PR gardent une graine fixe.
- [x] Les chemins de `.semgrep/p152.yml` sont ancrés. Les neuf cas de test, dont les chemins hors périmètre, produisent les 36 détections attendues.
- [x] La CI vérifie la version et l'empreinte de zizmor. L'envoi SARIF depuis le conteneur Semgrep a réussi.
- [x] Le [protocole des dix suites](../../qa/ci-e2e-runner.md) documente la commande prévue par la décision 44.

**Livraison.** [Revue APPROVE](../../reviews/SEC-06a.md) et [sécurité PASS](../../security/scans/SEC-06a.md). Les 761 tests de `pnpm check`, les 14 jobs CI de la PR #47 et les 122 tests E2E ont réussi.

**Limites.** Le fuzz a été vérifié localement. L'exécution hebdomadaire et la notification réelle d'échec n'ont pas encore été observées. La campagne des dix suites n'a pas été exécutée. Les autres travaux de durcissement restent dans [SEC-06](../../stories/SEC-06.md) (2 pts).
