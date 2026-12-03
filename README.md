# 30 Days - 30 Projects Challenge

**Edition ingénieur** — Data Engineering · Machine Learning · Deep Learning ·
GenAI · MLOps.

Objectif : livrer **un projet avancé, testé et documenté chaque jour** pendant
30 jours (03/12/2026 → 01/01/2027), avec baseline, métriques, schéma
d'architecture et limites assumées — un portfolio solide pour le PFE 2027.

**Progression : 1 / 30**

## Règles

1. Un projet terminé chaque jour (MVP fonctionnel, périmètre maîtrisé).
2. 3 à 5 h de travail par jour.
3. Toujours comparer à une baseline et chiffrer les résultats.
4. Reproductibilité : environnement figé + commande unique.
5. Code propre et organisé, avec tests.
6. README complet (11 sections) + schéma d'architecture.
7. Expliquer compromis, limites et pistes d'amélioration.

## Suivi des projets

### Semaine 1 — Data Engineering avancé

| Jour | Projet | Statut | Lien |
|-----:|--------|:------:|------|
| 1 | ELT moderne + modélisation dimensionnelle (dbt, DuckDB) | [x] | [Day-01](Day-01-ELT-dbt/) |
| 2 | Streaming temps réel (Kafka + Spark) | [ ] | — |
| 3 | Change Data Capture (Debezium) | [ ] | — |
| 4 | Lakehouse (Delta Lake / Iceberg) | [ ] | — |
| 5 | Orchestration avancée (Airflow / Dagster) | [ ] | — |
| 6 | Qualité & observabilité des données | [ ] | — |
| 7 | Feature Store (Feast) | [ ] | — |

### Semaine 2 — Machine Learning avancé

| Jour | Projet | Statut |
|-----:|--------|:------:|
| 8 | Boosting & validation rigoureuse | [ ] |
| 9 | Fraude à déséquilibre extrême | [ ] |
| 10 | Prévision de séries temporelles | [ ] |
| 11 | Détection d'intrusion réseau | [ ] |
| 12 | Inférence causale & uplift | [ ] |
| 13 | Graph ML (GNN) | [ ] |
| 14 | Recommandation deep two-tower | [ ] |

### Semaine 3 — Deep Learning avancé

| Jour | Projet | Statut |
|-----:|--------|:------:|
| 15 | Vision par transfert (ViT / ConvNeXt) | [ ] |
| 16 | Détection d'objets custom (YOLO) | [ ] |
| 17 | Fine-tuning LoRA / QLoRA | [ ] |
| 18 | Modèles de diffusion | [ ] |
| 19 | Robustesse adversariale | [ ] |
| 20 | Optimisation de modèles | [ ] |
| 21 | XAI & équité | [ ] |

### Semaine 4 — GenAI & LLM avancé

| Jour | Projet | Statut |
|-----:|--------|:------:|
| 22 | RAG avancé | [ ] |
| 23 | Agentic RAG | [ ] |
| 24 | Text-to-SQL fiable | [ ] |
| 25 | Multi-agents & MCP | [ ] |
| 26 | Évaluation & sécurité LLM | [ ] |
| 27 | Inférence LLM locale optimisée | [ ] |

### Semaine 5 — MLOps, Déploiement & Cloud

| Jour | Projet | Statut |
|-----:|--------|:------:|
| 28 | Serving haute performance | [ ] |
| 29 | Pipeline MLOps avec drift | [ ] |
| 30 | Capstone : plateforme IA de bout en bout | [ ] |

## Structure du dépôt

```
30-Days-30-Projects/
|-- Day-01-ELT-dbt/        # Projet 1 (dbt + DuckDB)
|-- Day-02-.../            # à venir
|-- templates/             # modèles réutilisables pour les prochains jours
|-- .github/workflows/     # CI par projet
`-- README.md
```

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
