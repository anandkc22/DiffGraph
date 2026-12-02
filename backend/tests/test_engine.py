from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.engine.ast_parser import ASTParser
from app.engine.diff_parser import DiffParser
from app.engine.graph_builder import DependencyGraphBuilder
from app.main import app
from app.schemas.analysis import BreakingChange, LLMSynthesisOutput, SuggestedTest
from app.services.risk_synthesizer import RiskSynthesizer

BACKEND_ROOT = Path(__file__).resolve().parents[1]
SAMPLE_REPO = BACKEND_ROOT / "sample_repo"
SAMPLE_PRS = BACKEND_ROOT / "sample_prs"


def test_health_endpoint() -> None:
    client = TestClient(app)
    resp = client.get("/health")
    assert resp.status_code == 200
    assert resp.json() == {"status": "ok"}


def test_ast_parser_extracts_all_layers() -> None:
    nodes = ASTParser().parse_repository(SAMPLE_REPO)
    layers = {n.layer for n in nodes}
    assert layers == {"API", "SERVICE", "DB_MODEL", "UI", "TEST"}

    routes = [n for n in nodes if n.route_path]
    route_paths = {n.route_path for n in routes}
    assert "/api/checkout" in route_paths
    assert "/api/refund" in route_paths
    assert "/api/invoices/{order_id}" in route_paths


def test_pr_01_multi_hop_blast_radius() -> None:
    nodes = ASTParser().parse_repository(SAMPLE_REPO)
    builder = DependencyGraphBuilder(nodes)
    diff_text = (SAMPLE_PRS / "pr_01_rename_payment_field.diff").read_text(encoding="utf-8")
    diff_summary = DiffParser().parse_diff(diff_text, nodes)
    blast = builder.compute_blast_radius(diff_summary.modified_node_ids)
    risk = builder.compute_risk_report(blast)

    assert risk.risk_level == "CRITICAL"
    assert len(blast.affected_apis) == 3
    assert len(blast.affected_db_models) == 1
    assert len(blast.affected_ui_components) == 3
    assert any(n.name == "test_process_payment" for n in blast.covering_tests)
    assert any(n.name == "refund_endpoint" for n in blast.uncovered_impacted_nodes)


def test_pr_02_db_non_null_blast_radius() -> None:
    nodes = ASTParser().parse_repository(SAMPLE_REPO)
    builder = DependencyGraphBuilder(nodes)
    diff_text = (SAMPLE_PRS / "pr_02_db_column_non_null.diff").read_text(encoding="utf-8")
    diff_summary = DiffParser().parse_diff(diff_text, nodes)
    blast = builder.compute_blast_radius(diff_summary.modified_node_ids)

    assert [n.node.name for n in blast.changed_nodes] == ["User"]
    assert blast.max_hop_depth == 4


def test_pr_03_tax_refactor_covered() -> None:
    nodes = ASTParser().parse_repository(SAMPLE_REPO)
    builder = DependencyGraphBuilder(nodes)
    diff_text = (SAMPLE_PRS / "pr_03_tax_rounding_refactor.diff").read_text(encoding="utf-8")
    diff_summary = DiffParser().parse_diff(diff_text, nodes)
    blast = builder.compute_blast_radius(diff_summary.modified_node_ids)

    assert [n.node.name for n in blast.changed_nodes] == ["calculate_tax"]
    assert any(n.name == "test_calculate_tax" for n in blast.covering_tests)


