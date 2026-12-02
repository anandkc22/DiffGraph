from __future__ import annotations

import time
from pathlib import Path

from app.engine.ast_parser import ASTParser
from app.engine.diff_parser import DiffParser
from app.engine.graph_builder import DependencyGraphBuilder
from app.schemas.analysis import AnalysisResponse, GraphPayload
from app.services.risk_synthesizer import RiskSynthesizer


def run_analysis_pipeline(
    repo_root: Path,
    repo_name: str,
    diff_text: str,
    synthesizer: RiskSynthesizer | None = None,
) -> AnalysisResponse:
    """Run Tree-sitter AST parsing, diff mapping, NetworkX BFS, and grounded AI synthesis."""
    start = time.perf_counter()

    nodes = ASTParser().parse_repository(repo_root)
    builder = DependencyGraphBuilder(nodes)
    diff_summary = DiffParser().parse_diff(diff_text, nodes)
    blast_radius = builder.compute_blast_radius(diff_summary.modified_node_ids)
    det_risk = builder.compute_risk_report(blast_radius)

    synth = synthesizer or RiskSynthesizer()
    final_risk = synth.synthesize(diff_text, blast_radius, det_risk)

    elapsed_ms = round((time.perf_counter() - start) * 1000, 2)

    return AnalysisResponse(
        repo_name=repo_name,
        diff_summary=diff_summary,
        diff_hunks=diff_summary.files,
        total_nodes=len(nodes),
        total_edges=len(builder.edges),
        nodes=nodes,
        edges=builder.edges,
        graph=GraphPayload(nodes=nodes, edges=builder.edges),
        blast_radius=blast_radius,
        risk_report=final_risk,
        latency_ms=elapsed_ms,
    )
