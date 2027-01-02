# ADR-3D-08 — Performance du rendu et qualité adaptative

> [Index](index.md) · [US-022](../stories/US-022.md) · [CI Playwright](ADR-OPS-05.md)

## Décision pour le MVP

Deskfit vise 60 images/s sur ordinateur de milieu de gamme, à partir de 1366 × 768 ([décision 68](../decisions.md)). La scène de référence comprend un bureau et 20 objets.

| Indicateur | Objectif | Contrôle |
|---|---|---|
| Appels de dessin et triangles | ≤ 150 et ≤ 300 000 | Pire image, passe d’ombres comprise |
| Débit de rendu | ≥ 60 images/s sur GPU | Orbite locale avec `E2E_GPU=1` |
| Glisser et recalcul des alertes | ≤ 16 ms par image, alertes < 100 ms (cible < 5 ms) | À distinguer du débit en orbite |
| Textures GPU | ≤ 128 Mo | Cible, la sonde compte les textures sans mesurer les octets |
| JavaScript compressé | index ≤ 215 kB, SceneCanvas ≤ 310 kB | [ADR-APP-11](ADR-APP-11.md), `pnpm check:bundle` |

La scène est chargée à la demande. Avec `frameloop="demand"`, seuls les changements de données, de caméra ou d’animation demandent une image. Les occurrences identiques partagent les maillages instanciés. Une lumière directionnelle projette les ombres VSM. Leur recalcul est explicite (`autoUpdate = false`). Le studio conserve ses ombres de contact.

## Adaptation silencieuse

- Au démarrage, `initialQualityTier` lit la classe d’appareil et les valeurs de `studio.json`. Sur ordinateur, le DPR (rapport pixels physiques / pixels CSS) est plafonné à 2, la carte d’ombres mesure 2048 × 2048.
- Dans `SceneCanvas`, `useAdaptiveQuality` suit les changements de pose de caméra et les déplacements effectifs pendant le glisser. Un clic maintenu ou une simple invalidation ne suffit pas. Le contrôle d’inactivité observe le rafraîchissement du navigateur sans demander de rendu.
- La fonction pure `sampleQuality` reçoit les horodatages et compte les intervalles dans des fenêtres d’au moins 500 ms. Après 2 s consécutives de fenêtres sous 45 images/s, le DPR passe à 75 % du rapport courant borné entre 1 et le plafond du profil. Le zoom et le changement d’écran actualisent cette valeur via la requête média de résolution, le redimensionnement ou, sans notification, au prochain rendu demandé. Après une nouvelle période complète, la lumière passe au réglage bas (512 × 512, 8 échantillons). Le contexte WebGL et son anticrénelage sont conservés.
- Une fenêtre à 45 images/s ou plus coupe la série. Même effet si la scène est indisponible, la visibilité change, le mouvement cesse, un rafraîchissement passe sans rendu ou la fenêtre, le canevas ou sa densité changent. Les images espacées de 500 ms comptent en mouvement continu à 2 images/s. Une horloge non croissante ou un trou d’au moins une seconde réinitialise la mesure pour écarter veille et débogage. Cette borne exclut les cadences continues à 1 image/s ou moins.
- Le niveau ne remonte pas pendant la vie de la page, même si le contexte est recréé. Aucune écriture dans le document, l’historique ou le stockage. Seul le build E2E peut simuler 2 images/s. Le test compare le groupe SVG complet des alertes et les matrices de caméra à chaque palier, après retour à la même pose.

## Mesure et preuves

`tests/e2e/perf-reference.spec.ts` utilise le modèle `twenty` de la sonde, quatre groupes de cinq objets sur un plateau de 2400 × 1000 mm. L’orbite garde le DPR à 1 et les ombres à 2048 pour toutes les mesures. Une image initiale sert de repère. Une lecture WebGL d’un pixel par image inclut la fin du travail GPU et le coût de synchronisation. La médiane de trois échantillons résiste à un pic isolé.

- Sur GPU local, trois séries de 60 intervalles, sans limitation par la fréquence de l’écran pour ce seul test. Le résultat mesure le débit de rendu, pas les images affichées par le moniteur. Un moteur logiciel invalide la mesure GPU.
- Sur SwiftShader, trois séries de cinq intervalles et un plancher de 1 image/s. Une seconde par image sur la majorité des séries indique un ralentissement sévère. Ce seuil laisse une marge à la contention des deux workers CPU. Il ne valide ni le confort ni le budget GPU. À confronter aux premiers relevés du conteneur.
- `E2E_MIN_FPS` accepte un nombre positif fini, également configurable par variable de dépôt en CI. `fps-20.json` contient le moteur, le seuil, les trois séries et leur médiane avant assertion. Chaque série exige un déplacement non nul de la caméra dans le repère de la scène. Les PNG et le JSON sont inclus dans `test-results`, archivé 14 jours par lot.
- Après `pnpm build:e2e`, exécuter `pnpm test:e2e --project=chromium-1366 perf-reference.spec.ts`. Firefox est limité à `reference.spec.ts`. En CI Linux, la commande complète passe par `xvfb-run -a` pour fournir un affichage virtuel à Firefox.
- Pour reproduire le contrôle négatif en second onglet, définir `E2E_PROVOKE_CSP=1` uniquement pour `pnpm test:e2e --project=chromium-1366 -g "negative control"`. Pour le préchauffage, utiliser `E2E_PROVOKE_CSP=warmup` avec `pnpm test:e2e --project=chromium-1366 csp.spec.ts`. Le même contrôle doit relever l’erreur console et l’événement puis échouer dans chaque cas.
