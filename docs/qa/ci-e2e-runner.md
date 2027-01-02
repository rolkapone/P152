# E2E sur le runner GitHub

## Protocole de stabilité du Sprint 3

Selon la [décision 44](../decisions.md) et [SEC-06](../stories/SEC-06.md), la référence exige **10 suites complètes consécutives sans échec ni nouvel essai**. Depuis la racine du dépôt sous PowerShell 7.4 ou plus récent, vérifier les ressources disponibles puis exécuter le commit courant dans l’image épinglée de la CI. Le conteneur utilise 4 CPU et 8 Go de mémoire. Le serveur de prévisualisation applique la CSP de production.

```powershell
$image = (Select-String -Path .github/workflows/ci.yml -Pattern 'image: (mcr\.microsoft\.com/playwright:\S+@sha256:[a-f0-9]{64})').Matches.Groups[1].Value
if (-not $image) { throw 'Image Playwright introuvable' }
git archive --format=tar HEAD | docker run --rm -i --cpus=4 --memory=8g --shm-size=1g -e CI=1 -w /project $image bash -ec '
  tar -xf -
  corepack enable
  pnpm install --frozen-lockfile
  pnpm build:e2e
  for i in {1..10}; do echo "Suite $i/10"; xvfb-run -a pnpm test:e2e; done
'
if ($LASTEXITCODE) { throw 'Campagne CI interrompue' }
```

Si le réseau utilise une autorité TLS locale déjà approuvée, monter uniquement son certificat public PEM dans le conteneur. Ajouter `-v "${pem}:/tmp/ca.pem:ro" -e NODE_EXTRA_CA_CERTS=/tmp/ca.pem` avant `-w`, avec le chemin absolu dans `$pem`. Conserver la vérification TLS.

Le **stress local informatif** se fait séparément avec une charge de fond limitée à 50 % des threads logiques et quatre workers Playwright. Après `pnpm build:e2e`, exécuter `1..10 | ForEach-Object { pnpm test:e2e --workers=4; if ($LASTEXITCODE) { throw "Échec de la suite $_" } }`. Relever chaque échec d’assertion ou d’attente et distinguer un manque de ressources.

Après suppression de la charge, contrôler la conception avec `pnpm test:e2e --repeat-each=10` et vérifier que `git grep -n waitForTimeout -- tests/e2e` ne renvoie aucune ligne. Consigner les résultats des trois contrôles séparément. Les observations historiques ci-dessous ne certifient pas ce protocole.

## Diagnostic du run 39491128249
Premier run CI : 8 échecs sur 44, tous `Test timeout of 30000ms exceeded` (UX-5, UX-11 Got it, UX-12 dans les 2 projets ; UX-8 en 1920), aucune assertion en échec (l'erreur `locator.click: Target ... closed` d'UX-5 est la conséquence du timeout). Sur le runner (2 vCPU, SwiftShader), un chargement de la scène prend environ 15 s (4-5 s en local) : un test qui charge deux fois (UX-11 avec rechargement, UX-12 clair puis sombre, UX-14) ou enchaîne des actions dépasse 30 s. Cause confirmée : budget de temps inadapté, pas un défaut applicatif.

## Second défaut, trouvé en reproduisant en conteneur limité
UX-8 échouait par intermittence (2 runs sur 5) avec `clock.pauseAt: Cannot fast-forward to the past` : le test lisait `Date.now()` puis appelait `pauseAt(now + 1 s)` ; sous charge, plus d'1 s s'écoule entre les deux. C'est un test instable (bug du test), corrigé par une marge de 60 s (`pauseAt` avance instantanément, la marge ne coûte rien) dans un helper `pauseClock` utilisé aussi par UX-4.

## Changements
- `playwright.config.ts` : en CI uniquement, `timeout` 90 s (30 s en local) et `expect.timeout` 15 s (5 s en local). Workers inchangés (2 en CI, adapté aux 2 vCPU). `retries: 0` conservé, aucune assertion assouplie.
- `tests/e2e/scene-ui.spec.ts` : UX-12 découpé en deux tests (clair, sombre), UX-14 en deux tests (1366x768, 683x384) ; helper `pauseClock`.
- Config locale inchangée.

## Résultats (image Playwright épinglée de ci.yml, `--cpus=2 --memory=7g --ipc=host`, `CI=1`, build:e2e dans le conteneur)
Suite complète, 48 tests (44 + 4 issus du découpage), 0 retry :
| Run | Résultat | Durée de `pnpm test:e2e` |
|---|---|---|
| Avant correction du helper (timeouts seuls) | 48/48 puis 47/48 (UX-8 pauseAt) | 6,2 min / 5,8 min |
| 1 | 48/48 | 6,1 min |
| 2 | 48/48 | 6,2 min |
| 3 | 48/48 | 6,2 min |

Le plus long test : environ 30 s ; marge de plus de 3x sur le timeout de 90 s. Durée estimée du job e2e sur le runner : environ 7 min en plus de l'installation et du build (limite du job : 20 min).

## PR #18 : fuite (desk.spec.ts:95) en timeout sur le runner, cycle 1
- Diagnostic (artefact du run 41214107417) : page vivante, aucun plantage ni perte de contexte WebGL ; le snapshot montre l'UI intacte, le `toBeChecked` en échec est la conséquence du timeout de 90 s.
- Cause : le test enchaînait 17 changements de bureau (1 + 7 x 2 + 2 + 1), chacun reconstruisant la scène en SwiftShader (plusieurs secondes sur 2 vCPU) ; en 1920 sous charge, le total dépassait 90 s. Test trop long, pas un défaut applicatif.
- Correction : 5 changements (standard, compact, gaming, corner large, retour à standard). Assertion inchangée (`memory()` identique au départ) ; 3 bureaux distincts de tailles différentes suffisent à révéler une géométrie ou texture non libérée. Pas de `retries`, pas d'augmentation de timeout.
- Vérification (image épinglée, `--cpus=2 --memory=7g --ipc=host`, `CI=1`) : `desk.spec.ts --repeat-each=5` 60/60 ; suite complète 122/122 en 17,0 min.
- Réserve : 17 min de tests pour une limite de job de 30 min ; surveiller la marge si la suite grossit (à répartir en shards).
- 2e échec du run 41219672393 (autre test) : `shell.spec.ts:104` (UX-6, 1920) `toBeHidden` du panneau resté « visible » 15 s alors que `data-open="false"`. Cause : le test agissait pendant la construction de la scène ; sans frame, la transition de `visibility` (retardée) ne se termine pas. Correction : `waitForScene` avant le clic et après le rechargement. Vérifié : `shell.spec.ts --repeat-each=5` 150/150 ; suite complète 122/122 (17,8 min).

## Sprint 7 : huit lots et rendu local sur la carte graphique
- Mesure sur la PR #80 : 969, 878 et 684 s pour les trois lots, contre 74 s au plus pour les autres jobs. Le découpage passe de trois à huit lots, sans retirer de test ni changer de délai.
- En local, `E2E_GPU=1` rend la scène sur la carte graphique et `E2E_PORT` donne un port par dossier de travail. Sans port distinct, `reuseExistingServer` testerait le build d’un autre dossier. La CI reste la référence, en rendu logiciel.
