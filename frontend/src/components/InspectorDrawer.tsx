import { useState } from "react";
import {
  AlertTriangle,
  Check,
  ChevronRight,
  Copy,
  FileDiff,
  FlaskConical,
  PanelRightClose,
  PanelRightOpen,
  ShieldCheck,
  ShieldAlert,
} from "lucide-react";
import type { AnalysisResponse, GraphNode, RiskLevel } from "../services/api";

export type InspectorTab = "risk" | "diff" | "tests";

interface InspectorDrawerProps {
  analysis: AnalysisResponse;
  selectedNodeId: string | null;
  activeTab: InspectorTab;
  isOpen: boolean;
  onToggleOpen: () => void;
  onTabChange: (tab: InspectorTab) => void;
  onFocusNode: (nodeId: string) => void;
}

const RISK_LEVEL_BADGE: Record<RiskLevel, string> = {
  CRITICAL: "bg-[#FB7185]/20 text-[#FB7185] border-[#FB7185]/40",
  HIGH: "bg-[#FBBF24]/20 text-[#FBBF24] border-[#FBBF24]/40",
  MEDIUM: "bg-[#38BDF8]/20 text-[#38BDF8] border-[#38BDF8]/40",
  LOW: "bg-[#34D399]/20 text-[#34D399] border-[#34D399]/40",
};

