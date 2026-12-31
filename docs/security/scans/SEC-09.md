SEC-09 — VERDICT: PASS

Revue renforcée du 31 décembre 2026 après un cycle de correction. Périmètre du contrôle local : changements de `feature/SEC-09-eslint-10-livraison` par rapport à `main`.

## Résultats

| Sévérité initiale | Source | Emplacement | Problème | Correction vérifiée | Confiance |
|---|---|---|---|---|---|
| CRITICAL et HIGH | OSV et pnpm | `pnpm-lock.yaml` | 2 critiques et 8 élevées sur le premier verrou | `cross-spawn` 7.1.1, Vite 7.3.8, `parse5` 8.1.1, `ws` 8.23.4 | haute |
| MEDIUM et LOW | OSV et pnpm | `pnpm-lock.yaml` | 6 modérées et 3 faibles | `minimatch` 11.0.25, `@isaacs/nonrecursive-glob-match` 1.1.13, `semver` 6.3.2 et 7.8.6 | haute |

- Sur le verrou corrigé, `pnpm audit` rend zéro à tous les niveaux. OSV-Scanner 2.7.0 a examiné 525 paquets sans dérogation et ne signale aucun avis. Les deux commandes sortent avec le code 0. [Exception antérieure clôturée](../exceptions.md).
- TLS vérifié avec les autorités système pour pnpm. Le conteneur OSV a reçu en lecture seule le certificat public de l’autorité locale déjà approuvée par Windows, uniquement pendant le contrôle. Aucun réglage persistant.
- Pour les 43 résolutions ajoutées au verrou, le registre officiel npm confirme les 43 intégrités SHA-512 et les signatures associées vérifiées avec ses clés publiques. Versions publiées depuis plus de 72 h, aucune archive hors registre ni script `preinstall`, `install` ou `postinstall` déclaré. Aucun ajout à `onlyBuiltDependencies`.
- Licences des 43 résolutions autorisées en CI (MIT, Apache-2.0, BlueOak-1.0.0, BSD-2-Clause, ISC). `pnpm licenses list --prod --json` puis `scripts/check-licenses.mjs` donnent zéro refus et zéro licence à revoir.
- Gitleaks 8.30.0 sur les trois commits de livraison contrôlés avant ce rapport ne trouve aucun secret. Identités auteur et committer conformes à l’adresse noreply du dépôt. Aucun fichier privé dans le diff.
- Semgrep 1.181.0 avec les règles locales, hors ligne, ne relève aucun problème sur les trois fichiers JS/TS modifiés (8 règles). Le traitement des avertissements d’ancrage des chemins relève de SEC-06a.

## Entrées non fiables

- **Point d’entrée et validations, oui.** `src/core/io/parseSetup.ts:222` borne les octets avant lecture JSON. Les contrôles de profondeur, clés interdites, version, nombre d’objets et schéma Zod restent en place à partir de la ligne 183. Les références du catalogue validées aux lignes 89 et 139 sont transmises à la normalisation à la ligne 216, sans seconde recherche ni valeur de repli pour une entrée inconnue.
- **Injection et erreurs, oui.** Aucun nouveau chemin d’exécution dynamique ou d’accès au stockage. Les refus renvoient toujours une clé et un chemin structuré, sans recopier la valeur rejetée. Aucun changement de CSP, d’origine réseau ou d’en-tête.
- **Outillage, oui.** Versions exactes dans `package.json:52–76`. L’avertissement de compatibilité de `jsx-a11y` reste visible. Les cas négatifs de `tests/unit/lint-rules.test.ts:402` exercent réellement les règles sur du code fautif. [Revue des tests et du parseur](../../reviews/SEC-09.md).

## Non vérifié localement

Les contrôles hébergés dont CodeQL, Dependency Review, les règles distantes de Semgrep et le contrôle de l’historique complet par la CI restent à valider sur la PR. Le verdict local ne dispense d’aucun de ces contrôles.
