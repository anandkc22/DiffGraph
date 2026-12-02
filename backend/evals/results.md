# DiffGraph Evaluation Benchmark Results

Evaluated on **10 labeled breaking-change diffs** against `sample_repo/`.

| Method | Multi-hop Impact Recall (%) | Hallucinated File/Symbol Rate (%) | Avg Latency (ms) |
| --- | ---: | ---: | ---: |
| LLM-Only (Raw Diff) | 14.7% | 50.0% | 850.0 |
| DiffGraph (Tree-sitter + NetworkX + Grounded LLM) | 100.0% | 0.0% | 0.12 |