def test_synthesizer_drops_hallucinated_node_ids() -> None:
    nodes = ASTParser().parse_repository(SAMPLE_REPO)
    builder = DependencyGraphBuilder(nodes)
    diff_text = (SAMPLE_PRS / "pr_02_db_column_non_null.diff").read_text(encoding="utf-8")
    diff_summary = DiffParser().parse_diff(diff_text, nodes)
    blast = builder.compute_blast_radius(diff_summary.modified_node_ids)
    det_risk = builder.compute_risk_report(blast)

    fake_llm_output = LLMSynthesisOutput(
        executive_summary="User.phone is now non-null. Checkout flow is affected.",
        breaking_changes=[
            BreakingChange(
                category="DB_MIGRATION",
                severity="HIGH",
                affected_node_id="backend/models/order.py::User",
                reason="Non-nullable column without default",
            ),
            BreakingChange(
                category="API_CONTRACT",
                severity="MEDIUM",
                affected_node_id="backend/api/non_existent.py::fake_route",
                reason="Hallucinated node",
            ),
        ],
        suggested_tests=[
            SuggestedTest(
                target_node_id="backend/api/checkout_routes.py::checkout_endpoint",
                test_type="integration",
                title="Test checkout with user missing phone",
                code_stub="def test_checkout(): pass",
            )
        ],
        ai_semantic_severity_score=80,
    )

    synthesizer = RiskSynthesizer()
    with patch.object(synthesizer, "_invoke_llm", return_value=fake_llm_output):
        final_risk = synthesizer.synthesize(diff_text, blast, det_risk)

    assert final_risk.ai_synthesis is not None
    assert final_risk.ai_synthesis.verified_grounding is False
    assert final_risk.ai_synthesis.dropped_hallucinated_node_ids == [
        "backend/api/non_existent.py::fake_route"
    ]
    assert len(final_risk.ai_synthesis.breaking_changes) == 1
    assert final_risk.composite_risk_score == round(
        0.60 * det_risk.deterministic_risk_score + 0.40 * 80
    )


def test_api_samples_and_mocked_analyze_sample() -> None:
    client = TestClient(app)

    samples_resp = client.get("/api/samples")
    assert samples_resp.status_code == 200
    samples = samples_resp.json()
    assert len(samples) == 3
    assert {s["id"] for s in samples} == {
        "pr_01_rename_payment_field",
        "pr_02_db_column_non_null",
        "pr_03_tax_rounding_refactor",
    }

    mock_llm_output = LLMSynthesisOutput(
        executive_summary="Renaming Payment.amount breaks checkout and invoice routes. Frontend checkout form is also impacted.",
        breaking_changes=[
            BreakingChange(
                category="API_CONTRACT",
                severity="HIGH",
                affected_node_id="backend/api/checkout_routes.py::checkout_endpoint",
                reason="Calls process_payment with old amount argument",
            )
        ],
        suggested_tests=[],
        ai_semantic_severity_score=90,
    )

    with patch.object(RiskSynthesizer, "_invoke_llm", return_value=mock_llm_output):
        analyze_resp = client.post(
            "/api/analyze/sample",
            json={"sample_pr_id": "pr_01_rename_payment_field"},
        )

    assert analyze_resp.status_code == 200
    data = analyze_resp.json()
    assert "diff_hunks" in data
    assert "graph" in data and len(data["graph"]["nodes"]) == 22
    assert data["risk_report"]["ai_synthesis"]["verified_grounding"] is True
    assert data["risk_report"]["composite_risk_score"] is not None
    assert data["latency_ms"] >= 0


def test_api_analyze_diff_and_eval_summary() -> None:
    client = TestClient(app)
    raw_diff = (SAMPLE_PRS / "pr_03_tax_rounding_refactor.diff").read_text(encoding="utf-8")

    mock_llm_output = LLMSynthesisOutput(
        executive_summary="Internal tax rounding refactor in calculate_tax. Existing unit tests cover this method.",
        breaking_changes=[],
        suggested_tests=[],
        ai_semantic_severity_score=15,
    )

    with patch.object(RiskSynthesizer, "_invoke_llm", return_value=mock_llm_output):
        diff_resp = client.post("/api/analyze/diff", json={"raw_diff": raw_diff})
    assert diff_resp.status_code == 200
    assert diff_resp.json()["blast_radius"]["changed_nodes"][0]["node"]["name"] == "calculate_tax"

    eval_resp = client.get("/api/evals/summary")
    assert eval_resp.status_code == 200
    eval_data = eval_resp.json()
    assert eval_data["total_cases"] == 10
    assert eval_data["diffgraph"]["hallucinated_symbol_rate_pct"] == 0.0
