# Design System — DiffGraph

<!-- world: canvas-first-spatial-blueprint -->

## Visual World & Aesthetic Direction

**Canvas-First Spatial Blueprint** — a deep slate/indigo architectural drafting surface where the interactive dependency graph dominates 70%+ of the analyzer workspace, framed by translucent slate/glass inspector drawers and crisp blueprint-grade typography. Deliberately distinct from white Swiss hairline-grid layouts.

### Core Surfaces & Palette

- **Drafting Canvas (`--bg-canvas`)**: `#0B1020` (deep midnight slate-indigo) with subtle `#162038` architectural dot/coordinate grid on `/analyzer`.
- **Elevated Surface (`--bg-surface`)**: `#11182C`
- **Floating Glass Drawer (`--bg-glass`)**: `rgba(17, 24, 44, 0.82)` with `backdrop-filter: blur(16px)` and `1px solid rgba(148, 163, 184, 0.16)`.
- **Primary Ink (`--text-primary`)**: `#F1F5F9`
- **Secondary Ink (`--text-secondary`)**: `#94A3B8`
- **Muted / Mono Metadata (`--text-muted`)**: `#64748B`
- **Primary Blueprint Accent (`--accent-blueprint`)**: `#38BDF8` (electric cyan-blue for active selection, edges, and primary CTAs)

### Semantic Hop & Risk Tokens

- **Hop 0 — Changed / Critical (`--hop-0`)**: `#FB7185` (coral-crimson) / `rgba(251, 113, 133, 0.14)`
- **Hop 1 — Direct Callers / High (`--hop-1`)**: `#FBBF24` (amber) / `rgba(251, 191, 36, 0.14)`
- **Hop 2+ — Downstream / Medium (`--hop-2`)**: `#38BDF8` (sky cyan) / `rgba(56, 189, 248, 0.14)`
- **Covered by Tests (`--status-covered`)**: `#34D399` (emerald) / `rgba(52, 211, 153, 0.14)`
- **Uncovered Gap (`--status-uncovered`)**: `#F43F5E` dashed border ring on graph nodes

### Typography

- **Display / Headings**: `Space Grotesk` (tight tracking `-0.03em`, weights 500–700)
- **UI Body**: `Inter` (weights 400–600, crisp tabular-nums for scores and hop counts)
- **Code / Symbol IDs / Diffs**: `JetBrains Mono` (weights 400–500, used for `file_path::symbol_name`, route paths, and test stubs)

### Route Architecture

1. **`/` — Editorial Landing (Persuade)**
   - Full-bleed midnight slate-indigo hero with an interactive/animated spatial blueprint preview of a multi-hop blast radius (Hop 0 -> Hop 1 -> Hop 2+ -> UI), concise value proposition, and direct CTAs to `/analyzer` and `/evals`.
   - Scroll-choreographed sections: Mechanism (AST + Call Graph + Grounded Synthesis), Cross-Layer Coverage (DB -> Service -> API -> UI -> Tests), and Verified Benchmark Callout linking to `/evals`.
2. **`/analyzer` — Spatial Workspace (Operate)**
   - **Top Command Bar**: Sample PR selector (`GET /api/samples`), unified diff paste modal/drawer, and GitHub PR URL + number input.
   - **Initial Empty State**: Clean centered blueprint prompt on the canvas inviting the user to pick one of the 3 sample PRs, paste a diff, or enter a public GitHub PR.
   - **Active Workspace**: 70%+ `@xyflow/react` interactive dependency graph with custom layer-badged nodes (color-coded by hop distance and dashed crimson ring when uncovered), animated directional edges (`calls`, `reads_model`, `tests`), zoom/fit controls, and hop-filter pills.
   - **Floating Glass Inspector Drawer (Right)**: Tabbed inspector for **Risk & Summary** (`composite_risk_score`, deterministic vs. AI breakdown, `verified_grounding` badge, `breaking_changes`), **Diff Hunks** (`diff_hunks` + modified symbols), and **Test Plan** (`uncovered_impacted_nodes` + copyable `suggested_tests` code stubs).
3. **`/evals` — Benchmark View (Read / Operate)**
   - Fetches `GET /api/evals/summary` and renders side-by-side comparison cards + visual bar comparisons for **Multi-hop Impact Recall (%)**, **Hallucinated Symbol Rate (%)**, and **Average Latency (ms)** between Raw-Diff AI Review and DiffGraph.
