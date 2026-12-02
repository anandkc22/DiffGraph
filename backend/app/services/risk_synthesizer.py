from __future__ import annotations

import json
from typing import Literal

from langchain_google_genai import ChatGoogleGenerativeAI

from app.core.config import Settings, get_settings
from app.schemas.analysis import (
    AISynthesisResult,
    BlastRadius,
    BreakingChange,
    LLMSynthesisOutput,
    RiskReport,
    SuggestedTest,
)


def _blast_radius_subgraph_context(blast_radius: BlastRadius) -> dict[str, object]:
    """Serialize only the deterministic blast-radius subgraph for grounded LLM synthesis."""
    return {
        "changed_nodes_hop_0": [
            {"id": item.node.id, "layer": item.node.layer, "kind": item.node.kind}
            for item in blast_radius.changed_nodes
        ],
        "direct_callers_hop_1": [
            {
                "id": item.node.id,
                "layer": item.node.layer,
                "impact_path": item.impact_path,
            }
            for item in blast_radius.direct_callers
        ],
        "downstream_impacts_hop_2_plus": [
            {
                "id": item.node.id,
                "hop_distance": item.hop_distance,
                "layer": item.node.layer,
                "impact_path": item.impact_path,
            }
            for item in blast_radius.downstream_impacts
        ],
        "affected_apis": [n.id for n in blast_radius.affected_apis],
        "affected_db_models": [n.id for n in blast_radius.affected_db_models],
        "affected_ui_components": [n.id for n in blast_radius.affected_ui_components],
        "covering_tests": [n.id for n in blast_radius.covering_tests],
        "uncovered_impacted_nodes": [n.id for n in blast_radius.uncovered_impacted_nodes],
    }


def _risk_level_from_score(score: int) -> Literal["LOW", "MEDIUM", "HIGH", "CRITICAL"]:
    if score >= 75:
        return "CRITICAL"
    if score >= 50:
        return "HIGH"
    if score >= 25:
        return "MEDIUM"
    return "LOW"


