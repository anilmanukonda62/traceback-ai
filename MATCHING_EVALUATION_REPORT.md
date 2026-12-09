# MATCHING_EVALUATION_REPORT.md — TRACEBACK AI

**Script:** `npm run eval:matching --workspace=server` (`server/src/scripts/evalMatching.ts`)  
**Evaluation Mode:** Deterministic 5-factor Hybrid Matching Engine + Contradiction Gate (`useGeminiRefinement: false`, match threshold `>= 55` and `!hasCriticalContradiction`)  
**Dataset Nature:** **Synthetic labelled benchmark (9 pairs)** — kept strictly distinct from real-world production evaluation.

---

## 1. Scenario Coverage & Per-Case Results

| Case ID | Scenario Category | Expected | Predicted | Score | Contradiction Flag | Confidence |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| `M1_sony_earbuds_exact` | Genuine match | `true` | `true` | `79%` | `false` | `HIGH` |
| `M2_leather_wallet_delayed_report` | Different reporting times (+72h) | `true` | `true` | `79%` | `false` | `HIGH` |
| `M3_blue_hydroflask_missing_attributes` | Missing GPS attributes | `true` | `true` | `78%` | `false` | `HIGH` |
| `M4_rayban_glasses_low_quality_photo` | Low-quality / dark blurry photo | `true` | `true` | `84%` | `false` | `HIGH` |
| `NM1_different_brand_similar_item` | Different brands (Sony vs Apple) | `false` | `false` | `35%` | `true` | `LOW` |
| `NM2_temporal_contradiction` | Found 96h before lost | `false` | `false` | `35%` | `true` | `LOW` |
| `NM3_visually_similar_unrelated` | Visually similar unrelated objects | `false` | `false` | `35%` | `true` | `LOW` |
| `NM4_different_locations_distant` | Distant locations (~500+ km) | `false` | `false` | `35%` | `true` | `LOW` |
| `NM5_contradictory_color_description` | Conflicting primary colours | `false` | `false` | `35%` | `true` | `LOW` |

---

## 2. Observed Aggregate Metrics

| Metric | Measured Value |
| :--- | :--- |
| Total Cases | `9` (`4` positive, `5` negative) |
| TP / FP / TN / FN | `4 / 0 / 5 / 0` |
| Precision | `1.000` |
| Recall | `1.000` |
| F1 Score | `1.000` |
| False-Positive Rate | `0.000` |
| Top-1 Retrieval Accuracy (across 9-item pool) | `1.000` |
| Top-3 Retrieval Accuracy (across 9-item pool) | `1.000` |
| Total Processing Time | `2 ms` (`0.22 ms` avg/pair) |

> **Scope Caveat:** These metrics reflect deterministic scoring on a small 9-pair synthetic suite and must **not** be extrapolated as real-world accuracy. Real-world photographs with complex occlusions or paraphrased descriptions should additionally be evaluated with live `GEMINI_API_KEY` semantic refinement enabled.
