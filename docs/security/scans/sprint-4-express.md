Sprint 4 — lot EXPRESS — VERDICT: PASS

Contrôle du 1er janvier 2027 sur les trois PR documentaires fusionnées et les deux commits locaux de clôture de `docs/sprint-4-review`. Aucun secret ni constat HIGH ou CRITICAL ouvert dans ce lot.

| Sévérité | Source | Emplacement | Problème | Correction ou décision | Confiance |
|---|---|---|---|---|---|
| INFO | CodeQL et revue | [Maquette US-010](../../design/ui/maquettes/US-010.html#L268), lignes 268–270 | La sélection des panneaux relisait un attribut du DOM. | Correction confirmée avec deux références statiques. Le contrôle GitHub est revenu à zéro. | Haute |
| INFO | Semgrep complémentaire | `docs/design/ui/maquettes/US-010.html:265,283,313,318,330,342,355,424` | Huit affectations à `innerHTML` dans le script extrait de la maquette. | Les fragments HTML et SVG proviennent de valeurs locales maîtrisées. Ne pas réutiliser ce procédé avec des entrées externes. | Haute |

## Périmètre et exécutions GitHub

Les 14 jobs de chacune des trois dernières exécutions de PR ont réussi, dont `security` et `ci-ok`. Les journaux du job E2E confirment que le filtre documentaire a sauté l’étape Playwright dans les trois cas.

| PR et CI | Relecture |
|---|---|
| [#51](https://github.com/rolkapone/P152/actions/runs/53064395746) | Planning, fiches, aperçu 3D local, maquette des cinq ajouts et index des maquettes |
| [#53](https://github.com/rolkapone/P152/actions/runs/53077112354) | Suivi d’US-008, dette, préparation d’US-010 |
| [#55](https://github.com/rolkapone/P152/actions/runs/53156974286) | Suivi d’US-010, dette et historique des PR de maintenance |
| Clôture locale | Revue, rétro, ordre du backlog, bilan des outils, archivage des trois fiches et mise à jour des renvois |

Les contrôles applicatifs sont consignés séparément pour [US-008, #52](US-008.md), [US-010, #54](US-010.md) et les cinq familles de [SEC-13, #56 à #60](../../archive/stories/SEC-13.md#livraison-par-famille).

## Entrées non fiables et maquettes

- **Correction CodeQL, oui.** Sur #51, la garde JavaScript/TypeScript indique [un constat élevé ou critique avant correction](https://github.com/rolkapone/P152/actions/runs/53063825627/job/164314952876) puis [zéro après correction](https://github.com/rolkapone/P152/actions/runs/53064395746/job/164316790942). Seule la sélection des deux panneaux a changé entre ces versions. La maquette et l’aperçu restent identiques aux versions fusionnées.
- **Paramètres d’URL bornés, oui.** La maquette US-010 compare le thème, le panneau et l’état à des choix prédéfinis (lignes 263, 291–296). Les noms, descriptions, messages et icônes proviennent de tables locales. Le placement et le dessin utilisent des nombres internes. La liste s’arrête à 50 objets.
- **Analyse complémentaire, oui.** Le [passage bloquant Semgrep de #51](https://github.com/rolkapone/P152/actions/runs/53064395746/job/164316790787) ne signale rien sur 153 fichiers. En extrayant séparément les trois scripts des deux pages HTML, Semgrep 1.181.0 hors réseau applique trois règles JavaScript et relève les huit écritures de HTML brut de la maquette (règle `p152-dom-html-sink`, niveau ERROR). Leur examen ne révèle aucun chemin depuis une valeur brute de l’URL. Aucun changement de règle ni dérogation.
- **Essai local, oui.** Sous jsdom, les 12 états prévus et un état inconnu passent 26 vérifications de bascule entre onglets. Aucune des valeurs témoins inconnues de thème, panneau ou état ne se retrouve dans les 180 affectations HTML observées. Les notices Lucide et Feather figurent aux lignes 458–496.
- **Nouvelle origine distante, non.** L’[aperçu 3D](../../design/3d/apercu-objets/index.html) importe Three.js et ses modules locaux, puis lit huit fichiers JSON du catalogue fixés par le code (lignes 38–42, 70–84). Les paramètres sélectionnent une vue existante, un thème ou l’affichage réduit (lignes 75, 446, 482). Police Inter et licence locales. Le [serveur de démonstration](../../design/3d/US-008.md) écoute sur l’adresse de boucle locale.

## Secrets, identités et non-régression

- Gitleaks 8.30.0 hors réseau n’a détecté aucune fuite sur les 38 commits hors fusion depuis #50, clôture locale incluse, ni dans `docs/`. Auteurs et committers de ces 38 commits conformes à l’identité noreply locale, sans coautorat. Les dix commits de fusion portent l’identité noreply du compte et celle du service GitHub.
- Les quatre diffs et leurs commits intermédiaires ne touchent que des fichiers Markdown ou HTML ordinaires sous `docs/`. Aucun fichier privé, chemin personnel ni adresse non autorisée. Les 117 références locales contrôlées dans les ajouts de clôture ont une cible versionnée. Dans le scan TypeScript, seul le lien vers la fiche archivée a changé.
- Aucun changement applicatif, de dépendance, de verrou, de stockage, de CSP ou de workflow. Les dix fichiers du build local existant ne contiennent ni maquette ni sonde E2E. Les en-têtes correspondent à `renderHeadersFile()` sans `unsafe-inline` ni `unsafe-eval`. Les audits du verrou final et les licences figurent dans le [scan de #60](SEC-13-lint-staged.md).

**Limites.** La simulation jsdom ne mesure ni le rendu ni le GPU. Aucun build, `pnpm check` ou Playwright relancé pour ce lot documentaire. Les exécutions citées concernent les PR avant fusion. La CI post-fusion et celle de la clôture locale sont suivies séparément.