export function InspectorDrawer({
  analysis,
  selectedNodeId,
  activeTab,
  isOpen,
  onToggleOpen,
  onTabChange,
  onFocusNode,
}: InspectorDrawerProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const { risk_report, blast_radius, diff_hunks, graph, latency_ms, repo_name } = analysis;
  const ai = risk_report.ai_synthesis;
  const displayScore = risk_report.composite_risk_score ?? risk_report.deterministic_risk_score;

  const nodeMap = new Map<string, GraphNode>(graph.nodes.map((n) => [n.id, n]));
  const selectedNode = selectedNodeId ? nodeMap.get(selectedNodeId) ?? null : null;

  const selectedImpact =
    [
      ...blast_radius.changed_nodes,
      ...blast_radius.direct_callers,
      ...blast_radius.downstream_impacts,
    ].find((item) => item.node.id === selectedNodeId) ?? null;

  const handleCopy = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  if (!isOpen) {
    return (
      <button
        type="button"
        onClick={onToggleOpen}
        aria-label="Open inspector drawer"
        className="glass-panel fixed top-28 sm:top-20 right-3 z-20 inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-medium text-[#F1F5F9] hover:border-[#38BDF8]/60 hover:text-[#38BDF8] transition-colors"
      >
        <PanelRightOpen className="h-4 w-4" />
        Inspector
      </button>
    );
  }

  return (
    <aside className="glass-panel fixed top-28 sm:top-20 right-3 bottom-3 z-20 w-[400px] max-w-[calc(100vw-1.5rem)] rounded-xl flex flex-col overflow-hidden transition-transform duration-200">
      {/* Drawer Header */}
      <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-700/60">
        <div className="min-w-0">
          <div className="text-xs font-medium text-[#94A3B8] truncate">{repo_name}</div>
          <div className="flex items-center gap-2 mt-0.5 text-[11px] text-[#64748B] tabular-nums">
            <span>{analysis.total_nodes} symbols</span>
            <span>•</span>
            <span>{analysis.total_edges} edges</span>
            <span>•</span>
            <span>{latency_ms.toFixed(0)} ms</span>
          </div>
        </div>
        <button
          type="button"
          onClick={onToggleOpen}
          aria-label="Collapse inspector drawer"
          className="rounded-lg p-1.5 text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-white/5 transition-colors"
        >
          <PanelRightClose className="h-4 w-4" />
        </button>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-3 border-b border-slate-700/60 bg-[#0B1020]/45 p-1 gap-1">
        {[
          { id: "risk" as const, label: "Risk & Summary", icon: AlertTriangle },
          { id: "diff" as const, label: "Diff Hunks", icon: FileDiff },
          { id: "tests" as const, label: "Test Plan", icon: FlaskConical },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 px-2 text-xs font-medium transition-colors ${
                active
                  ? "bg-[#11182C] text-[#38BDF8] border border-[#38BDF8]/30"
                  : "text-[#94A3B8] hover:text-[#F1F5F9]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Selected Node Focus Card */}
        {selectedNode && (
          <div className="rounded-lg bg-[#0B1020]/85 border border-[#38BDF8]/40 p-3 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[#38BDF8]">Focused Symbol</span>
              {selectedImpact && (
                <span className="rounded px-1.5 py-0.5 text-[10px] font-semibold bg-[#38BDF8]/15 text-[#38BDF8]">
                  Hop {selectedImpact.hop_distance}
                </span>
              )}
            </div>
            <div className="font-mono text-xs font-semibold text-[#F1F5F9] break-all">
              {selectedNode.qualified_name}
            </div>
            <div className="font-mono text-[11px] text-[#94A3B8] break-all">
              {selectedNode.file_path} (L{selectedNode.start_line}–L{selectedNode.end_line})
            </div>
            {selectedImpact && selectedImpact.impact_path.length > 1 && (
              <div className="pt-1 text-[11px] text-[#94A3B8]">
                <span className="text-[#64748B]">Impact path: </span>
                <span className="font-mono text-[#F1F5F9]">
                  {selectedImpact.impact_path.map((p) => p.split("::")[1] ?? p).join(" → ")}
                </span>
              </div>
            )}
          </div>
        )}

        {activeTab === "risk" && (
          <>
            {/* Risk Score Readout */}
            <div className="rounded-xl bg-[#0B1020]/80 border border-slate-700/70 p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs text-[#94A3B8]">Composite Risk Score</div>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="font-display text-4xl font-bold tabular-nums text-[#F1F5F9]">
                      {displayScore}
                    </span>
                    <span className="text-sm text-[#64748B] tabular-nums">/ 100</span>
                  </div>
                </div>
                <span
                  className={`rounded-md border px-2.5 py-1 text-xs font-semibold ${
                    RISK_LEVEL_BADGE[risk_report.risk_level]
                  }`}
                >
                  {risk_report.risk_level}
                </span>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg bg-[#11182C] px-2.5 py-2 border border-slate-800">
                  <div className="text-[#94A3B8] text-[11px]">Static Graph (60%)</div>
                  <div className="mt-0.5 font-semibold tabular-nums text-[#F1F5F9]">
                    {risk_report.deterministic_risk_score} / 100
                  </div>
                </div>
                <div className="rounded-lg bg-[#11182C] px-2.5 py-2 border border-slate-800">
                  <div className="text-[#94A3B8] text-[11px]">Semantic Review (40%)</div>
                  <div className="mt-0.5 font-semibold tabular-nums text-[#F1F5F9]">
                    {ai ? `${ai.ai_semantic_severity_score} / 100` : "—"}
                  </div>
                </div>
              </div>

              {ai && (
                <div className="mt-3 flex items-center gap-2 text-xs">
                  {ai.verified_grounding ? (
                    <span className="inline-flex items-center gap-1.5 rounded-md bg-[#34D399]/15 border border-[#34D399]/35 px-2 py-1 text-[#34D399] font-medium">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      100% Graph-Grounded
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-md bg-[#FBBF24]/15 border border-[#FBBF24]/35 px-2 py-1 text-[#FBBF24] font-medium">
                      <ShieldAlert className="h-3.5 w-3.5" />
                      Filtered {ai.dropped_hallucinated_node_ids.length} ungrounded symbol(s)
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Executive Summary */}
            {ai && (
              <div className="space-y-1.5">
                <h3 className="text-xs font-semibold text-[#F1F5F9]">Impact Summary</h3>
                <p className="text-xs leading-relaxed text-[#94A3B8]">{ai.executive_summary}</p>
              </div>
            )}

            {/* Blast Radius Counts */}
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg bg-[#0B1020]/70 border border-slate-800 p-2">
                <div className="text-lg font-bold tabular-nums text-[#38BDF8]">
                  {blast_radius.affected_apis.length}
                </div>
                <div className="text-[11px] text-[#94A3B8]">APIs</div>
              </div>
              <div className="rounded-lg bg-[#0B1020]/70 border border-slate-800 p-2">
                <div className="text-lg font-bold tabular-nums text-[#FBBF24]">
                  {blast_radius.affected_db_models.length}
                </div>
                <div className="text-[11px] text-[#94A3B8]">DB Models</div>
              </div>
              <div className="rounded-lg bg-[#0B1020]/70 border border-slate-800 p-2">
                <div className="text-lg font-bold tabular-nums text-[#C084FC]">
                  {blast_radius.affected_ui_components.length}
                </div>
                <div className="text-[11px] text-[#94A3B8]">UI / Clients</div>
              </div>
            </div>

            {/* Breaking Changes */}
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-[#F1F5F9]">
                Breaking Changes ({ai?.breaking_changes.length ?? 0})
              </h3>
              {ai && ai.breaking_changes.length > 0 ? (
                <div className="space-y-2">
                  {ai.breaking_changes.map((bc, idx) => (
                    <button
                      key={`${bc.affected_node_id}-${idx}`}
                      type="button"
                      onClick={() => onFocusNode(bc.affected_node_id)}
                      className="w-full text-left rounded-lg bg-[#0B1020]/75 border border-slate-700/70 hover:border-[#38BDF8]/60 p-2.5 transition-colors group"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded px-1.5 py-0.5 text-[10px] font-semibold bg-slate-800 text-[#F1F5F9]">
                          {bc.category}
                        </span>
                        <span
                          className={`text-[10px] font-semibold ${
                            bc.severity === "HIGH"
                              ? "text-[#FB7185]"
                              : bc.severity === "MEDIUM"
                              ? "text-[#FBBF24]"
                              : "text-[#38BDF8]"
                          }`}
                        >
                          {bc.severity}
                        </span>
                      </div>
                      <div className="mt-1.5 font-mono text-[11px] text-[#38BDF8] truncate flex items-center justify-between">
                        <span className="truncate">{bc.affected_node_id}</span>
                        <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-60 group-hover:translate-x-0.5 transition-transform" />
                      </div>
                      <p className="mt-1 text-xs text-[#94A3B8] leading-snug">{bc.reason}</p>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#64748B]">No breaking changes flagged for this diff.</p>
              )}
            </div>
          </>
        )}

        {activeTab === "diff" && (
          <div className="space-y-3">
            {diff_hunks.length === 0 ? (
              <p className="text-xs text-[#64748B]">No modified file hunks parsed.</p>
            ) : (
              diff_hunks.map((file) => (
                <div
                  key={file.file_path}
                  className="rounded-lg bg-[#0B1020]/80 border border-slate-700/70 p-3 space-y-2"
                >
                  <div className="font-mono text-xs font-medium text-[#F1F5F9] break-all">
                    {file.file_path}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {file.modified_symbols.map((sym) => (
                      <button
                        key={sym}
                        type="button"
                        onClick={() => onFocusNode(sym)}
                        className="rounded bg-[#FB7185]/15 border border-[#FB7185]/35 px-2 py-0.5 font-mono text-[11px] text-[#FB7185] hover:bg-[#FB7185]/25 transition-colors"
                      >
                        {sym.split("::")[1] ?? sym}
                      </button>
                    ))}
                  </div>
                  <div className="space-y-1.5">
                    {file.hunks.map((hunk, i) => (
                      <div
                        key={i}
                        className="rounded bg-[#11182C] px-2.5 py-1.5 font-mono text-[11px] text-[#94A3B8] border border-slate-800 tabular-nums"
                      >
                        <div>
                          @@ L{hunk.start_line}–L{hunk.end_line} @@
                        </div>
                        {hunk.removed_lines.length > 0 && (
                          <div className="text-[#FB7185]">
                            - removed lines: {hunk.removed_lines.join(", ")}
                          </div>
                        )}
                        {hunk.added_lines.length > 0 && (
                          <div className="text-[#34D399]">
                            + added lines: {hunk.added_lines.join(", ")}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === "tests" && (
          <div className="space-y-4">
            {/* Uncovered Nodes */}
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-[#F1F5F9]">
                Uncovered Impacted Nodes ({blast_radius.uncovered_impacted_nodes.length})
              </h3>
              {blast_radius.uncovered_impacted_nodes.length === 0 ? (
                <p className="text-xs text-[#34D399]">
                  All impacted production symbols have test coverage.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {blast_radius.uncovered_impacted_nodes.map((node) => (
                    <button
                      key={node.id}
                      type="button"
                      onClick={() => onFocusNode(node.id)}
                      className="w-full text-left flex items-center justify-between gap-2 rounded-lg bg-[#F43F5E]/10 border border-dashed border-[#F43F5E]/50 px-2.5 py-1.5 hover:bg-[#F43F5E]/15 transition-colors"
                    >
                      <span className="font-mono text-[11px] text-[#F1F5F9] truncate">
                        {node.qualified_name}
                      </span>
                      <span className="shrink-0 text-[10px] font-medium text-[#FB7185]">
                        {node.layer}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Suggested Tests */}
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-[#F1F5F9]">
                Suggested Tests ({ai?.suggested_tests.length ?? 0})
              </h3>
              {ai && ai.suggested_tests.length > 0 ? (
                <div className="space-y-3">
                  {ai.suggested_tests.map((test, idx) => {
                    const key = `${test.target_node_id}-${idx}`;
                    return (
                      <div
                        key={key}
                        className="rounded-lg bg-[#0B1020]/85 border border-slate-700/70 p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase bg-[#38BDF8]/15 text-[#38BDF8]">
                            {test.test_type}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopy(key, test.code_stub)}
                            className="inline-flex items-center gap-1 text-[11px] text-[#94A3B8] hover:text-[#F1F5F9]"
                          >
                            {copiedId === key ? (
                              <>
                                <Check className="h-3 w-3 text-[#34D399]" />
                                Copied
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" />
                                Copy
                              </>
                            )}
                          </button>
                        </div>
                        <div className="text-xs font-medium text-[#F1F5F9]">{test.title}</div>
                        <pre className="overflow-x-auto rounded bg-[#11182C] p-2.5 font-mono text-[11px] text-[#CBD5E1] border border-slate-800">
                          <code>{test.code_stub}</code>
                        </pre>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-[#64748B]">No additional test stubs suggested.</p>
              )}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
