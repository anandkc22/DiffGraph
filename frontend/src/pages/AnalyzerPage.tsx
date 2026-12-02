import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type NodeTypes,
} from "@xyflow/react";
import { ArrowRight, FileCode2, GitPullRequest, Loader2 } from "lucide-react";
import { BlueprintNode } from "../components/BlueprintNode";
import { InspectorDrawer, type InspectorTab } from "../components/InspectorDrawer";
import { PasteDiffModal } from "../components/PasteDiffModal";
import { TopCommandBar } from "../components/TopCommandBar";
import {
  analyzeGitHubPr,
  analyzeRawDiff,
  analyzeSample,
  fetchSamples,
  type AnalysisResponse,
  type SamplePRInfo,
} from "../services/api";
import { buildLayoutedGraph, type HopFilter } from "../utils/graphLayout";

const nodeTypes: NodeTypes = {
  blueprintNode: BlueprintNode,
};

function AnalyzerCanvas() {
  const { fitView, setCenter } = useReactFlow();

  const [samples, setSamples] = useState<SamplePRInfo[]>([]);
  const [samplesError, setSamplesError] = useState<string | null>(null);
  const [activeSampleId, setActiveSampleId] = useState<string | null>(null);

  const [analysis, setAnalysis] = useState<AnalysisResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [hopFilter, setHopFilter] = useState<HopFilter>("ALL");
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [activeTab, setActiveTab] = useState<InspectorTab>("risk");
  const [diffModalOpen, setDiffModalOpen] = useState(false);

  useEffect(() => {
    fetchSamples()
      .then(setSamples)
      .catch((err) => setSamplesError(err instanceof Error ? err.message : "Failed to load samples"));
  }, []);

  const applyAnalysisResult = useCallback(
    (result: AnalysisResponse) => {
      setAnalysis(result);
      setSelectedNodeId(null);
      setHopFilter("ALL");
      setDrawerOpen(true);
      setActiveTab("risk");
      requestAnimationFrame(() => {
        fitView({ padding: 0.2, duration: 400 });
      });
    },
    [fitView]
  );

  const handleSelectSample = useCallback(
    async (sampleId: string) => {
      setIsLoading(true);
      setError(null);
      setActiveSampleId(sampleId);
      try {
        const result = await analyzeSample(sampleId);
        applyAnalysisResult(result);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to analyze sample PR");
      } finally {
        setIsLoading(false);
      }
    },
    [applyAnalysisResult]
  );

  const handleAnalyzeDiff = useCallback(
    async (rawDiff: string) => {
      setIsLoading(true);
      setError(null);
      setActiveSampleId(null);
      try {
        const result = await analyzeRawDiff(rawDiff);
        setDiffModalOpen(false);
        applyAnalysisResult(result);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to analyze diff");
      } finally {
        setIsLoading(false);
      }
    },
    [applyAnalysisResult]
  );

  const handleAnalyzeGithub = useCallback(
    async (repoUrl: string, prNumber: number) => {
      setIsLoading(true);
      setError(null);
      setActiveSampleId(null);
      try {
        const result = await analyzeGitHubPr(repoUrl, prNumber);
        applyAnalysisResult(result);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to analyze GitHub PR");
      } finally {
        setIsLoading(false);
      }
    },
    [applyAnalysisResult]
  );

  const layouted = useMemo(() => {
    if (!analysis) return { nodes: [], edges: [] };
    return buildLayoutedGraph(
      analysis.graph.nodes,
      analysis.graph.edges,
      analysis.blast_radius,
      hopFilter,
      selectedNodeId
    );
  }, [analysis, hopFilter, selectedNodeId]);

  const handleFocusNode = useCallback(
    (nodeId: string) => {
      setSelectedNodeId(nodeId);
      setDrawerOpen(true);
      const target = layouted.nodes.find((n) => n.id === nodeId);
      if (target) {
        setCenter(target.position.x + 124, target.position.y + 48, {
          zoom: 1.05,
          duration: 350,
        });
      }
    },
    [layouted.nodes, setCenter]
  );

  return (
    <div className="relative h-screen w-screen overflow-hidden blueprint-grid">
      <TopCommandBar
        samples={samples}
        activeSampleId={activeSampleId}
        isLoading={isLoading}
        onSelectSample={handleSelectSample}
        onOpenDiffModal={() => setDiffModalOpen(true)}
        onAnalyzeGithub={handleAnalyzeGithub}
      />

      {/* Error Toast */}
      {error && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-30 rounded-xl bg-[#F43F5E]/15 border border-[#F43F5E]/50 px-4 py-2.5 text-xs text-[#FB7185] backdrop-blur-md">
          {error}
        </div>
      )}

      {/* Loading Overlay */}
      {isLoading && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0B1020]/60 backdrop-blur-xs">
          <div className="glass-panel rounded-xl px-5 py-3.5 flex items-center gap-3 text-sm text-[#F1F5F9]">
            <Loader2 className="h-4 w-4 animate-spin text-[#38BDF8]" />
            Mapping dependency graph & computing blast radius...
          </div>
        </div>
      )}

      {/* Empty State */}
      {!analysis ? (
        <main className="h-full w-full flex items-center justify-center px-6 pt-16">
          <div className="max-w-4xl w-full space-y-6">
            <div className="text-center space-y-2">
              <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#F1F5F9]">
                Inspect a Pull Request’s Blast Radius
              </h1>
              <p className="text-sm text-[#94A3B8] max-w-xl mx-auto">
                Select a bundled sample PR below, paste a unified diff, or enter any public GitHub PR
                to trace multi-hop impact across models, services, APIs, UI, and tests.
              </p>
            </div>

            {samplesError ? (
              <div className="rounded-xl bg-[#F43F5E]/10 border border-[#F43F5E]/40 p-4 text-center text-xs text-[#FB7185]">
                Could not reach backend API ({samplesError}). Ensure the backend server is running.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {samples.map((sample) => (
                  <button
                    key={sample.id}
                    type="button"
                    onClick={() => handleSelectSample(sample.id)}
                    className="glass-panel text-left rounded-xl p-4 hover:border-[#38BDF8]/60 transition-colors group flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] text-[#38BDF8]">{sample.id}</span>
                        <ArrowRight className="h-3.5 w-3.5 text-[#64748B] group-hover:text-[#38BDF8] group-hover:translate-x-0.5 transition-all" />
                      </div>
                      <h2 className="font-display text-base font-semibold text-[#F1F5F9]">
                        {sample.title}
                      </h2>
                      <p className="text-xs text-[#94A3B8] leading-relaxed">{sample.description}</p>
                    </div>
                    <div className="flex flex-wrap gap-1 pt-2 border-t border-slate-800/80">
                      {sample.files_changed.map((f) => (
                        <span
                          key={f}
                          className="rounded bg-[#0B1020] px-1.5 py-0.5 font-mono text-[10px] text-[#94A3B8]"
                        >
                          {f.split("/").pop()}
                        </span>
                      ))}
                    </div>
                  </button>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDiffModalOpen(true)}
                className="inline-flex items-center gap-2 rounded-lg bg-[#11182C] border border-slate-700 px-4 py-2 text-xs font-medium text-[#F1F5F9] hover:border-[#38BDF8]/60"
              >
                <FileCode2 className="h-4 w-4 text-[#38BDF8]" />
                Paste Custom Unified Diff
              </button>
              <span className="inline-flex items-center gap-1.5 text-xs text-[#64748B]">
                <GitPullRequest className="h-3.5 w-3.5" />
                Or enter any public GitHub PR in the top bar
              </span>
            </div>
          </div>
        </main>
      ) : (
        <>
          {/* Interactive Graph Canvas */}
          <div className="h-full w-full pt-16">
            <ReactFlow
              nodes={layouted.nodes}
              edges={layouted.edges}
              nodeTypes={nodeTypes}
              onNodeClick={(_, node) => handleFocusNode(node.id)}
              onPaneClick={() => setSelectedNodeId(null)}
              minZoom={0.25}
              maxZoom={2}
              proOptions={{ hideAttribution: true }}
            >
              <Controls position="bottom-left" className="!mb-14 !ml-3" />
              <MiniMap
                position="bottom-left"
                className="!mb-14 !ml-14 hidden sm:block"
                nodeColor={(n) => {
                  const hop = (n.data as { hopDistance?: number | null })?.hopDistance;
                  if (hop === 0) return "#FB7185";
                  if (hop === 1) return "#FBBF24";
                  if (hop !== null && hop !== undefined) return "#38BDF8";
                  return "#334155";
                }}
              />
            </ReactFlow>
          </div>

          {/* Floating Bottom-Left Hop Filter Pills */}
          <div className="glass-panel fixed bottom-3 left-3 z-20 rounded-xl p-1 flex flex-wrap items-center gap-1">
            {[
              { id: "ALL" as const, label: "All" },
              { id: "HOP_0" as const, label: "Hop 0" },
              { id: "HOP_1" as const, label: "Hop 1" },
              { id: "HOP_2_PLUS" as const, label: "Hop 2+" },
              { id: "UNCOVERED" as const, label: "Uncovered Only" },
            ].map((pill) => {
              const active = hopFilter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setHopFilter(pill.id)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? "bg-[#38BDF8]/20 text-[#38BDF8] border border-[#38BDF8]/40"
                      : "text-[#94A3B8] hover:text-[#F1F5F9]"
                  }`}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>

          <InspectorDrawer
            analysis={analysis}
            selectedNodeId={selectedNodeId}
            activeTab={activeTab}
            isOpen={drawerOpen}
            onToggleOpen={() => setDrawerOpen((prev) => !prev)}
            onTabChange={setActiveTab}
            onFocusNode={handleFocusNode}
          />
        </>
      )}

      <PasteDiffModal
        isOpen={diffModalOpen}
        isLoading={isLoading}
        onClose={() => setDiffModalOpen(false)}
        onSubmit={handleAnalyzeDiff}
      />
    </div>
  );
}

export function AnalyzerPage() {
  return (
    <ReactFlowProvider>
      <AnalyzerCanvas />
    </ReactFlowProvider>
  );
}
