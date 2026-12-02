import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { ArrowRight, BarChart3, CheckCircle2, ShieldAlert, Terminal } from "lucide-react";
import { TopCommandBar } from "../components/TopCommandBar";
import { fetchEvalSummary, type EvalSummaryResponse } from "../services/api";

gsap.registerPlugin(useGSAP, ScrollTrigger);

const CANVAS_W = 640;
const CANVAS_H = 400;
const NODE_HALF_W = 86; // Half of 26.875% width in 640px coordinate space

interface RippleNode {
  id: string;
  label: string;
  sublabel: string;
  layer: string;
  hop: string;
  color: string;
  uncovered?: boolean;
  cx: number;
  cy: number;
  connectedTo: string[];
}

const RIPPLE_NODES: RippleNode[] = [
  {
    id: "process_payment",
    label: "process_payment()",
    sublabel: "payment_service.py",
    layer: "SERVICE",
    hop: "Hop 0",
    color: "#FB7185",
    cx: 108,
    cy: 200,
    connectedTo: ["checkout_endpoint", "get_invoice", "test_payment"],
  },
  {
    id: "checkout_endpoint",
    label: "POST /checkout",
    sublabel: "checkout_routes.py",
    layer: "API",
    hop: "Hop 1",
    color: "#FBBF24",
    cx: 320,
    cy: 86,
    connectedTo: ["process_payment", "checkout_form"],
  },
  {
    id: "get_invoice",
    label: "GET /invoices/{id}",
    sublabel: "invoice_routes.py",
    layer: "API",
    hop: "Hop 1",
    color: "#FBBF24",
    cx: 320,
    cy: 200,
    connectedTo: ["process_payment"],
  },
  {
    id: "test_payment",
    label: "test_payment.py",
    sublabel: "tests/test_payment.py",
    layer: "TEST",
    hop: "Covered",
    color: "#34D399",
    cx: 320,
    cy: 314,
    connectedTo: ["process_payment"],
  },
  {
    id: "checkout_form",
    label: "<CheckoutForm />",
    sublabel: "CheckoutForm.tsx",
    layer: "UI",
    hop: "Hop 2+",
    color: "#38BDF8",
    uncovered: true,
    cx: 532,
    cy: 86,
    connectedTo: ["checkout_endpoint"],
  },
];

const RIPPLE_EDGES = [
  { id: "e1", from: "process_payment", to: "checkout_endpoint", color: "#FBBF24", dashed: false },
  { id: "e2", from: "process_payment", to: "get_invoice", color: "#FBBF24", dashed: false },
  { id: "e3", from: "checkout_endpoint", to: "checkout_form", color: "#38BDF8", dashed: false },
  { id: "e4", from: "process_payment", to: "test_payment", color: "#34D399", dashed: true },
];

const TRACE_STAGES = [
  {
    step: "01",
    title: "Diff Parsed",
    detail: "Modified line ranges resolve directly to exact symbols, signatures, and models.",
  },
  {
    step: "02",
    title: "Dependency Path Mapped",
    detail: "Cross-layer call edges trace impact from database models through services and APIs to UI.",
  },
  {
    step: "03",
    title: "Uncovered Gaps Flagged",
    detail: "Production endpoints and components with zero incoming test coverage are surfaced immediately.",
  },
  {
    step: "04",
    title: "Risk & Test Stubs Ready",
    detail: "Composite risk scores and targeted test stubs are grounded strictly in verified graph nodes.",
  },
];

