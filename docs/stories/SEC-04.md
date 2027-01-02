# SEC-04 — Mention « vos données restent dans ce navigateur »  [UI] [Should | 1 pt]

> Statut : **TODO** · Voie : à attribuer au planning (`socle:scrum-master`) · 1 pts · Should · Epic A — Fondations techniques. Index : [backlog](../backlog.md).

En tant qu'utilisateur, je veux savoir où sont stockées mes données afin de décider en confiance.
Critères d'acceptation :
- [x] L'aide (Help, W10) indique en anglais que le setup est stocké uniquement dans ce navigateur, sans compte, cookie ni pistage, et comment l'exporter ou l'effacer ("New setup").
- [x] Une page « Privacy » statique est accessible depuis l'aide avant toute publication ; texte ≥ 14 px, contrastes AA.
Notes techniques / dépendances : developer, textes ux-designer. Dépend de US-025.

Preuves locales — [parcours Chromium et axe](../../tests/e2e/help.spec.ts) et [tests du dialogue](../../src/ui/studio/shell/HelpButton.test.tsx). L’effacement a été vérifié sur un profil jetable. Les contrôles de l’hébergeur restent à faire [avant publication](../design/ux/stories/SEC-04.md).
