# SEC-04 — Garder ou retirer ses données

[Fiche](../../../stories/SEC-04.md) · [Maquette, Help → Privacy](../../ui/maquettes/sprint-8.html) · [Remplacement et restauration](US-018.md)

`Help [mention] [Privacy →]  →  Privacy [X] / stockage / export / remplacement / effacement / [Back to Help]`

## Parcours et contrôles

- **UX-1.** Depuis [Help](US-025.md), lire où reste le setup et comment le garder, le remplacer ou tout effacer, sans ouvrir de menu. Ouvrir Privacy sur place, contenu statique sans requête ni lecture du document. La page reste identique avec zéro ou dix objets, stockage bloqué, restauration suspendue ou 3D indisponible.
- **UX-2.** Remplacer le contenu de la fenêtre opaque. Focus au titre Privacy (`tabindex="-1"`), nom accessible du dialogue mis à jour. Tab et Maj+Tab bouclent sur Fermer et Back to Help. Les deux commandes et Échap reviennent au bouton Privacy de Help. Conserver les préférences et la progression du guide. Aucun second dialogue ni annonce live du texte.
- **UX-3.** Vérifier les quatre rubriques à 1024 px et à 200 %, police ≥ 14 px, défilement interne, cibles ≥ 32 px, contraste texte ≥ 4,5:1 dans les deux thèmes. Changement de contenu immédiat, y compris en mouvement réduit. Aucun bouton d’effacement simulé dans Privacy.
- **UX-4.** Tester sur un profil jetable. Exporter, puis File → New setup → Start new. Après écriture réussie, retrouver un Standard desk vide avec les réglages d’alerte par défaut. Undo reste possible dans l’onglet. Contrôler que les préférences et la copie illisible préexistante subsistent. Fermer tous les onglets du site puis supprimer ses données dans le navigateur. Les huit clés disparaissent, le fichier téléchargé reste sur disque.

## Stockage actuel, Sprint 8

| Clé localStorage | Effet observé dans le code |
|---|---|
| `p152:v1:setup:current` | Document courant. New setup lance un remplacement annulable puis une écriture, sans appeler `clear()`. |
| `p152:v1:setup:recovered` | Dernière valeur brute illisible, copiée avant écrasement du document illisible. Un prochain incident peut la remplacer. |
| `p152:v1:pref:welcomeSeen` | Accueil traité (`1`) après démarrage, fermeture ou import confirmé. L’étape du guide reste en mémoire seulement. |
| `p152:v1:pref:sceneTipDismissed` | Astuce de scène fermée. |
| `p152:v1:pref:sidebarCollapsed` | Volet gauche replié. |
| `p152:v1:pref:inspectorCollapsed` | Inspecteur replié. |
| `p152:v1:pref:theme` | Choix manuel `light` ou `dark`. System supprime la clé. |
| `p152:v1:pref:reduceTransparency` | Choix personnel de réduction (`1`). Le système peut imposer la réduction sans modifier la clé. |

Sources [FileControls](../../../../src/ui/studio/shell/FileControls.tsx), [saving](../../../../src/state/document/saving.ts), [localSetup](../../../../src/persistence/localSetup.ts), [localPreferences](../../../../src/persistence/preferences/localPreferences.ts). Échec de copie → original conservé. Conflit → sauvegarde suspendue. Export du document courant uniquement. Chaque changement de préférence ne modifie que sa propre clé. Le [script de démarrage](../../../../public/appearance.js) lit uniquement les deux clés d’affichage avant le premier rendu. Une valeur inconnue ou absente donne le réglage par défaut. En cas de refus du stockage, les choix restent en mémoire dans l’onglet. La clé de démonstration `s8preview` appartient uniquement à la maquette.

**Avant publication**, vérifier sur le site réel les requêtes, cookies et éventuelles mesures d’audience. Examiner les journaux techniques de l’hébergeur, données collectées, finalités, accès et durée de conservation. Adapter Privacy selon les faits avant diffusion. Le dépôt ne permet aucune conclusion sur ces journaux.

## Textes anglais sous `privacy`

| Clé | Texte |
|---|---|
| `title`, `back` | Privacy · Back to Help |
| `summary` | Deskfit saves your setup only in this browser. No account, cookies or tracking. |
| `shortActions` | Keep a copy or start fresh from the File menu. |
| `storedTitle` | What stays here |
| `stored` | Your desk, objects, alert settings and preferences stay in this browser. If saving fails or pauses, export before closing the tab. |
| `exportTitle` | Keep a copy |
| `export` | Choose File → Export setup (.json). To open that file later, choose File → Import setup. |
| `newTitle` | Start fresh |
| `new` | Choose File → New setup → Start new. Once saved, the empty desk replaces your current setup. You can undo this in the same tab. Preferences stay here. Only the latest unreadable setup is kept as a backup. |
| `eraseTitle` | Remove all local data |
| `erase` | Close all Deskfit tabs. In your browser settings, clear site data for this site. Delete exported files separately. |
