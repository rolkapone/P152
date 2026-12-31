# Exceptions de sécurité

Aucune exception en cours au 2026-12-31. Les correctifs de décembre sont consignés dans [ADR-OPS-08](../architecture/ADR-OPS-08.md#mise-à-jour-du-31-décembre-2026-avant-livraison).

| Id | Cible | Justification | Approbateur | Expire | Statut |
|---|---|---|---|---|---|
| CVE-2026-118764 / GHSA-g3hv-75wg-m249 | minimatch 3.1.5 et 10.2.6 (OSV #11, #12, medium) | DoS par motif de glob, dépendance de dev seule (lint ESLint 9 / typescript-eslint), motifs versionnés, absente du bundle ; correctif seulement en minimatch 11 (incompatible ESLint 9). Correction : montée ESLint 10 / typescript-eslint. | secdevops, accord PO 2026-10-31 | 2026-11-30 | **Clôturée le 2026-11-24** (SEC-09) |

**Clôture de GHSA-g3hv-75wg-m249 (SEC-09, 2026-11-24).** Montée ESLint 10 ([ADR-OPS-08](../architecture/ADR-OPS-08.md)) : minimatch 10.2.6 sort de l'arbre, remplacé par 11.0.9. `pnpm audit` : aucune vulnérabilité. OSV-Scanner 2.7.0 sur `pnpm-lock.yaml`, sans entrée `[[IgnoredVulns]]` : aucun avis ; le même scan sur le lockfile d'avant la montée signale 1 avis, pour minimatch 10.2.6 seulement.
Constat sur la cible : l'alerte code scanning #12 (OSV-Scanner, 2026-10-31) visait bien minimatch 3.1.5. L'avis a été révisé le 2026-11-04 : sa plage est depuis `>=7.0.0 <11.0.1`, et 3.1.5 n'est plus signalé ni par OSV ni par `pnpm audit`. Cette version reste dans l'arbre, par `eslint-plugin-jsx-a11y` seul.

Outil : `osv-scanner.toml` (`[[IgnoredVulns]]` avec `ignoreUntil`, seule façon de faire accepter l'avis par le job OSV). Aucune entrée à ce jour.
