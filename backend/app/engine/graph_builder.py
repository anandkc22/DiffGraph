from __future__ import annotations

from collections import deque
from typing import Literal

import networkx as nx

from app.schemas.analysis import (
    BlastRadius,
    EdgeType,
    GraphEdge,
    GraphNode,
    ImpactedNode,
    RiskBreakdown,
    RiskReport,
)


class DependencyGraphBuilder:
    """Builds a NetworkX DiGraph from AST nodes and runs reverse-BFS blast-radius analysis."""

    def __init__(self, nodes: list[GraphNode]) -> None:
        self.nodes: list[GraphNode] = nodes
        self.node_map: dict[str, GraphNode] = {n.id: n for n in nodes}
        self.graph: nx.DiGraph = nx.DiGraph()
        self.edges: list[GraphEdge] = []
        self._build_graph()

    def _build_graph(self) -> None:
        for node in self.nodes:
            self.graph.add_node(node.id, data=node)

        by_short_name: dict[str, list[GraphNode]] = {}
        by_qualified_name: dict[str, list[GraphNode]] = {}
        by_route_path: dict[str, list[GraphNode]] = {}

        for node in self.nodes:
            by_short_name.setdefault(node.name, []).append(node)
            by_qualified_name.setdefault(node.qualified_name, []).append(node)
            if node.route_path:
                by_route_path.setdefault(node.route_path, []).append(node)

        seen_edges: set[tuple[str, str, EdgeType]] = set()

        def add_edge(source_id: str, target_id: str, edge_type: EdgeType) -> None:
            if source_id == target_id:
                return
            key = (source_id, target_id, edge_type)
            if key not in seen_edges:
                seen_edges.add(key)
                self.graph.add_edge(source_id, target_id, edge_type=edge_type)
                self.edges.append(GraphEdge(source=source_id, target=target_id, edge_type=edge_type))

        for source in self.nodes:
            source_class = (
                source.qualified_name.split(".")[0] if "." in source.qualified_name else None
            )

            for call_expr in source.calls:
                targets: list[GraphNode] = []

                if call_expr.startswith("route:"):
                    route = call_expr.removeprefix("route:")
                    targets.extend(by_route_path.get(route, []))
                elif call_expr.startswith("self.") and source_class:
                    method_name = call_expr.removeprefix("self.")
                    targets.extend(by_qualified_name.get(f"{source_class}.{method_name}", []))
                elif call_expr in by_qualified_name:
                    targets.extend(by_qualified_name[call_expr])
                elif "." not in call_expr and call_expr in by_short_name:
                    # Prefer nodes in files imported by `source`, or in the same file.
                    candidates = by_short_name[call_expr]
                    imported_candidates = [
                        c for c in candidates if self._is_imported_by(source, c)
                    ]
                    targets.extend(imported_candidates if imported_candidates else candidates)

                for target in targets:
                    if source.layer == "TEST" and target.layer != "TEST":
                        edge_type: EdgeType = "tests"
                    elif target.layer == "DB_MODEL":
                        edge_type = "reads_model"
                    else:
                        edge_type = "calls"
                    add_edge(source.id, target.id, edge_type)

    def _is_imported_by(self, source: GraphNode, target: GraphNode) -> bool:
        if source.file_path == target.file_path:
            return True
        target_module = target.file_path.replace("/", ".").removesuffix(".py").removesuffix(".ts").removesuffix(".tsx")
        for imp in source.imports:
            if imp == target_module or imp.startswith(target_module + ".") or target.name in imp:
                return True
            if imp.startswith(".") and target.file_path.endswith(imp.lstrip("./") + ".ts"):
                return True
            if imp.startswith(".") and target.file_path.endswith(imp.lstrip("./") + ".tsx"):
                return True
        return False

    def compute_blast_radius(self, modified_node_ids: list[str]) -> BlastRadius:
        """Run reverse BFS from modified nodes to find all impacted callers and test coverage gaps."""
        valid_starts = [nid for nid in modified_node_ids if nid in self.node_map]
        visited_hop: dict[str, int] = {}
        impact_paths: dict[str, list[str]] = {}
        covering_test_ids: set[str] = set()

        queue: deque[str] = deque()
        for nid in valid_starts:
            visited_hop[nid] = 0
            impact_paths[nid] = [nid]
            queue.append(nid)

        while queue:
            current = queue.popleft()
            current_hop = visited_hop[current]

            for caller_id, _, data in self.graph.in_edges(current, data=True):
                edge_type = data.get("edge_type")
                if edge_type == "tests":
                    covering_test_ids.add(caller_id)
                    continue

                if caller_id not in visited_hop:
                    visited_hop[caller_id] = current_hop + 1
                    impact_paths[caller_id] = impact_paths[current] + [caller_id]
                    queue.append(caller_id)

        changed_nodes: list[ImpactedNode] = []
        direct_callers: list[ImpactedNode] = []
        downstream_impacts: list[ImpactedNode] = []

        for nid, hop in sorted(visited_hop.items(), key=lambda item: (item[1], item[0])):
            impacted = ImpactedNode(
                node=self.node_map[nid],
                hop_distance=hop,
                impact_path=impact_paths[nid],
            )
            if hop == 0:
                changed_nodes.append(impacted)
            elif hop == 1:
                direct_callers.append(impacted)
            else:
                downstream_impacts.append(impacted)

        all_impacted_nodes = [
            self.node_map[nid]
            for nid in visited_hop
            if self.node_map[nid].layer != "TEST"
        ]

        affected_apis = [n for n in all_impacted_nodes if n.layer == "API"]
        affected_db_models = [n for n in all_impacted_nodes if n.layer == "DB_MODEL"]
        affected_ui_components = [n for n in all_impacted_nodes if n.layer == "UI"]

        # Check which impacted production nodes have at least one incoming 'tests' edge.
        uncovered: list[GraphNode] = []
        for node in all_impacted_nodes:
            has_test = any(
                data.get("edge_type") == "tests"
                for _, _, data in self.graph.in_edges(node.id, data=True)
            )
            if not has_test:
                uncovered.append(node)

        covering_tests = [self.node_map[tid] for tid in sorted(covering_test_ids)]
        max_hop = max(visited_hop.values()) if visited_hop else 0

        return BlastRadius(
            changed_nodes=changed_nodes,
            direct_callers=direct_callers,
            downstream_impacts=downstream_impacts,
            affected_apis=affected_apis,
            affected_db_models=affected_db_models,
            affected_ui_components=affected_ui_components,
            covering_tests=covering_tests,
            uncovered_impacted_nodes=uncovered,
            max_hop_depth=max_hop,
        )

    def compute_risk_report(self, blast_radius: BlastRadius) -> RiskReport:
        """Calculate deterministic 0-100 risk score from graph metrics only."""
        hop_score = min(25, blast_radius.max_hop_depth * 6)
        api_score = min(25, len(blast_radius.affected_apis) * 10)
        db_score = min(25, len(blast_radius.affected_db_models) * 15)
        ui_score = min(10, len(blast_radius.affected_ui_components) * 5)

        total_prod = (
            len(blast_radius.changed_nodes)
            + len(blast_radius.direct_callers)
            + len(blast_radius.downstream_impacts)
        )
        if total_prod > 0:
            gap_ratio = len(blast_radius.uncovered_impacted_nodes) / total_prod
            test_gap_score = round(15 * gap_ratio)
        else:
            test_gap_score = 0

        total_score = min(100, hop_score + api_score + db_score + ui_score + test_gap_score)

        risk_level: Literal["LOW", "MEDIUM", "HIGH", "CRITICAL"]
        if total_score >= 75:
            risk_level = "CRITICAL"
        elif total_score >= 50:
            risk_level = "HIGH"
        elif total_score >= 25:
            risk_level = "MEDIUM"
        else:
            risk_level = "LOW"

        reasons: list[str] = [
            f"Max blast-radius hop depth: {blast_radius.max_hop_depth}",
            f"Affected API endpoints: {len(blast_radius.affected_apis)}",
            f"Affected DB models: {len(blast_radius.affected_db_models)}",
            f"Affected UI components/clients: {len(blast_radius.affected_ui_components)}",
            f"Uncovered impacted nodes: {len(blast_radius.uncovered_impacted_nodes)} / {total_prod}",
        ]

        return RiskReport(
            deterministic_risk_score=total_score,
            risk_level=risk_level,
            breakdown=RiskBreakdown(
                hop_depth_score=hop_score,
                api_impact_score=api_score,
                db_impact_score=db_score,
                ui_impact_score=ui_score,
                test_gap_score=test_gap_score,
            ),
            summary_reasons=reasons,
        )
