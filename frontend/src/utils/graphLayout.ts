import dagre from "@dagrejs/dagre";
import { MarkerType, type Edge, type Node } from "@xyflow/react";
import type { BlastRadius, EdgeType, GraphEdge, GraphNode } from "../services/api";

export type HopFilter = "ALL" | "HOP_0" | "HOP_1" | "HOP_2_PLUS" | "UNCOVERED";

export interface BlueprintNodeData extends Record<string, unknown> {
  graphNode: GraphNode;
  hopDistance: number | null;
  isUncovered: boolean;
  isCoveredByTest: boolean;
  isDimmed: boolean;
  isSelected: boolean;
}

const NODE_WIDTH = 248;
const NODE_HEIGHT = 96;

const EDGE_COLORS: Record<EdgeType, string> = {
  calls: "#38BDF8",
  reads_model: "#FBBF24",
  tests: "#34D399",
  imports: "#64748B",
};

export function buildLayoutedGraph(
  graphNodes: GraphNode[],
  graphEdges: GraphEdge[],
  blastRadius: BlastRadius,
  hopFilter: HopFilter,
  selectedNodeId: string | null
): { nodes: Node<BlueprintNodeData>[]; edges: Edge[] } {
  const hopMap = new Map<string, number>();
  for (const item of blastRadius.changed_nodes) hopMap.set(item.node.id, 0);
  for (const item of blastRadius.direct_callers) hopMap.set(item.node.id, 1);
  for (const item of blastRadius.downstream_impacts) hopMap.set(item.node.id, item.hop_distance);

  const uncoveredIds = new Set(blastRadius.uncovered_impacted_nodes.map((n) => n.id));
  const coveringTestIds = new Set(blastRadius.covering_tests.map((n) => n.id));

  // Connected neighborhood for selected node highlighting
  const connectedIds = new Set<string>();
  if (selectedNodeId) {
    connectedIds.add(selectedNodeId);
    for (const edge of graphEdges) {
      if (edge.source === selectedNodeId) connectedIds.add(edge.target);
      if (edge.target === selectedNodeId) connectedIds.add(edge.source);
    }
  }

  const dagreGraph = new dagre.graphlib.Graph();
  dagreGraph.setDefaultEdgeLabel(() => ({}));
  dagreGraph.setGraph({
    rankdir: "LR",
    nodesep: 38,
    ranksep: 96,
    marginx: 40,
    marginy: 40,
  });

  for (const gn of graphNodes) {
    dagreGraph.setNode(gn.id, { width: NODE_WIDTH, height: NODE_HEIGHT });
  }
  for (const ge of graphEdges) {
    dagreGraph.setEdge(ge.source, ge.target);
  }

  dagre.layout(dagreGraph);

  const matchesFilter = (nodeId: string): boolean => {
    const hop = hopMap.get(nodeId) ?? null;
    if (hopFilter === "ALL") return true;
    if (hopFilter === "HOP_0") return hop === 0;
    if (hopFilter === "HOP_1") return hop === 1;
    if (hopFilter === "HOP_2_PLUS") return hop !== null && hop >= 2;
    if (hopFilter === "UNCOVERED") return uncoveredIds.has(nodeId);
    return true;
  };

  const nodes: Node<BlueprintNodeData>[] = graphNodes.map((gn) => {
    const pos = dagreGraph.node(gn.id);
    const hopDistance = hopMap.get(gn.id) ?? null;
    const isUncovered = uncoveredIds.has(gn.id);
    const isCoveredByTest = coveringTestIds.has(gn.id);

    const filterDimmed = !matchesFilter(gn.id);
    const selectionDimmed = selectedNodeId !== null && !connectedIds.has(gn.id);

    return {
      id: gn.id,
      type: "blueprintNode",
      position: {
        x: (pos?.x ?? 0) - NODE_WIDTH / 2,
        y: (pos?.y ?? 0) - NODE_HEIGHT / 2,
      },
      data: {
        graphNode: gn,
        hopDistance,
        isUncovered,
        isCoveredByTest,
        isDimmed: filterDimmed || selectionDimmed,
        isSelected: gn.id === selectedNodeId,
      },
    };
  });

  const edges: Edge[] = graphEdges.map((ge, idx) => {
    const color = EDGE_COLORS[ge.edge_type] ?? "#64748B";
    const sourceHop = hopMap.get(ge.source);
    const targetHop = hopMap.get(ge.target);
    const onBlastPath = sourceHop !== undefined && targetHop !== undefined && ge.edge_type !== "tests";
    const touchesSelection =
      selectedNodeId !== null && (ge.source === selectedNodeId || ge.target === selectedNodeId);

    const opacity =
      selectedNodeId !== null
        ? touchesSelection
          ? 1
          : 0.14
        : hopFilter === "ALL"
        ? onBlastPath
          ? 0.92
          : 0.42
        : matchesFilter(ge.source) || matchesFilter(ge.target)
        ? 0.85
        : 0.12;

    return {
      id: `${ge.source}->${ge.target}-${ge.edge_type}-${idx}`,
      source: ge.source,
      target: ge.target,
      animated: onBlastPath || touchesSelection,
      label: ge.edge_type,
      labelStyle: {
        fill: "#94A3B8",
        fontSize: 10,
        fontFamily: "JetBrains Mono, monospace",
      },
      labelBgStyle: {
        fill: "#0B1020",
        fillOpacity: 0.85,
      },
      style: {
        stroke: color,
        strokeWidth: touchesSelection ? 2.4 : onBlastPath ? 1.9 : 1.25,
        opacity,
      },
      markerEnd: {
        type: MarkerType.ArrowClosed,
        color,
        width: 16,
        height: 16,
      },
    };
  });

  return { nodes, edges };
}
