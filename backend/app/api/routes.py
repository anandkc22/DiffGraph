from __future__ import annotations

import json
from pathlib import Path

import httpx
from fastapi import APIRouter, HTTPException
from unidiff import PatchSet

from app.schemas.analysis import (
    AnalysisResponse,
    AnalyzeDiffRequest,
    AnalyzeGitHubRequest,
    AnalyzeSampleRequest,
    EvalSummaryResponse,
    SamplePRInfo,
)
from app.services.analyzer import run_analysis_pipeline
from app.services.github_service import GitHubPRService

router = APIRouter()

BACKEND_ROOT = Path(__file__).resolve().parents[2]
SAMPLE_REPO_DIR = BACKEND_ROOT / "sample_repo"
SAMPLE_PRS_DIR = BACKEND_ROOT / "sample_prs"
EVAL_RESULTS_JSON = BACKEND_ROOT / "evals" / "results.json"

SAMPLE_PR_CATALOG: dict[str, tuple[str, str]] = {
    "pr_01_rename_payment_field": (
        "Rename Payment amount -> total_cents",
        "Changes Payment.amount and PaymentService.process_payment() signature across API, DB, UI, and tests.",
    ),
    "pr_02_db_column_non_null": (
        "Make User.phone non-nullable",
        "Alters User.phone in order.py to nullable=False without a default or migration.",
    ),
    "pr_03_tax_rounding_refactor": (
        "Refactor calculate_tax rounding",
        "Internal rounding refactor inside PaymentService.calculate_tax covered by unit tests.",
    ),
}


def _strip_prefix(path: str) -> str:
    return path[2:] if path.startswith(("a/", "b/")) else path


@router.get("/api/samples", response_model=list[SamplePRInfo])
def list_sample_prs() -> list[SamplePRInfo]:
    """List the 3 bundled sample PRs with metadata."""
    items: list[SamplePRInfo] = []
    for pr_id, (title, description) in SAMPLE_PR_CATALOG.items():
        diff_path = SAMPLE_PRS_DIR / f"{pr_id}.diff"
        if not diff_path.exists():
            continue
        patch_set = PatchSet(diff_path.read_text(encoding="utf-8"))
        files_changed = [_strip_prefix(f.path) for f in patch_set]
        items.append(
            SamplePRInfo(
                id=pr_id,
                title=title,
                description=description,
                files_changed=files_changed,
            )
        )
    return items


@router.post("/api/analyze/sample", response_model=AnalysisResponse)
def analyze_sample_pr(payload: AnalyzeSampleRequest) -> AnalysisResponse:
    """Analyze one of the bundled sample PR diffs against sample_repo/."""
    pr_id = payload.sample_pr_id.removesuffix(".diff")
    diff_path = SAMPLE_PRS_DIR / f"{pr_id}.diff"
    if not diff_path.exists():
        raise HTTPException(status_code=404, detail=f"Sample PR '{payload.sample_pr_id}' not found")

    diff_text = diff_path.read_text(encoding="utf-8")
    return run_analysis_pipeline(
        repo_root=SAMPLE_REPO_DIR,
        repo_name=f"sample_repo ({pr_id})",
        diff_text=diff_text,
    )


@router.post("/api/analyze/diff", response_model=AnalysisResponse)
def analyze_raw_diff(payload: AnalyzeDiffRequest) -> AnalysisResponse:
    """Analyze a user-provided unified diff against sample_repo/."""
    try:
        PatchSet(payload.raw_diff)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Invalid unified diff: {exc}") from exc

    return run_analysis_pipeline(
        repo_root=SAMPLE_REPO_DIR,
        repo_name="sample_repo (custom diff)",
        diff_text=payload.raw_diff,
    )


@router.post("/api/analyze/github", response_model=AnalysisResponse)
async def analyze_github_pr(payload: AnalyzeGitHubRequest) -> AnalysisResponse:
    """Fetch a public GitHub PR diff and source files, build AST graph, and analyze impact."""
    service = GitHubPRService()
    try:
        return await service.analyze_pr(payload.repo_url, payload.pr_number)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except httpx.HTTPStatusError as exc:
        raise HTTPException(
            status_code=exc.response.status_code,
            detail=f"GitHub API error: {exc.response.text[:300]}",
        ) from exc


@router.get("/api/evals/summary", response_model=EvalSummaryResponse)
def get_eval_summary() -> EvalSummaryResponse:
    """Return cached benchmark results comparing LLM-Only vs. DiffGraph."""
    if not EVAL_RESULTS_JSON.exists():
        raise HTTPException(
            status_code=404,
            detail="Benchmark results not found. Run `python evals/benchmark.py` first.",
        )
    data = json.loads(EVAL_RESULTS_JSON.read_text(encoding="utf-8"))
    return EvalSummaryResponse.model_validate(data)
