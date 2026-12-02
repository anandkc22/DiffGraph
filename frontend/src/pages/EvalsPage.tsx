import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Loader2, ShieldCheck } from "lucide-react";
import { TopCommandBar } from "../components/TopCommandBar";
import { fetchEvalSummary, type EvalSummaryResponse } from "../services/api";

interface MetricRowProps {
  label: string;
  unit: string;
  llmValue: number;
  dgValue: number;
  maxValue: number;
  lowerIsBetter?: boolean;
}

function MetricComparisonRow({
  label,
  unit,
  llmValue,
  dgValue,
  maxValue,
  lowerIsBetter = false,
}: MetricRowProps) {
  const llmWidth = Math.max(2, Math.min(100, (llmValue / maxValue) * 100));
  const dgWidth = Math.max(2, Math.min(100, (dgValue / maxValue) * 100));

  return (
    <div className="glass-panel rounded-xl p-5 space-y-4">
      <div className="flex items-center justify-between gap-4">
        <h3 className="font-display text-base font-semibold text-[#F1F5F9]">{label}</h3>
        <span className="text-xs text-[#64748B]">
          {lowerIsBetter ? "Lower is better" : "Higher is better"}
        </span>
      </div>

      <div className="space-y-3">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#94A3B8]">Raw-Diff Review</span>
            <span className="font-mono font-semibold tabular-nums text-[#F1F5F9]">
              {llmValue}
              {unit}
            </span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-[#0B1020] overflow-hidden border border-slate-800">
            <div
              className="h-full rounded-full bg-slate-500 transition-all duration-500"
              style={{ width: `${llmWidth}%` }}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#38BDF8] font-medium">DiffGraph</span>
            <span className="font-mono font-semibold tabular-nums text-[#38BDF8]">
              {dgValue}
              {unit}
            </span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-[#0B1020] overflow-hidden border border-slate-800">
            <div
              className="h-full rounded-full bg-[#38BDF8] transition-all duration-500"
              style={{ width: `${dgWidth}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export function EvalsPage() {
  const [data, setData] = useState<EvalSummaryResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchEvalSummary()
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load benchmark"))
      .finally(() => setIsLoading(false));
  }, []);

  return (
    <div className="min-h-screen blueprint-grid pt-24 pb-16 px-4 sm:px-8">
      <TopCommandBar />

      <main className="max-w-7xl mx-auto space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-2">
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#F1F5F9]">
              Evaluation Benchmark
            </h1>
            <p className="text-sm text-[#94A3B8] max-w-2xl">
              Side-by-side comparison between ungrounded raw-diff review and graph-grounded
              DiffGraph analysis across labeled multi-hop breaking-change pull requests.
            </p>
          </div>
          <Link
            to="/analyzer"
            className="inline-flex items-center gap-2 rounded-lg bg-[#38BDF8] px-4 py-2 text-xs font-semibold text-[#0B1020] hover:bg-[#7DD3FC] transition-colors"
          >
            Open Analyzer
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {isLoading && (
          <div className="glass-panel rounded-xl p-8 flex items-center justify-center gap-3 text-sm text-[#94A3B8]">
            <Loader2 className="h-4 w-4 animate-spin text-[#38BDF8]" />
            Loading live benchmark results...
          </div>
        )}

        {error && (
          <div className="rounded-xl bg-[#F43F5E]/10 border border-[#F43F5E]/40 p-5 text-sm text-[#FB7185]">
            Could not load benchmark results ({error}).
          </div>
        )}

        {data && (
          <>
            {/* Side-by-side summary cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="glass-panel rounded-2xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-lg font-semibold text-[#94A3B8]">
                    Raw-Diff Review
                  </h2>
                  <span className="rounded-md bg-slate-800 px-2.5 py-1 text-xs text-[#94A3B8] tabular-nums">
                    {data.total_cases} cases
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-3 pt-2">
                  <div>
                    <div className="text-[11px] text-[#64748B]">Impact Recall</div>
                    <div className="mt-1 font-display text-2xl font-bold tabular-nums text-[#F1F5F9]">
                      {data.llm_only.multi_hop_impact_recall_pct}%
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#64748B]">Hallucination</div>
                    <div className="mt-1 font-display text-2xl font-bold tabular-nums text-[#FB7185]">
                      {data.llm_only.hallucinated_symbol_rate_pct}%
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#64748B]">Avg Latency</div>
                    <div className="mt-1 font-display text-2xl font-bold tabular-nums text-[#F1F5F9]">
                      {data.llm_only.avg_latency_ms}ms
                    </div>
                  </div>
                </div>
              </div>

              <div className="glass-panel rounded-2xl p-6 space-y-4 border-[#38BDF8]/40">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-lg font-semibold text-[#F1F5F9]">
                    DiffGraph (Graph-Grounded)
                  </h2>
                  <span className="inline-flex items-center gap-1 rounded-md bg-[#34D399]/15 border border-[#34D399]/35 px-2.5 py-1 text-xs font-medium text-[#34D399]">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Verified
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-3 pt-2">
                  <div>
                    <div className="text-[11px] text-[#94A3B8]">Impact Recall</div>
                    <div className="mt-1 font-display text-2xl font-bold tabular-nums text-[#38BDF8]">
                      {data.diffgraph.multi_hop_impact_recall_pct}%
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#94A3B8]">Hallucination</div>
                    <div className="mt-1 font-display text-2xl font-bold tabular-nums text-[#34D399]">
                      {data.diffgraph.hallucinated_symbol_rate_pct}%
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#94A3B8]">Avg Latency</div>
                    <div className="mt-1 font-display text-2xl font-bold tabular-nums text-[#38BDF8]">
                      {data.diffgraph.avg_latency_ms}ms
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Proportional Horizontal Bar Charts */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <MetricComparisonRow
                label="Multi-hop Impact Recall"
                unit="%"
                llmValue={data.llm_only.multi_hop_impact_recall_pct}
                dgValue={data.diffgraph.multi_hop_impact_recall_pct}
                maxValue={100}
              />
              <MetricComparisonRow
                label="Hallucinated Symbol Rate"
                unit="%"
                llmValue={data.llm_only.hallucinated_symbol_rate_pct}
                dgValue={data.diffgraph.hallucinated_symbol_rate_pct}
                maxValue={100}
                lowerIsBetter
              />
              <MetricComparisonRow
                label="Average Analysis Latency"
                unit=" ms"
                llmValue={data.llm_only.avg_latency_ms}
                dgValue={data.diffgraph.avg_latency_ms}
                maxValue={Math.max(data.llm_only.avg_latency_ms, data.diffgraph.avg_latency_ms, 1)}
                lowerIsBetter
              />
            </div>

            {data.notes && (
              <p className="text-xs text-[#64748B] border-t border-slate-800/80 pt-4">
                {data.notes}
              </p>
            )}
          </>
        )}
      </main>
    </div>
  );
}
