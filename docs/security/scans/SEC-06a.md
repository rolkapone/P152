SEC-06a — VERDICT: PASS

Revue renforcée locale du 31 décembre 2026. Périmètre des quatre commits techniques et documentaires de `feature/SEC-06a-ci-guards` comparés à `main`. Aucun changement applicatif, de dépendance npm ou d’en-tête.

## Constats

| Sévérité | Source | Emplacement | Problème | Correction | Confiance |
|---|---|---|---|---|---|
| INFO | Semgrep | `src/render/scene/PerfProbe.tsx:2,54,154,183` | Quatre références à la sonde de test | Aucune. L’import est réservé au build E2E dans `SceneCanvas.tsx:18`. Le build de production local ne contient ni la sonde ni les symboles de test. | haute |

## Entrées non fiables et droits

- **SARIF, oui.** `scripts/check-codeql.mjs:18–125` résout les règles dans leur composant, refuse les références ambiguës et traite un rapport manquant ou illisible comme une erreur. Seuil de sécurité à 7,0 inclus, indépendant du niveau SARIF. Seuls les résultats marqués `baselineState: absent` ou portant une suppression acceptée sont écartés. Le script ne recopie aucun contenu brut dans le journal.
- **Portée du contrôle, oui.** `.github/workflows/ci.yml:145–155,429–431` vérifie le rapport produit pour chaque langage. La sortie `sarif-output` de la version épinglée désigne bien un répertoire. `ci-ok` exige le succès de la matrice et de l’agrégateur de sécurité. Le script traite les résultats du rapport et ne consulte pas l’état des alertes dans l’interface GitHub.
- **Tests négatifs, oui.** La [revue](../../reviews/SEC-06a.md) couvre les deux langages, les alertes simulées, les rapports invalides et le seuil. Le script est versionné dans le dépôt et doit lui-même être relu lors d’une modification.
- **Permissions, oui.** `.github/workflows/security-scheduled.yml:9–45` sépare l’exécution du fuzz en lecture seule et la création d’issue après échec sur `main`. Le second job ne lit ni le dépôt ni la sortie du test et dispose uniquement de `issues: write`. Graine sur 32 bits consignée dans le résumé. La graine par défaut des PR reste fixe.
- **Chaîne d’approvisionnement, oui.** Actions épinglées, aucun nouveau déclencheur privilégié. L’empreinte SHA-256 de l’archive zizmor 1.31.1 téléchargée concorde avec celle de la [version officielle](https://github.com/zizmorcore/zizmor/releases/tag/v1.31.1) et du workflow. Exécution isolée hors ligne sur les deux workflows, aucune alerte High ou supérieure.

## Scans exécutés

- Dans l’image Semgrep 1.181.0 épinglée, `scripts/check-semgrep-paths.py` confirme les 36 détections attendues sur neuf cas. Le test vérifie les inclusions, exclusions et chemins imbriqués.
- Sur l’archive Git du code, des tests, scripts, règles et workflows, scan de la racine avec les règles locales, hors fixtures et build. 144 fichiers analysés, aucune erreur d’analyse ni détection ERROR. Seuls les quatre avertissements ci-dessus apparaissent.
- Gitleaks 8.30.0 sur les quatre commits techniques et documentaires, aucun secret. Identités Git conformes, aucun fichier privé. `pnpm audit` ne signale aucun avis et `check-licenses.mjs` ne remonte aucune licence de production à refuser ou à revoir.

## À démontrer sur GitHub

La PR jetable « DO NOT MERGE » doit échouer à cause d’une alerte simulée puis être fermée sans fusion. Vérifier ensuite les deux analyses réelles, les packs Semgrep distants, l’envoi SARIF, zizmor en ligne et `ci-ok` sur la PR de livraison. L’exécution planifiée et l’émission effective d’une notification d’échec n’ont pas été observées localement.