export function LandingPage() {
  const containerRef = useRef<HTMLDivElement>(null);
  const tracePinRef = useRef<HTMLDivElement>(null);

  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [activeStage, setActiveStage] = useState<number>(0);
  const [evalSummary, setEvalSummary] = useState<EvalSummaryResponse | null>(null);
  const [evalOffline, setEvalOffline] = useState(false);

  useEffect(() => {
    fetchEvalSummary()
      .then(setEvalSummary)
      .catch(() => setEvalOffline(true));
  }, []);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add("(prefers-reduced-motion: no-preference)", () => {
        // 1. Hero entrance using fromTo + clearProps so React StrictMode never traps opacity at 0
        const heroTl = gsap.timeline({ defaults: { ease: "power3.out" } });

        heroTl
          .fromTo(
            ".hero-line-inner",
            { yPercent: 105, opacity: 0 },
            {
              yPercent: 0,
              opacity: 1,
              duration: 0.7,
              stagger: 0.08,
              clearProps: "transform,opacity",
            }
          )
          .fromTo(
            ".hero-support",
            { opacity: 0, y: 14 },
            {
              opacity: 1,
              y: 0,
              duration: 0.55,
              stagger: 0.07,
              clearProps: "transform,opacity",
            },
            "-=0.4"
          )
          .fromTo(
            ".ripple-node",
            { opacity: 0, scale: 0.94 },
            {
              opacity: 1,
              scale: 1,
              duration: 0.45,
              stagger: 0.05,
              ease: "power2.out",
              clearProps: "transform,opacity",
            },
            "-=0.35"
          );

        // 2. Pinned Cross-Layer Impact Trace ScrollTrigger (desktop only so mobile never clips)
        mm.add("(min-width: 1024px)", () => {
          const traceTl = gsap.timeline({
            scrollTrigger: {
              trigger: tracePinRef.current,
              start: "top top",
              end: "+=1200",
              pin: true,
              scrub: 0.6,
              onUpdate: (self) => {
                const stageIdx = Math.min(3, Math.floor(self.progress * 4));
                setActiveStage(stageIdx);
              },
            },
          });

          traceTl
            .fromTo(
              ".trace-edge-1",
              { strokeDashoffset: 200 },
              { strokeDashoffset: 0, duration: 1, ease: "none" }
            )
            .fromTo(
              ".trace-node-1",
              { opacity: 0.45, scale: 0.97 },
              { opacity: 1, scale: 1, duration: 0.6 },
              "<"
            )
            .fromTo(
              ".trace-edge-2",
              { strokeDashoffset: 200 },
              { strokeDashoffset: 0, duration: 1, ease: "none" }
            )
            .fromTo(
              ".trace-node-2",
              { opacity: 0.45, scale: 0.97 },
              { opacity: 1, scale: 1, duration: 0.6 },
              "<"
            )
            .fromTo(
              ".trace-edge-3",
              { strokeDashoffset: 200 },
              { strokeDashoffset: 0, duration: 1, ease: "none" }
            )
            .fromTo(
              ".trace-node-3",
              { opacity: 0.45, scale: 0.97 },
              { opacity: 1, scale: 1, duration: 0.6 },
              "<"
            )
            .fromTo(
              ".trace-gap-ring",
              { opacity: 0.45 },
              { opacity: 1, duration: 0.7 },
              "-=0.3"
            )
            .fromTo(
              ".trace-output-card",
              { opacity: 0.45, y: 10 },
              { opacity: 1, y: 0, duration: 0.7 }
            );
        });

        // 3. Benchmark strip subtle entrance (fromTo guarantees final opacity: 1)
        gsap.fromTo(
          ".eval-strip-card",
          { opacity: 0, y: 18 },
          {
            opacity: 1,
            y: 0,
            duration: 0.6,
            stagger: 0.1,
            ease: "power2.out",
            clearProps: "transform,opacity",
            scrollTrigger: {
              trigger: ".eval-strip-section",
              start: "top 85%",
              once: true,
            },
          }
        );

        ScrollTrigger.refresh();
      });

      return () => mm.revert();
    },
    { scope: containerRef }
  );

  const isNodeActive = (node: RippleNode) => {
    if (!hoveredNodeId) return true;
    if (node.id === hoveredNodeId) return true;
    return node.connectedTo.includes(hoveredNodeId);
  };

  const isEdgeActive = (from: string, to: string) => {
    if (!hoveredNodeId) return true;
    return from === hoveredNodeId || to === hoveredNodeId;
  };

  const nodePosMap = new Map(RIPPLE_NODES.map((n) => [n.id, n]));

  return (
    <div ref={containerRef} className="min-h-screen overflow-x-clip blueprint-grid text-[#F1F5F9]">
      <TopCommandBar />

      {/* 1. HERO — FULL-BLEED SPATIAL BLUEPRINT */}
      <section className="relative min-h-screen flex items-center pt-24 pb-16 px-4 sm:px-8 overflow-hidden">
        <div className="max-w-7xl mx-auto w-full grid grid-cols-1 lg:grid-cols-12 gap-10 xl:gap-14 items-center">
          {/* Left Copy */}
          <div className="lg:col-span-5 space-y-5">
            <div className="hero-support font-mono text-xs tracking-[0.14em] uppercase text-[#38BDF8]">
              CHANGE IMPACT INTELLIGENCE
            </div>

            <h1 className="font-display text-4xl lg:text-5xl xl:text-[56px] font-bold leading-[1.06] tracking-[-0.03em] text-[#F1F5F9]">
              <span className="block overflow-hidden">
                <span className="hero-line-inner block">See every downstream</span>
              </span>
              <span className="block overflow-hidden">
                <span className="hero-line-inner block">break before you merge.</span>
              </span>
            </h1>

            <p className="hero-support font-sans text-base sm:text-lg text-[#94A3B8] leading-relaxed max-w-lg">
              DiffGraph maps pull request changes onto your full-stack dependency graph—tracing
              multi-hop callers, surfacing untested endpoints, and grounding every alert in real
              code paths.
            </p>

            <div className="hero-support flex flex-wrap items-center gap-3 pt-2">
              <Link
                to="/analyzer"
                className="inline-flex items-center gap-2 rounded-xl bg-[#38BDF8] px-5 py-3 text-sm font-semibold text-[#0B1020] hover:bg-[#7DD3FC] transition-colors"
              >
                Open Analyzer
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/evals"
                className="glass-panel inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-medium text-[#F1F5F9] hover:border-[#38BDF8]/60 hover:text-[#38BDF8] transition-colors"
              >
                <BarChart3 className="h-4 w-4 text-[#38BDF8]" />
                View Benchmarks
              </Link>
            </div>
          </div>

          {/* Right Interactive Blast-Radius Ripple Blueprint */}
          <div className="lg:col-span-7">
            <div className="glass-panel rounded-2xl p-4 sm:p-5 overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 border-b border-slate-800/80 text-xs">
                <span className="font-mono text-[#94A3B8]">
                  blast-radius // hover a symbol to trace its path
                </span>
                <div className="flex items-center gap-3 text-[11px] font-mono">
                  <span className="inline-flex items-center gap-1.5 text-[#FB7185]">
                    <span className="h-2 w-2 rounded-full bg-[#FB7185]" />
                    Hop 0
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[#FBBF24]">
                    <span className="h-2 w-2 rounded-full bg-[#FBBF24]" />
                    Hop 1
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[#38BDF8]">
                    <span className="h-2 w-2 rounded-full bg-[#38BDF8]" />
                    Hop 2+
                  </span>
                </div>
              </div>

              {/* Unified 640x400 Coordinate Space — Zero Scrollbars */}
              <div className="relative mt-4 w-full aspect-[16/10] overflow-hidden">
                <svg
                  viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`}
                  className="absolute inset-0 h-full w-full pointer-events-none"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  {RIPPLE_EDGES.map((edge) => {
                    const fromNode = nodePosMap.get(edge.from);
                    const toNode = nodePosMap.get(edge.to);
                    if (!fromNode || !toNode) return null;
                    const x1 = fromNode.cx + NODE_HALF_W;
                    const y1 = fromNode.cy;
                    const x2 = toNode.cx - NODE_HALF_W;
                    const y2 = toNode.cy;
                    const mx = (x1 + x2) / 2;
                    const active = isEdgeActive(edge.from, edge.to);
                    return (
                      <path
                        key={edge.id}
                        d={`M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`}
                        fill="none"
                        stroke={edge.color}
                        strokeWidth={active ? 2 : 1.3}
                        strokeDasharray={edge.dashed ? "5 5" : undefined}
                        opacity={active ? 0.92 : 0.18}
                        className="transition-opacity duration-200"
                      />
                    );
                  })}
                </svg>

                {RIPPLE_NODES.map((node) => {
                  const active = isNodeActive(node);
                  return (
                    <div
                      key={node.id}
                      role="button"
                      tabIndex={0}
                      aria-label={`${node.label} (${node.layer}, ${node.hop})`}
                      onMouseEnter={() => setHoveredNodeId(node.id)}
                      onMouseLeave={() => setHoveredNodeId(null)}
                      onFocus={() => setHoveredNodeId(node.id)}
                      onBlur={() => setHoveredNodeId(null)}
                      style={{
                        left: `${(node.cx / CANVAS_W) * 100}%`,
                        top: `${(node.cy / CANVAS_H) * 100}%`,
                        width: `${((NODE_HALF_W * 2) / CANVAS_W) * 100}%`,
                      }}
                      className={`ripple-node absolute -translate-x-1/2 -translate-y-1/2 rounded-xl bg-[#11182C]/95 px-2.5 py-2 sm:px-3 sm:py-2.5 cursor-pointer transition-all duration-200 hover:-translate-y-[54%] ${
                        node.uncovered
                          ? "border border-dashed border-[#F43F5E]/85"
                          : "border border-slate-700/80"
                      } ${active ? "opacity-100" : "opacity-25"}`}
                    >
                      <div className="flex items-center justify-between gap-1 text-[9px] sm:text-[10px] mb-1">
                        <span className="font-mono font-semibold text-[#94A3B8]">{node.layer}</span>
                        <span
                          className="font-mono rounded px-1.5 py-0.5 font-semibold"
                          style={{
                            backgroundColor: `${node.color}22`,
                            color: node.color,
                          }}
                        >
                          {node.hop}
                        </span>
                      </div>
                      <div className="font-mono text-[11px] sm:text-xs font-medium text-[#F1F5F9] truncate">
                        {node.label}
                      </div>
                      <div className="mt-0.5 flex items-center justify-between gap-1">
                        <span className="font-mono text-[9px] sm:text-[10px] text-[#64748B] truncate">
                          {node.sublabel}
                        </span>
                        {node.uncovered && (
                          <span className="shrink-0 font-mono text-[8px] sm:text-[9px] font-semibold uppercase text-[#FB7185]">
                            UNCOVERED
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. PINNED / SCRUBBED SCROLL SCENE — CROSS-LAYER IMPACT TRACE */}
      <section
        ref={tracePinRef}
        className="lg:min-h-screen flex items-center py-20 px-4 sm:px-8 border-t border-slate-800/70"
      >
        <div className="max-w-7xl mx-auto w-full space-y-10">
          <div className="max-w-2xl space-y-2">
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#F1F5F9]">
              From raw diff to verified test plan
            </h2>
            <p className="font-sans text-sm sm:text-base text-[#94A3B8]">
              Every pull request is traced across four deterministic layers before any risk
              summary is synthesized.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            {/* Left 4-stage timeline */}
            <div className="lg:col-span-5 space-y-3">
              {TRACE_STAGES.map((stage, idx) => {
                const isCurrent = activeStage === idx;
                return (
                  <div
                    key={stage.step}
                    className={`rounded-xl p-4 border transition-colors duration-200 ${
                      isCurrent
                        ? "glass-panel border-[#38BDF8]/60"
                        : "bg-[#11182C]/45 border-slate-800/70 opacity-65"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-xs font-semibold text-[#38BDF8]">
                        {stage.step}
                      </span>
                      <h3 className="font-display text-base font-semibold text-[#F1F5F9]">
                        {stage.title}
                      </h3>
                    </div>
                    <p className="mt-1.5 font-sans text-xs text-[#94A3B8] leading-relaxed pl-7">
                      {stage.detail}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Right Animated Cross-Layer Diagram */}
            <div className="lg:col-span-7 glass-panel rounded-2xl p-6 space-y-6">
              <div className="relative flex flex-col sm:flex-row items-center justify-between gap-4">
                {[
                  { cls: "trace-node-0", layer: "DB_MODEL", name: "Payment", hop: "Hop 0", color: "#FB7185" },
                  { cls: "trace-node-1", layer: "SERVICE", name: "process_payment", hop: "Hop 1", color: "#FBBF24" },
                  { cls: "trace-node-2", layer: "API", name: "/api/checkout", hop: "Hop 2", color: "#38BDF8" },
                  { cls: "trace-node-3", layer: "UI", name: "CheckoutForm", hop: "Hop 3", color: "#38BDF8" },
                ].map((item, idx) => (
                  <div key={item.name} className="flex items-center gap-2 w-full sm:w-auto">
                    <div
                      className={`${item.cls} w-full sm:w-32 rounded-xl bg-[#0B1020] p-3 border border-slate-700/80`}
                    >
                      <div className="flex items-center justify-between text-[10px] mb-1">
                        <span className="font-mono text-[#94A3B8]">{item.layer}</span>
                        <span style={{ color: item.color }} className="font-mono font-semibold">
                          {item.hop}
                        </span>
                      </div>
                      <div className="font-mono text-xs font-medium text-[#F1F5F9] truncate">
                        {item.name}
                      </div>
                    </div>

                    {idx < 3 && (
                      <svg
                        width="28"
                        height="16"
                        viewBox="0 0 28 16"
                        className="hidden sm:block shrink-0"
                        aria-hidden="true"
                      >
                        <line
                          x1="0"
                          y1="8"
                          x2="26"
                          y2="8"
                          stroke="#38BDF8"
                          strokeWidth="2"
                          strokeDasharray="200"
                          className={`trace-edge-${idx + 1}`}
                        />
                      </svg>
                    )}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div className="trace-gap-ring rounded-xl bg-[#F43F5E]/10 border border-dashed border-[#F43F5E]/70 p-4 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#FB7185]">
                    <ShieldAlert className="h-4 w-4" />
                    Uncovered Production Gap
                  </div>
                  <div className="font-mono text-xs text-[#F1F5F9] break-all">
                    backend/api/checkout_routes.py::refund_endpoint
                  </div>
                  <p className="font-sans text-[11px] text-[#94A3B8]">
                    Zero incoming test edges detected in the dependency graph.
                  </p>
                </div>

                <div className="trace-output-card rounded-xl bg-[#0B1020] border border-slate-700/80 p-4 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#34D399]">
                    <Terminal className="h-4 w-4" />
                    Grounded Test Stub
                  </div>
                  <pre className="font-mono text-[11px] text-[#CBD5E1] overflow-x-auto">
                    <code>{`def test_refund_endpoint_impact():\n    # verify updated payment field`}</code>
                  </pre>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. VERIFIED BENCHMARK STRIP (LIVE DATA) */}
      <section className="eval-strip-section py-20 px-4 sm:px-8 border-t border-slate-800/70">
        <div className="max-w-7xl mx-auto space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-2">
              <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#F1F5F9]">
                Measured against ungrounded review
              </h2>
              <p className="font-sans text-sm text-[#94A3B8]">
                Live evaluation metrics served directly from the benchmark suite.
              </p>
            </div>
            <Link
              to="/evals"
              className="inline-flex items-center gap-2 text-xs font-semibold text-[#38BDF8] hover:text-[#7DD3FC]"
            >
              Inspect full benchmark
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {evalSummary ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="eval-strip-card glass-panel rounded-2xl p-6 space-y-4">
                <div className="text-sm font-medium text-[#94A3B8]">Raw-Diff Review</div>
                <div className="grid grid-cols-3 gap-4">
                  <div>
                    <div className="text-[11px] text-[#64748B]">Multi-hop Recall</div>
                    <div className="mt-1 font-display text-2xl font-bold tabular-nums text-[#F1F5F9]">
                      {evalSummary.llm_only.multi_hop_impact_recall_pct}%
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#64748B]">Hallucination Rate</div>
                    <div className="mt-1 font-display text-2xl font-bold tabular-nums text-[#FB7185]">
                      {evalSummary.llm_only.hallucinated_symbol_rate_pct}%
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#64748B]">Avg Latency</div>
                    <div className="mt-1 font-display text-2xl font-bold tabular-nums text-[#F1F5F9]">
                      {evalSummary.llm_only.avg_latency_ms}ms
                    </div>
                  </div>
                </div>
              </div>

              <div className="eval-strip-card glass-panel rounded-2xl p-6 space-y-4 border-[#38BDF8]/40">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-[#F1F5F9]">DiffGraph</span>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-[#34D399]">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {evalSummary.total_cases} labeled PRs
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-4">
                  <div>
                    <div className="text-[11px] text-[#94A3B8]">Multi-hop Recall</div>
                    <div className="mt-1 font-display text-2xl font-bold tabular-nums text-[#38BDF8]">
                      {evalSummary.diffgraph.multi_hop_impact_recall_pct}%
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#94A3B8]">Hallucination Rate</div>
                    <div className="mt-1 font-display text-2xl font-bold tabular-nums text-[#34D399]">
                      {evalSummary.diffgraph.hallucinated_symbol_rate_pct}%
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#94A3B8]">Avg Latency</div>
                    <div className="mt-1 font-display text-2xl font-bold tabular-nums text-[#38BDF8]">
                      {evalSummary.diffgraph.avg_latency_ms}ms
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="glass-panel rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
              <span className="font-sans text-sm text-[#94A3B8]">
                {evalOffline
                  ? "Backend benchmark service is offline. Start the API server to view live metrics."
                  : "Loading live benchmark metrics..."}
              </span>
              <Link
                to="/evals"
                className="rounded-lg bg-[#11182C] border border-slate-700 px-3.5 py-2 text-xs font-medium text-[#F1F5F9] hover:border-[#38BDF8]/60"
              >
                Open Benchmarks
              </Link>
            </div>
          )}
        </div>
      </section>

      {/* 4. MINIMAL BLUEPRINT FOOTER */}
      <footer className="border-t border-slate-800/80 py-10 px-4 sm:px-8">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            <span className="font-display text-base font-semibold text-[#F1F5F9]">DiffGraph</span>
            <div className="flex items-center gap-4 text-xs text-[#94A3B8]">
              <Link to="/analyzer" className="hover:text-[#F1F5F9] transition-colors">
                Analyzer
              </Link>
              <Link to="/evals" className="hover:text-[#F1F5F9] transition-colors">
                Benchmarks
              </Link>
            </div>
          </div>

          <Link
            to="/analyzer"
            className="inline-flex items-center gap-2 rounded-xl bg-[#38BDF8] px-4 py-2 text-xs font-semibold text-[#0B1020] hover:bg-[#7DD3FC] transition-colors"
          >
            Analyze a Pull Request
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </footer>
    </div>
  );
}
