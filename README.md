## Projet 1 — en un coup d'œil

Pipeline ELT moderne : CSV bruts → staging → **schéma en étoile** (2 faits,
4 dimensions) avec dbt + DuckDB.

- **94 / 94 tests** passent, build en ~4 s.
- 3 requêtes analytiques (revenu mensuel, top catégories, segmentation RFM).
- Documentation + lineage via `dbt docs`.

Détails : [`Day-01-ELT-dbt/README.md`](Day-01-ELT-dbt/README.md).

## Comment lancer un projet

Chaque dossier projet est autonome (README de 11 sections + commande unique).
Voir `Day-01-ELT-dbt/README.md` → section *How to Run*.
