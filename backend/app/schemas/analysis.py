from __future__ import annotations

from typing import Literal, Optional
from pydantic import BaseModel, Field

NodeLayer = Literal["API", "SERVICE", "DB_MODEL", "UI", "TEST"]
NodeKind = Literal["function", "method", "class", "component", "route", "module"]
EdgeType = Literal["imports", "calls", "reads_model", "tests"]


class GraphNode(BaseModel):
    """A symbol or route node in the dependency graph."""

    id: str = Field(..., description="Unique identifier, e.g. 'file_path::symbol_name'")
    name: str = Field(..., description="Symbol or route name")
    qualified_name: str = Field(..., description="Qualified name within file, e.g. 'PaymentService.process_payment'")
    file_path: str = Field(..., description="Relative file path within the repository")
    layer: NodeLayer
    kind: NodeKind
    start_line: int = Field(..., ge=1)
    end_line: int = Field(..., ge=1)
    route_path: Optional[str] = Field(default=None, description="HTTP route path if FastAPI/API endpoint")
    http_method: Optional[str] = Field(default=None, description="HTTP method if FastAPI/API endpoint")
    calls: list[str] = Field(default_factory=list, description="Raw call expressions extracted from AST")
    imports: list[str] = Field(default_factory=list, description="Imports in the node's file")


class GraphEdge(BaseModel):
    """A directed dependency edge between two GraphNodes."""

    source: str = Field(..., description="Source node ID (caller/importer/tester)")
    target: str = Field(..., description="Target node ID (callee/imported/tested)")
    edge_type: EdgeType


class GraphPayload(BaseModel):
    """Serialized dependency graph nodes and edges."""

    nodes: list[GraphNode] = Field(default_factory=list)
    edges: list[GraphEdge] = Field(default_factory=list)


class DiffHunkRange(BaseModel):
    """Line range modified in a unified diff."""

    start_line: int = Field(..., ge=1)
    end_line: int = Field(..., ge=1)
    added_lines: list[int] = Field(default_factory=list)
    removed_lines: list[int] = Field(default_factory=list)


class ModifiedFileDiff(BaseModel):
    """Parsed diff information for a single modified file."""

    file_path: str
    is_added: bool = False
    is_deleted: bool = False
    hunks: list[DiffHunkRange] = Field(default_factory=list)
    modified_symbols: list[str] = Field(
        default_factory=list,
        description="Node IDs of symbols whose line ranges intersect the diff hunks",
    )


class DiffSummary(BaseModel):
    """Aggregate parsed diff output."""

    files: list[ModifiedFileDiff] = Field(default_factory=list)
    modified_node_ids: list[str] = Field(default_factory=list)


class ImpactedNode(BaseModel):
    """An impacted node with its BFS hop distance from changed nodes."""

    node: GraphNode
    hop_distance: int = Field(..., ge=0)
    impact_path: list[str] = Field(
        default_factory=list,
        description="Node ID path from changed node (hop 0) to this impacted node",
    )


class BlastRadius(BaseModel):
    """Multi-hop reverse-BFS blast radius computed from modified symbols."""

    changed_nodes: list[ImpactedNode] = Field(default_factory=list, description="Hop 0")
    direct_callers: list[ImpactedNode] = Field(default_factory=list, description="Hop 1")
    downstream_impacts: list[ImpactedNode] = Field(default_factory=list, description="Hop 2+")
    affected_apis: list[GraphNode] = Field(default_factory=list)
    affected_db_models: list[GraphNode] = Field(default_factory=list)
    affected_ui_components: list[GraphNode] = Field(default_factory=list)
    covering_tests: list[GraphNode] = Field(default_factory=list)
    uncovered_impacted_nodes: list[GraphNode] = Field(default_factory=list)
    max_hop_depth: int = Field(default=0, ge=0)


