from __future__ import annotations

import sys
from pathlib import Path

# Ensure `backend/` is on sys.path when invoked directly.
BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.engine.ast_parser import ASTParser
from app.engine.diff_parser import DiffParser
from app.engine.graph_builder import DependencyGraphBuilder
from app.schemas.analysis import AnalysisResponse


def main() -> None:
    sample_repo = BACKEND_ROOT / "sample_repo"
    sample_prs_dir = BACKEND_ROOT / "sample_prs"

    parser = ASTParser()
    nodes = parser.parse_repository(sample_repo)
    builder = DependencyGraphBuilder(nodes)
    diff_parser = DiffParser()

    print("=" * 80)
    print(f"EXTRACTED NODES ({len(nodes)})")
    print("=" * 80)
    for node in nodes:
        route_info = f" [{node.http_method} {node.route_path}]" if node.route_path else ""
        print(
            f"  [{node.layer:8}] {node.id} ({node.kind}, lines {node.start_line}-{node.end_line}){route_info}"
        )

    print("\n" + "=" * 80)
    print(f"EXTRACTED EDGES ({len(builder.edges)})")
    print("=" * 80)
    for edge in builder.edges:
        print(f"  {edge.source} --[{edge.edge_type}]--> {edge.target}")

    diff_files = sorted(sample_prs_dir.glob("*.diff"))
    for diff_path in diff_files:
        print("\n" + "=" * 80)
        print(f"ANALYZING DIFF: {diff_path.name}")
        print("=" * 80)
        diff_text = diff_path.read_text(encoding="utf-8")
        diff_summary = diff_parser.parse_diff(diff_text, nodes)
        blast = builder.compute_blast_radius(diff_summary.modified_node_ids)
        risk = builder.compute_risk_report(blast)

        response = AnalysisResponse(
            repo_name="sample_repo",
            diff_summary=diff_summary,
            total_nodes=len(nodes),
            total_edges=len(builder.edges),
            nodes=nodes,
            edges=builder.edges,
            blast_radius=blast,
            risk_report=risk,
        )

        print(f"Risk Score: {response.risk_report.deterministic_risk_score}/100 ({response.risk_report.risk_level})")
        print(f"Breakdown:  {response.risk_report.breakdown.model_dump()}")
        print("\nHop 0 (Changed Nodes):")
        for item in blast.changed_nodes:
            print(f"  - {item.node.id} [{item.node.layer}]")

        print("\nHop 1 (Direct Callers):")
        for item in blast.direct_callers:
            print(f"  - {item.node.id} [{item.node.layer}] (path: {' -> '.join(item.impact_path)})")

        print("\nHop 2+ (Downstream Impacts):")
        for item in blast.downstream_impacts:
            print(f"  - hop {item.hop_distance}: {item.node.id} [{item.node.layer}] (path: {' -> '.join(item.impact_path)})")

        print("\nAffected APIs:  ", [n.id for n in blast.affected_apis])
        print("Affected DBs:   ", [n.id for n in blast.affected_db_models])
        print("Affected UI:    ", [n.id for n in blast.affected_ui_components])
        print("Covering Tests: ", [n.id for n in blast.covering_tests])
        print("Uncovered Nodes:", [n.id for n in blast.uncovered_impacted_nodes])


if __name__ == "__main__":
    main()
