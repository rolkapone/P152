SEC-06a — VERDICT: APPROVE

Revue du 31 décembre 2026 sur `feature/SEC-06a-ci-guards`, voie renforcée.

## Résultats

Aucun point bloquant sur les quatre tâches. Le reviewer a vérifié les identités Git et `git diff --check`. Les 761 tests de 51 fichiers passent avec `pnpm check`. Les bundles compressés pèsent 184,7 et 269,1 kB pour des plafonds de 195 et 295 kB.

## Critères vérifiés localement

- [x] La [garde CodeQL](../../scripts/check-codeql.mjs) refuse les rapports incomplets et les scores non valides. Les rapports réels des deux langages passent. Une alerte simulée à 7,8 en JavaScript et une autre à 9 en Actions déclenchent chacune le code de sortie 1. Le [workflow](../../.github/workflows/ci.yml) exige la réussite des deux analyses pour `ci-ok`.
- [x] Le [test hebdomadaire](../../.github/workflows/security-scheduled.yml) consigne sa graine avant de lancer les tests. Les 11 tests ciblés passent avec `FC_SEED=4294967295`. Seul le traitement d’une erreur sur `main` peut créer une issue et ce traitement n’exécute aucun fichier du dépôt.
- [x] Les [neuf cas Semgrep](../../scripts/check-semgrep-paths.py) produisent les 36 détections attendues. La CI vérifie l’empreinte de zizmor avant extraction.
- [x] Le [protocole de stabilité](../qa/ci-e2e-runner.md) documente la décision 44. La revue a vérifié la sélection de l’image, sans exécuter les dix suites.

## Contrôles distincts

La [revue de sécurité](../security/scans/SEC-06a.md) complète ces vérifications. Le test négatif sur une PR isolée, l’envoi SARIF et l’exécution en ligne de zizmor relèvent des contrôles GitHub. La revue locale n’a pas provoqué d’échec hebdomadaire pour envoyer une notification réelle.
