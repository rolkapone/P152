# US-005 — Critères UX et design du Sprint 2

[Retour à la fiche US-005](../stories/US-005.md)

## Critères UX

- [x] **Critères UX testables (ux-designer, `docs/design/ux/stories/US-005.md` §7, UX-1 à UX-22 ; UX-23 → US-018)** :
  - UX-1 À 1366×768 : scène plein viewport, top bar 56 px, deux panneaux flottants (248 et 312 px, marges 12 px), aucune barre de défilement de page ; chaque panneau défile en interne.
  - UX-2 Le `role="status"` « Nothing to check yet » est visible en haut à droite, de 320 à 1920 px CSS, panneaux repliés ou non, tiroir ouvert ou non, dans tous les états de la scène ; jamais icône seule ni rogné.
  - UX-3 Exactement un `banner`, un `main`, deux `complementary` nommés ("Desk and objects", "Properties and alerts"), un `h1`, pas de saut de niveau ; `lang="en"` ; titre de page défini.
  - UX-4 Les deux skip links sont les deux premiers arrêts de Tab, invisibles hors focus, non masqués au focus ; "Skip to 3D view" focalise le viewport ; "Skip to alerts" ouvre le panneau droit s'il est replié et focalise le titre "Alerts".
  - UX-5 Ordre de Tab : Skip to 3D view, Skip to alerts, bascule gauche, onglet sélectionné, contenu de l'onglet, viewport, Reset view, Top, Front, (Got it, Hide tip), bascule droite ; aucun piège, aucun `tabindex` positif, focus visible ≥ 3:1 jamais masqué. (Undo/Redo absents, décision 29.)
  - UX-6 Chaque bascule : `aria-expanded`, `aria-controls`, nom constant, cible ≥ 40 px ; le focus reste sur la bascule ; contenu replié retiré de Tab et de l'arbre d'accessibilité ; le choix survit au rechargement en mode large.
  - UX-7 (reformulé le 2026-11-01, [fiche UX US-007](../../design/ux/stories/US-007.md) §8) : ouvrir ou replier un panneau ne déplace ni l'orientation ni la cible de la caméra ; le dock suit la zone libre entre les panneaux et n'est jamais recouvert par un volet ouvert.
  - UX-8 À 1366×768 panneaux ouverts, après chargement et après "Reset view"/"Top"/"Front", le bureau entier est visible dans la zone libre (758 px) avec une marge ≥ 24 px de chaque côté (exigence graphics-engineer).
  - UX-9 Sous 1024 px CSS (dont 1366×768 à 200 %) : tiroirs fermés au chargement, un seul ouvert à la fois, Échap ferme et renvoie le focus à la bascule, top bar et verdict jamais recouverts ; à 320 px pas de défilement horizontal, aucune commande coupée.
  - UX-10 `tablist`/`tab`/`tabpanel` ; "Desk" sélectionné au chargement ; flèches gauche/droite changent d'onglet ; onglet actif distinct autrement que par la couleur.
  - UX-11 Textes des états vides (Verdict, Properties, Alerts, Objects) conformes au §6 de l'UX, sans lien ni bouton mort.
  - UX-12 Aucun élément "File", "Help", "Alert settings", "Saved…" ni crayon d'édition dans le DOM ; **Undo/Redo absents du DOM** (décision PO 29, à la place de « présents désactivés » de l'UX d'origine).
  - UX-13 Shell visible pendant "Loading 3D scene…" (`role="progressbar"`), panneaux utilisables, CLS ≈ 0 sur la zone de scène.
  - UX-14 État `failed` : titre et corps exacts dans `role="alert"`, focus sur le titre, "Try again" relance l'initialisation ; le texte ne contient ni "browser", "device", "support" ni "WebGL" ; pas de barre de vue ni d'astuce ; aucune exception non gérée.
  - UX-15 "Reload page" absent au 1er échec, présent et fonctionnel dès le 2e échec consécutif, absent pour `unsupported` et `contextLost`.
  - UX-16 `unsupported` et `contextLost` gardent exactement les textes d'US-004 ; `failed` n'affiche jamais le texte `unsupported`.
  - UX-17 Tous les textes viennent de `src/locales/en/` ; aucun libellé ne contient "orbit", "pan", "mesh" ou "camera".
  - UX-18 Verre ≥ 86 % avec repli opaque sans flou (sans `backdrop-filter`, `prefers-reduced-transparency`, `.no-glass`) ; contrastes ≥ 4,5:1 texte et ≥ 3:1 icônes/contours, clair et sombre ; texte ≥ 14 px ; cibles ≥ 32 px ; thème par défaut = système.
  - UX-19 Sous `prefers-reduced-motion: reduce`, repli/ouverture instantanés et barre de chargement statique.
  - UX-20 Info-bulle des bascules immédiate au focus clavier, ~400 ms au survol, Échap la ferme sans quitter le focus.
  - UX-21 Barre de vue et astuce centrées dans la zone libre, jamais sous un panneau à 1366 px, comportement d'US-004 conservé.
  - UX-22 Focus dans un panneau ou la top bar : 0, 1, 2, flèches, + et - ne déplacent pas la caméra.

## Design v0.4

- [x] **Design v0.4 « Natif · Premium · Précis » (décision PO 32)** — références : `docs/design/ui/design-system.md` v0.4 (§12, §15, §16, §18 impact code), maquettes `US-004.html`, `US-005.html`, `US-006.html` :
  - Fenêtre macOS : barre d'outils unifiée, barre latérale (gauche) et inspecteur (droite) ; repli iPadOS puis iOS ; 4 matériaux translucides avec repli opaque (`.no-glass`, `prefers-reduced-transparency`, sans `backdrop-filter`) ; échelle typographique de type Apple en Inter ; icônes Lucide ; **ni SF Pro, ni SF Symbols, ni logo Apple**.
  - **Bascules des deux volets dans la barre d'outils** (écart UX validé) ; **UX-5 adapté** : l'ordre de Tab place la bascule droite **juste après** la bascule gauche (Skip to 3D view, Skip to alerts, bascule gauche, bascule droite, onglet sélectionné, contenu de l'onglet, viewport, Reset view, Top, Front, (Got it, Hide tip)).
  - **Restylage des écrans de US-004 selon §18** : barre de vue, astuce, états vide / chargement / erreur ; bouton principal en `--color-accent-solid` ; **coche à la place du contour 2 px** pour l'élément actif ; **zone libre de 806 px à 1366** (remplace 758 px dans UX-8/UX-21 et UX-1 : les largeurs des volets suivent §15). Tests E2E et marges de cadrage (≥ 24 px) à ajuster.
  - Contrastes AA vérifiés sur chaque matériau, clair et sombre ; contrôle design contre les maquettes v0.4. *(Mesuré : texte 4,5:1 et plus sur tous les matériaux ; icônes et contours 3:1 non mesurés, réserve QA.)*
  - La **Liquid Glass** n'est pas dans cette story (voir US-025).
