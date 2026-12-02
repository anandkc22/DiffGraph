export type NodeLayer = "API" | "SERVICE" | "DB_MODEL" | "UI" | "TEST";
export type NodeKind = "function" | "method" | "class" | "component" | "route" | "module";
export type EdgeType = "imports" | "calls" | "reads_model" | "tests";
export type RiskLevel = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
export type BreakingChangeCategory = "API_CONTRACT" | "DB_MIGRATION" | "SIGNATURE" | "UI_TYPE";
export type BreakingSeverity = "HIGH" | "MEDIUM" | "LOW";
export type SuggestedTestType = "unit" | "integration" | "e2e";

export interface GraphNode {
  id: string;
  name: string;
  qualified_name: string;
  file_path: string;
  layer: NodeLayer;
  kind: NodeKind;
  start_line: number;
  end_line: number;
  route_path?: string | null;
  http_method?: string | null;
  calls: string[];
  imports: string[];
}

export interface GraphEdge {
  source: string;
  target: string;
  edge_type: EdgeType;
}

export interface GraphPayload {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface DiffHunkRange {
  start_line: number;
  end_line: number;
  added_lines: number[];
  removed_lines: number[];
}

export interface ModifiedFileDiff {
  file_path: string;
  is_added: boolean;
  is_deleted: boolean;
  hunks: DiffHunkRange[];
  modified_symbols: string[];
}

export interface DiffSummary {
  files: ModifiedFileDiff[];
  modified_node_ids: string[];
}

export interface ImpactedNode {
  node: GraphNode;
  hop_distance: number;
  impact_path: string[];
}

export interface BlastRadius {
  changed_nodes: ImpactedNode[];
  direct_callers: ImpactedNode[];
  downstream_impacts: ImpactedNode[];
  affected_apis: GraphNode[];
  affected_db_models: GraphNode[];
  affected_ui_components: GraphNode[];
  covering_tests: GraphNode[];
  uncovered_impacted_nodes: GraphNode[];
  max_hop_depth: number;
}

export interface RiskBreakdown {
  hop_depth_score: number;
  api_impact_score: number;
  db_impact_score: number;
  ui_impact_score: number;
  test_gap_score: number;
}

export interface BreakingChange {
  category: BreakingChangeCategory;
  severity: BreakingSeverity;
  affected_node_id: string;
  reason: string;
}

export interface SuggestedTest {
  target_node_id: string;
  test_type: SuggestedTestType;
  title: string;
  code_stub: string;
}

export interface AISynthesisResult {
  executive_summary: string;
  breaking_changes: BreakingChange[];
  suggested_tests: SuggestedTest[];
  ai_semantic_severity_score: number;
  verified_grounding: boolean;
  dropped_hallucinated_node_ids: string[];
}

export interface RiskReport {
  deterministic_risk_score: number;
  composite_risk_score: number | null;
  risk_level: RiskLevel;
  breakdown: RiskBreakdown;
  summary_reasons: string[];
  ai_synthesis: AISynthesisResult | null;
}

export interface AnalysisResponse {
  repo_name: string;
  diff_summary: DiffSummary;
  diff_hunks: ModifiedFileDiff[];
  total_nodes: number;
  total_edges: number;
  nodes: GraphNode[];
  edges: GraphEdge[];
  graph: GraphPayload;
  blast_radius: BlastRadius;
  risk_report: RiskReport;
  latency_ms: number;
}

export interface SamplePRInfo {
  id: string;
  title: string;
  description: string;
  files_changed: string[];
}

export interface EvalMethodMetrics {
  method: string;
  multi_hop_impact_recall_pct: number;
  hallucinated_symbol_rate_pct: number;
  avg_latency_ms: number;
}

export interface EvalSummaryResponse {
  total_cases: number;
  llm_only: EvalMethodMetrics;
  diffgraph: EvalMethodMetrics;
  notes: string;
}

const API_BASE_URL = (import.meta.env.VITE_API_URL as string | undefined) || "http://localhost:8000";

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });

  if (!response.ok) {
    let detail = `Request failed (${response.status})`;
    try {
      const payload = (await response.json()) as { detail?: string };
      if (payload.detail) {
        detail = payload.detail;
      }
    } catch {
      // ignore non-JSON error body
    }
    throw new Error(detail);
  }

  return (await response.json()) as T;
}

export function fetchSamples(): Promise<SamplePRInfo[]> {
  return requestJson<SamplePRInfo[]>("/api/samples");
}

export function analyzeSample(samplePrId: string): Promise<AnalysisResponse> {
  return requestJson<AnalysisResponse>("/api/analyze/sample", {
    method: "POST",
    body: JSON.stringify({ sample_pr_id: samplePrId }),
  });
}

export function analyzeRawDiff(rawDiff: string): Promise<AnalysisResponse> {
  return requestJson<AnalysisResponse>("/api/analyze/diff", {
    method: "POST",
    body: JSON.stringify({ raw_diff: rawDiff }),
  });
}

export function analyzeGitHubPr(repoUrl: string, prNumber: number): Promise<AnalysisResponse> {
  return requestJson<AnalysisResponse>("/api/analyze/github", {
    method: "POST",
    body: JSON.stringify({ repo_url: repoUrl, pr_number: prNumber }),
  });
}

export function fetchEvalSummary(): Promise<EvalSummaryResponse> {
  return requestJson<EvalSummaryResponse>("/api/evals/summary");
}
