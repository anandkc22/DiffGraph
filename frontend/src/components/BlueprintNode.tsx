import { Handle, Position, type NodeProps, type Node } from "@xyflow/react";
import type { BlueprintNodeData } from "../utils/graphLayout";
import type { NodeLayer } from "../services/api";

const LAYER_STYLES: Record<NodeLayer, string> = {
  API: "bg-[#38BDF8]/15 text-[#38BDF8] border-[#38BDF8]/30",
  SERVICE: "bg-[#818CF8]/15 text-[#A5B4FC] border-[#818CF8]/30",
  DB_MODEL: "bg-[#FBBF24]/15 text-[#FBBF24] border-[#FBBF24]/30",
  UI: "bg-[#C084FC]/15 text-[#D8B4FE] border-[#C084FC]/30",
  TEST: "bg-[#34D399]/15 text-[#34D399] border-[#34D399]/30",
};

function hopBadge(hopDistance: number | null, isCoveredByTest: boolean) {
  if (hopDistance === 0) {
    return (
      <span className="rounded px-1.5 py-0.5 text-[10px] font-semibold bg-[#FB7185]/20 text-[#FB7185] border border-[#FB7185]/40">
        Hop 0
      </span>
    );
  }
  if (hopDistance === 1) {
    return (
      <span className="rounded px-1.5 py-0.5 text-[10px] font-semibold bg-[#FBBF24]/20 text-[#FBBF24] border border-[#FBBF24]/40">
        Hop 1
      </span>
    );
  }
  if (hopDistance !== null && hopDistance >= 2) {
    return (
      <span className="rounded px-1.5 py-0.5 text-[10px] font-semibold bg-[#38BDF8]/20 text-[#38BDF8] border border-[#38BDF8]/40">
        Hop {hopDistance}
      </span>
    );
  }
  if (isCoveredByTest) {
    return (
      <span className="rounded px-1.5 py-0.5 text-[10px] font-semibold bg-[#34D399]/20 text-[#34D399] border border-[#34D399]/40">
        Covering Test
      </span>
    );
  }
  return null;
}

export function BlueprintNode({ data }: NodeProps<Node<BlueprintNodeData>>) {
  const { graphNode, hopDistance, isUncovered, isCoveredByTest, isDimmed, isSelected } = data;

  const borderStyle = isSelected
    ? "border-[#38BDF8] ring-2 ring-[#38BDF8]/35"
    : isUncovered
    ? "border-dashed border-[#F43F5E]/80"
    : hopDistance === 0
    ? "border-[#FB7185]/70"
    : hopDistance === 1
    ? "border-[#FBBF24]/60"
    : hopDistance !== null
    ? "border-[#38BDF8]/55"
    : "border-slate-700/70";

  return (
    <div
      className={`w-[248px] rounded-lg bg-[#11182C]/95 px-3 py-2.5 border transition-opacity duration-200 ${borderStyle} ${
        isDimmed ? "opacity-25" : "opacity-100"
      }`}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!h-2 !w-2 !border-0 !bg-[#38BDF8]"
      />

      <div className="flex items-center justify-between gap-1.5 mb-1.5">
        <span
          className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-semibold tracking-wide ${LAYER_STYLES[graphNode.layer]}`}
        >
          {graphNode.layer}
        </span>

        <div className="flex items-center gap-1">
          {hopBadge(hopDistance, isCoveredByTest)}
          {isUncovered && (
            <span className="rounded px-1.5 py-0.5 text-[10px] font-medium bg-[#F43F5E]/15 text-[#FB7185] border border-[#F43F5E]/40">
              Uncovered
            </span>
          )}
        </div>
      </div>

      <div className="font-mono text-[13px] font-medium text-[#F1F5F9] truncate" title={graphNode.qualified_name}>
        {graphNode.qualified_name}
      </div>

      <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-[#94A3B8]">
        <span className="truncate font-mono" title={graphNode.file_path}>
          {graphNode.file_path}
        </span>
        <span className="shrink-0 tabular-nums text-[#64748B]">
          L{graphNode.start_line}
        </span>
      </div>

      {graphNode.route_path && (
        <div className="mt-1.5 rounded bg-[#0B1020] px-1.5 py-0.5 font-mono text-[10px] text-[#38BDF8] truncate border border-slate-800">
          {graphNode.http_method} {graphNode.route_path}
        </div>
      )}

      <Handle
        type="source"
        position={Position.Right}
        className="!h-2 !w-2 !border-0 !bg-[#38BDF8]"
      />
    </div>
  );
}