class RiskBreakdown(BaseModel):
    """Deterministic score breakdown (0-100)."""

    hop_depth_score: int = Field(..., ge=0, le=100)
    api_impact_score: int = Field(..., ge=0, le=100)
    db_impact_score: int = Field(..., ge=0, le=100)
    ui_impact_score: int = Field(..., ge=0, le=100)
    test_gap_score: int = Field(..., ge=0, le=100)


BreakingChangeCategory = Literal["API_CONTRACT", "DB_MIGRATION", "SIGNATURE", "UI_TYPE"]
BreakingSeverity = Literal["HIGH", "MEDIUM", "LOW"]
SuggestedTestType = Literal["unit", "integration", "e2e"]


class BreakingChange(BaseModel):
    """A single grounded breaking change identified by the AI synthesizer."""

    category: BreakingChangeCategory
    severity: BreakingSeverity
    affected_node_id: str
    reason: str


class SuggestedTest(BaseModel):
    """A concrete test recommendation targeting an uncovered impacted node."""

    target_node_id: str
    test_type: SuggestedTestType
    title: str
    code_stub: str


class LLMSynthesisOutput(BaseModel):
    """Raw structured output schema requested from Gemini."""

    executive_summary: str = Field(..., description="Concise 2-sentence impact summary.")
    breaking_changes: list[BreakingChange] = Field(default_factory=list)
    suggested_tests: list[SuggestedTest] = Field(default_factory=list)
    ai_semantic_severity_score: int = Field(
        ..., ge=0, le=100, description="AI semantic severity assessment (0-100)."
    )


class AISynthesisResult(BaseModel):
    """Verified AI synthesis result after deterministic graph-grounding checks."""

    executive_summary: str
    breaking_changes: list[BreakingChange] = Field(default_factory=list)
    suggested_tests: list[SuggestedTest] = Field(default_factory=list)
    ai_semantic_severity_score: int = Field(..., ge=0, le=100)
    verified_grounding: bool = True
    dropped_hallucinated_node_ids: list[str] = Field(default_factory=list)


class RiskReport(BaseModel):
    """Deterministic + grounded AI composite risk assessment."""

    deterministic_risk_score: int = Field(..., ge=0, le=100)
    composite_risk_score: Optional[int] = Field(default=None, ge=0, le=100)
    risk_level: Literal["LOW", "MEDIUM", "HIGH", "CRITICAL"]
    breakdown: RiskBreakdown
    summary_reasons: list[str] = Field(default_factory=list)
    ai_synthesis: Optional[AISynthesisResult] = None


class AnalysisResponse(BaseModel):
    """Complete static + grounded AI analysis response for a PR/diff."""

    repo_name: str
    diff_summary: DiffSummary
    diff_hunks: list[ModifiedFileDiff] = Field(default_factory=list)
    total_nodes: int = Field(..., ge=0)
    total_edges: int = Field(..., ge=0)
    nodes: list[GraphNode] = Field(default_factory=list)
    edges: list[GraphEdge] = Field(default_factory=list)
    graph: GraphPayload = Field(default_factory=GraphPayload)
    blast_radius: BlastRadius
    risk_report: RiskReport
    latency_ms: float = Field(default=0.0, ge=0.0)


class SamplePRInfo(BaseModel):
    """Metadata for a bundled sample PR diff."""

    id: str
    title: str
    description: str
    files_changed: list[str]


class AnalyzeSampleRequest(BaseModel):
    sample_pr_id: str


class AnalyzeDiffRequest(BaseModel):
    raw_diff: str = Field(..., min_length=1)


class AnalyzeGitHubRequest(BaseModel):
    repo_url: str = Field(..., min_length=1)
    pr_number: int = Field(..., ge=1)


class EvalMethodMetrics(BaseModel):
    """Aggregate benchmark metrics for a single analysis method."""

    method: str
    multi_hop_impact_recall_pct: float
    hallucinated_symbol_rate_pct: float
    avg_latency_ms: float


class EvalSummaryResponse(BaseModel):
    """Benchmark comparison between LLM-Only and DiffGraph."""

    total_cases: int
    llm_only: EvalMethodMetrics
    diffgraph: EvalMethodMetrics
    notes: str = ""
