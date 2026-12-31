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

La [revue de sécurité](../security/scans/SEC-06a.md) complète ces vérifications. La revue locale n’a pas provoqué d’échec hebdomadaire pour envoyer une notification réelle.

## Preuve du blocage sur GitHub

L’équipe a fermé la [PR de test #46 « DO NOT MERGE »](https://github.com/rolkapone/P152/pull/46) sans la fusionner. Dans les deux jobs, la garde a accepté le rapport original déjà transmis à GitHub. Elle a ensuite détecté une unique alerte synthétique de score 7,0 sur une copie temporaire et renvoyé le code 1. Code Scanning a reçu zéro résultat pour chacun des deux langages.

| Contrôle | Verdict observé |
|---|---|
| [JavaScript et TypeScript](https://github.com/rolkapone/P152/actions/runs/53037304800/job/164228019596) et [Actions](https://github.com/rolkapone/P152/actions/runs/53037304800/job/164228019694) | Échec attendu de la garde dans les deux cellules |
| [security](https://github.com/rolkapone/P152/actions/runs/53037304800/job/164228480718) et [ci-ok](https://github.com/rolkapone/P152/actions/runs/53037304800/job/164236787347) | Échec attendu des deux contrôles agrégés |
| [Semgrep](https://github.com/rolkapone/P152/actions/runs/53037304800/job/164228019634) | Neuf cas validés, 36 détections attendues et envoi SARIF réussi depuis le conteneur |
| [zizmor](https://github.com/rolkapone/P152/actions/runs/53037304800/job/164228019650) | Empreinte vérifiée et contrôle en ligne réussi |
| [Playwright](https://github.com/rolkapone/P152/actions/runs/53037304800/job/164228297767) | 122 tests réussis |

Les dix autres jobs du [workflow de test](https://github.com/rolkapone/P152/actions/runs/53037304800) ont réussi, y compris Semgrep, zizmor et Playwright. La simulation reste limitée à la branche de test.
