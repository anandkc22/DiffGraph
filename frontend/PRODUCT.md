# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

React + Vite + TypeScript + `@xyflow/react` + Tailwind CSS (code-first build).

## Users

Staff engineers, tech leads, and code reviewers evaluating pull requests across full-stack repositories before merge. They need to see not just which lines changed, but which downstream API endpoints, database models, UI components, and untested execution paths are exposed.

## Product Purpose

DiffGraph is a software change-impact and risk analyzer. Given a pull request diff (from bundled sample PRs, pasted unified diff text, or a public GitHub PR), it maps modified symbols onto a cross-layer dependency graph, traces multi-hop callers, highlights uncovered production paths, and synthesizes grounded breaking-change alerts and targeted test stubs.

## Positioning

Unlike raw diff viewers or ungrounded AI code reviewers that guess at file impacts from patch text alone, DiffGraph grounds every impact claim and breaking-change alert in deterministic static call-graph traversal across backend models, services, APIs, frontend clients, UI components, and tests—resulting in 0.0% hallucinated symbols and 100.0% multi-hop recall on the 10-case evaluation suite.

## Operating Context

Three primary routes:
- `/` — Editorial landing page introducing the change-impact mechanism and directing reviewers into the live analyzer or evaluation benchmark.
- `/analyzer` — Interactive spatial workspace. Starts with a clean sample-selector, unified diff paste input, and public GitHub PR input bar; once a PR is selected or submitted, renders the full `@xyflow/react` dependency graph alongside diff hunks, hop-by-hop blast radius, composite risk breakdown, grounded breaking changes, and suggested test stubs.
- `/evals` — Benchmark comparison view displaying live data from `GET /api/evals/summary` comparing Raw-Diff AI Review vs. DiffGraph on multi-hop impact recall, hallucinated symbol rate, and average latency.

## Capabilities and Constraints

- **Live API Contract**:
  - `GET /health`
  - `GET /api/samples` -> `SamplePRInfo[]` (`id`, `title`, `description`, `files_changed`)
  - `POST /api/analyze/sample` -> `{ sample_pr_id }` -> `AnalysisResponse`
  - `POST /api/analyze/diff` -> `{ raw_diff }` -> `AnalysisResponse`
  - `POST /api/analyze/github` -> `{ repo_url, pr_number }` -> `AnalysisResponse`
  - `GET /api/evals/summary` -> `EvalSummaryResponse`
- **Strict Grounding & Copy Discipline**:
  - Never fabricate metrics, customer logos, testimonials, or unverified claims.
  - Never expose internal backend implementation buzzwords (no parser library names, graph library names, web framework names, or LLM model identifiers) in product UI copy.
  - Always display verified grounding status (`verified_grounding`, `dropped_hallucinated_node_ids`) transparently from the API response.

## Evidence on Hand

- Bundled 3-PR sample e-commerce repository (`pr_01_rename_payment_field`, `pr_02_db_column_non_null`, `pr_03_tax_rounding_refactor`).
- 10-case evaluation benchmark (`GET /api/evals/summary`) showing 100.0% multi-hop impact recall and 0.0% hallucinated symbol rate for DiffGraph vs. 14.7% recall and 50.0% hallucinated symbol rate for raw-diff-only AI review.

## Product Principles

1. **Graph First, Prose Second**: Spatial dependency topology leads; risk summaries and test stubs explain what the graph proves.
2. **Hop Distance & Coverage Visibility**: Hop 0 (changed), Hop 1 (direct callers), Hop 2+ (downstream), and uncovered nodes must be immediately distinguishable.
3. **Zero Unverified Claims**: Every metric, breaking change, and benchmark number in the UI comes strictly from backend API responses.
