# DiffGraph

**Deterministic multi-hop blast-radius analysis and grounded AI risk synthesis for pull requests.**

![Python 3.12](https://img.shields.io/badge/Python-3.12-3776AB?style=flat-square&logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688?style=flat-square&logo=fastapi&logoColor=white)
![Tree-sitter](https://img.shields.io/badge/Tree--sitter-0.23+-4E9A06?style=flat-square)
![NetworkX](https://img.shields.io/badge/NetworkX-3.4+-11182C?style=flat-square)
![React 19](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?style=flat-square&logo=typescript&logoColor=white)

---

## Visual Demo

![DiffGraph Interactive Demo](docs/assets/demo.gif)
*End-to-end PR blast-radius traversal, hop filtering, and risk inspection.*

| Landing & Ripple Preview | Graph Analyzer Workspace | Evaluation Benchmarks |
| :---: | :---: | :---: |
| ![DiffGraph Overview](docs/assets/DiffGraph-Overview.png) | ![DiffGraph Analyzer](docs/assets/DiffGraph-Analyzer.png) | ![DiffGraph Benchmarks](docs/assets/DiffGraph-Benchmarks.png) |

---

## Problem & Architecture

Reviewing a pull request by reading raw unified diffs misses downstream breakage across layers—such as a database column change breaking a service method, an API route, a frontend client call, and leaving uncovered execution paths without tests.

**DiffGraph** parses source files into a cross-layer dependency graph using **Tree-sitter** and **NetworkX**, maps changed diff hunks to AST symbols, and runs reverse-BFS to compute the exact multi-hop blast radius before an LLM synthesizes breaking-change explanations.

```mermaid
flowchart LR
    Input["Unified Diff / Sample PR / GitHub PR"] --> DiffParser["DiffParser (unidiff)"]
    Repo["Repository Source (.py, .ts, .tsx)"] --> ASTParser["ASTParser (Tree-sitter)"]
    ASTParser --> GraphBuilder["DependencyGraphBuilder (NetworkX DiGraph)"]
    DiffParser --> GraphBuilder
    GraphBuilder -->|"Reverse-BFS Blast Radius + Risk Score (0-100)"| Subgraph["Deterministic Subgraph & Test Gaps"]
    Subgraph -->|"Node Allowlist Guardrail"| Synthesizer["RiskSynthesizer (Gemini / Offline Fallback)"]
    Subgraph --> API["FastAPI (/api/analyze/*)"]
    Synthesizer --> API
    API --> UI["React Flow + Dagre Workspace (/analyzer)"]
```

---

## Key Engineering Features

- **Multi-Language AST & Layer Classification** ([`ast_parser.py`](backend/app/engine/ast_parser.py)): Parses Python, TypeScript, and TSX files with Tree-sitter, extracting functions, methods, classes, React components, and FastAPI routes across 5 layers (`API`, `SERVICE`, `DB_MODEL`, `UI`, `TEST`).
- **Reverse-BFS Blast-Radius Engine** ([`graph_builder.py`](backend/app/engine/graph_builder.py)): Builds a `networkx.DiGraph` with typed edges (`imports`, `calls`, `reads_model`, `tests`), computes Hop 0 (changed), Hop 1 (direct callers), and Hop 2+ (downstream impacts), and identifies covering tests vs. uncovered impacted nodes.
- **Deterministic Risk Scoring (0–100)**: Scores PRs across 5 weighted dimensions (`hop_depth_score`, `api_impact_score`, `db_impact_score`, `ui_impact_score`, `test_gap_score`) into `LOW`, `MEDIUM`, `HIGH`, and `CRITICAL` tiers.
- **Grounded LLM Synthesis with Allowlist Guardrail** ([`risk_synthesizer.py`](backend/app/services/risk_synthesizer.py)): Constrains `gemini-3.5-flash-lite` (`langchain-google-genai`) to the deterministic blast-radius subgraph and drops any hallucinated node IDs not present in the graph; automatically falls back to deterministic offline synthesis when `GEMINI_API_KEY` is unset.
- **Public GitHub PR Analysis** ([`github_service.py`](backend/app/services/github_service.py)): Fetches PR diffs and repository source files on the fly via the GitHub REST API (`POST /api/analyze/github`).
- **Interactive Blueprint Workspace** ([`AnalyzerPage.tsx`](frontend/src/pages/AnalyzerPage.tsx)): React Flow (`@xyflow/react`) + Dagre (`@dagrejs/dagre`) canvas with hop-distance filtering, custom node cards, diff modal, and an inspector drawer for risk breakdown and test recommendations.

---

## Evaluation & Benchmarks

Saved benchmark results in [`backend/evals/results.md`](backend/evals/results.md) and [`backend/evals/results.json`](backend/evals/results.json) evaluate **10 labeled breaking-change diffs** against [`backend/sample_repo/`](backend/sample_repo) (**22** AST nodes, **23** dependency edges):

| Method | Multi-hop Impact Recall (%) | Hallucinated File/Symbol Rate (%) | Avg Graph/Eval Latency (ms) |
| --- | ---: | ---: | ---: |
| LLM-Only (Raw Diff) | 14.7% | 50.0% | 850.0 |
| DiffGraph (Tree-sitter + NetworkX + Grounded LLM) | 100.0% | 0.0% | 0.12 |

> **Methodology note:** `0.12 ms` reflects deterministic AST + NetworkX reverse-BFS graph traversal latency in offline benchmark mode (separate from live LLM API network latency). Every impacted symbol returned by DiffGraph is grounded in the Tree-sitter + NetworkX subgraph.

To re-run the deterministic verification script or the benchmark suite locally:

```bash
# Inspect extracted nodes, edges, and risk scores across the 3 sample PRs
cd backend
python scripts/verify_graph.py

# Run offline benchmark (uses deterministic graph + offline synthesis)
python evals/benchmark.py

# Optional: run benchmark with live Gemini API calls (requires GEMINI_API_KEY in backend/.env)
python evals/benchmark.py --live-llm
```

---

## Local Quickstart

### 1. Backend (FastAPI + Python 3.12)

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

cp .env.example .env
# Optional: set GEMINI_API_KEY and GITHUB_TOKEN in backend/.env

uvicorn app.main:app --reload --port 8000
```

Or run the backend with Docker:

```bash
cd backend
docker build -t diffgraph-backend .
docker run -p 8000:8000 --env-file .env diffgraph-backend
```

### 2. Frontend (React + Vite)

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

Open `http://localhost:5173` in your browser.

### 3. Run Automated Tests

```bash
cd backend
source .venv/bin/activate
pytest -v
```

---

## Known Limitations & Trade-offs

- **Static Language & Resolution Scope:** The AST parser supports `.py`, `.ts`, and `.tsx` using static call, import, and route-path matching heuristics. Dynamic dispatch, runtime reflection, and cross-repository RPC boundaries are not resolved; production scale would integrate language servers (LSIF/SCIP) for full type-checked call graphs.
- **Per-Request In-Memory Graph Construction:** Graphs are built in memory per analysis request rather than persisted in a graph store. This keeps deployment stateless for small-to-medium repositories, whereas large monorepos would require incremental AST caching keyed by commit SHA.
- **GitHub API Rate Limits:** Live public PR analysis (`POST /api/analyze/github`) fetches files over the GitHub REST API, which is subject to unauthenticated rate limits (60 requests/hour) unless `GITHUB_TOKEN` is configured.

---

## License

[MIT](LICENSE) © 2026 Anand KC