class RiskSynthesizer:
    """Grounded AI risk and test-plan synthesizer backed by Gemini structured output."""

    def __init__(self, settings: Settings | None = None) -> None:
        self.settings = settings or get_settings()

    def _invoke_llm(self, diff_text: str, blast_radius: BlastRadius) -> LLMSynthesisOutput:
        api_key = self.settings.GEMINI_API_KEY.strip()
        if not api_key or api_key == "your_gemini_api_key_here":
            return self._deterministic_fallback(blast_radius)

        llm = ChatGoogleGenerativeAI(
            model=self.settings.LLM_MODEL,
            google_api_key=api_key,
            temperature=0,
        )
        structured_llm = llm.with_structured_output(LLMSynthesisOutput)

        subgraph_json = json.dumps(_blast_radius_subgraph_context(blast_radius), indent=2)
        prompt = (
            "You are DiffGraph, a grounded software change-impact analyzer.\n"
            "Analyze ONLY the unified diff and the deterministic blast-radius subgraph below.\n"
            "Rules:\n"
            "1. Every `affected_node_id` in `breaking_changes` MUST be an exact node `id` from the subgraph.\n"
            "2. Do NOT invent file paths, symbols, or API endpoints outside the subgraph.\n"
            "3. `executive_summary` must be a concise 2-sentence impact summary.\n"
            "4. Prioritize `suggested_tests` for `uncovered_impacted_nodes`.\n\n"
            f"=== UNIFIED DIFF ===\n{diff_text}\n\n"
            f"=== DETERMINISTIC BLAST-RADIUS SUBGRAPH ===\n{subgraph_json}\n"
        )
        result = structured_llm.invoke(prompt)
        if isinstance(result, LLMSynthesisOutput):
            return result
        return LLMSynthesisOutput.model_validate(result)

    def _deterministic_fallback(self, blast_radius: BlastRadius) -> LLMSynthesisOutput:
        """Offline fallback when GEMINI_API_KEY is not configured."""
        changed = [n.node.qualified_name for n in blast_radius.changed_nodes] or ["unknown symbol"]
        api_count = len(blast_radius.affected_apis)
        ui_count = len(blast_radius.affected_ui_components)
        uncovered_count = len(blast_radius.uncovered_impacted_nodes)

        summary = (
            f"Changes to {', '.join(changed)} propagate across {blast_radius.max_hop_depth} hop(s), "
            f"impacting {api_count} API endpoint(s) and {ui_count} UI component(s). "
            f"There are {uncovered_count} impacted production node(s) without direct test coverage."
        )

        breaking_changes: list[BreakingChange] = []
        for api_node in blast_radius.affected_apis[:3]:
            breaking_changes.append(
                BreakingChange(
                    category="API_CONTRACT",
                    severity="HIGH",
                    affected_node_id=api_node.id,
                    reason=f"API route {api_node.route_path or api_node.name} depends on modified symbol(s).",
                )
            )
        for db_node in blast_radius.affected_db_models[:2]:
            breaking_changes.append(
                BreakingChange(
                    category="DB_MIGRATION",
                    severity="HIGH",
                    affected_node_id=db_node.id,
                    reason=f"Database model {db_node.name} was modified and may require schema/query updates.",
                )
            )
        for ui_node in blast_radius.affected_ui_components[:2]:
            breaking_changes.append(
                BreakingChange(
                    category="UI_TYPE",
                    severity="MEDIUM",
                    affected_node_id=ui_node.id,
                    reason=f"Frontend symbol {ui_node.name} consumes an impacted API contract.",
                )
            )

        suggested_tests: list[SuggestedTest] = []
        for target in blast_radius.uncovered_impacted_nodes[:3]:
            t_type: Literal["unit", "integration", "e2e"] = (
                "e2e" if target.layer == "UI" else ("integration" if target.layer == "API" else "unit")
            )
            suggested_tests.append(
                SuggestedTest(
                    target_node_id=target.id,
                    test_type=t_type,
                    title=f"Verify {target.qualified_name} behavior after upstream change",
                    code_stub=f"def test_{target.name.lower()}_impact():\n    # TODO: exercise {target.id}\n    assert True",
                )
            )

        severity_score = min(100, 20 + api_count * 15 + len(blast_radius.affected_db_models) * 20 + ui_count * 10)
        return LLMSynthesisOutput(
            executive_summary=summary,
            breaking_changes=breaking_changes,
            suggested_tests=suggested_tests,
            ai_semantic_severity_score=severity_score,
        )

    def synthesize(
        self,
        diff_text: str,
        blast_radius: BlastRadius,
        risk_report: RiskReport,
    ) -> RiskReport:
        """Run grounded AI synthesis, verify node IDs against the graph, and blend risk scores."""
        raw_output = self._invoke_llm(diff_text, blast_radius)

        valid_subgraph_ids = {
            item.node.id
            for item in (
                blast_radius.changed_nodes
                + blast_radius.direct_callers
                + blast_radius.downstream_impacts
            )
        }

        verified_changes: list[BreakingChange] = []
        dropped_ids: list[str] = []
        for bc in raw_output.breaking_changes:
            if bc.affected_node_id in valid_subgraph_ids:
                verified_changes.append(bc)
            else:
                dropped_ids.append(bc.affected_node_id)

        ai_synthesis = AISynthesisResult(
            executive_summary=raw_output.executive_summary,
            breaking_changes=verified_changes,
            suggested_tests=raw_output.suggested_tests,
            ai_semantic_severity_score=raw_output.ai_semantic_severity_score,
            verified_grounding=len(dropped_ids) == 0,
            dropped_hallucinated_node_ids=dropped_ids,
        )

        composite_score = min(
            100,
            max(
                0,
                round(
                    0.60 * risk_report.deterministic_risk_score
                    + 0.40 * raw_output.ai_semantic_severity_score
                ),
            ),
        )

        return risk_report.model_copy(
            update={
                "composite_risk_score": composite_score,
                "risk_level": _risk_level_from_score(composite_score),
                "ai_synthesis": ai_synthesis,
            }
        )
