from __future__ import annotations

import base64
import re
import tempfile
from pathlib import Path
from typing import Any

import httpx

from app.core.config import Settings, get_settings
from app.engine.ast_parser import SUPPORTED_EXTENSIONS
from app.schemas.analysis import AnalysisResponse
from app.services.analyzer import run_analysis_pipeline
from app.services.risk_synthesizer import RiskSynthesizer

GITHUB_API_BASE = "https://api.github.com"


def parse_github_repo(repo_url: str) -> tuple[str, str]:
    """Extract (owner, repo) from a GitHub URL or 'owner/repo' string."""
    cleaned = repo_url.strip().rstrip("/").removesuffix(".git")
    match = re.search(r"github\.com/([^/]+)/([^/]+)$", cleaned)
    if match:
        return match.group(1), match.group(2)
    parts = cleaned.split("/")
    if len(parts) == 2 and all(parts):
        return parts[0], parts[1]
    raise ValueError(f"Invalid GitHub repository URL: {repo_url}")


class GitHubPRService:
    """Fetches public GitHub PR diffs and source files on the fly for DiffGraph analysis."""

    def __init__(self, settings: Settings | None = None) -> None:
        self.settings = settings or get_settings()

    def _headers(self, accept: str = "application/vnd.github+json") -> dict[str, str]:
        headers = {
            "Accept": accept,
            "User-Agent": "DiffGraph-Analyzer/0.2",
        }
        if self.settings.GITHUB_TOKEN:
            headers["Authorization"] = f"Bearer {self.settings.GITHUB_TOKEN}"
        return headers

    async def analyze_pr(
        self,
        repo_url: str,
        pr_number: int,
        synthesizer: RiskSynthesizer | None = None,
    ) -> AnalysisResponse:
        owner, repo = parse_github_repo(repo_url)
        async with httpx.AsyncClient(timeout=30.0) as client:
            pr_resp = await client.get(
                f"{GITHUB_API_BASE}/repos/{owner}/{repo}/pulls/{pr_number}",
                headers=self._headers(),
            )
            pr_resp.raise_for_status()
            pr_data: dict[str, Any] = pr_resp.json()
            base_sha: str = pr_data["base"]["sha"]

            diff_resp = await client.get(
                f"{GITHUB_API_BASE}/repos/{owner}/{repo}/pulls/{pr_number}",
                headers=self._headers(accept="application/vnd.github.v3.diff"),
            )
            diff_resp.raise_for_status()
            diff_text = diff_resp.text

            files_resp = await client.get(
                f"{GITHUB_API_BASE}/repos/{owner}/{repo}/pulls/{pr_number}/files",
                headers=self._headers(),
                params={"per_page": 100},
            )
            files_resp.raise_for_status()
            pr_files: list[dict[str, Any]] = files_resp.json()

            candidate_paths = await self._collect_candidate_paths(
                client, owner, repo, base_sha, pr_files
            )

            with tempfile.TemporaryDirectory(prefix="diffgraph_gh_") as tmpdir:
                tmp_root = Path(tmpdir)
                for file_path in sorted(candidate_paths):
                    content = await self._fetch_file_content(
                        client, owner, repo, file_path, base_sha
                    )
                    if content is not None:
                        dest = tmp_root / file_path
                        dest.parent.mkdir(parents=True, exist_ok=True)
                        dest.write_text(content, encoding="utf-8")

                return run_analysis_pipeline(
                    repo_root=tmp_root,
                    repo_name=f"{owner}/{repo}#PR-{pr_number}",
                    diff_text=diff_text,
                    synthesizer=synthesizer,
                )

    async def _collect_candidate_paths(
        self,
        client: httpx.AsyncClient,
        owner: str,
        repo: str,
        ref: str,
        pr_files: list[dict[str, Any]],
    ) -> set[str]:
        """Collect changed supported files plus neighboring supported files in their directories."""
        paths: set[str] = set()
        dirs_to_scan: set[str] = set()

        for entry in pr_files:
            filename = entry.get("filename", "")
            if Path(filename).suffix in SUPPORTED_EXTENSIONS:
                paths.add(filename)
                parent = Path(filename).parent.as_posix()
                dirs_to_scan.add("" if parent == "." else parent)

        for directory in list(dirs_to_scan)[:10]:
            url = f"{GITHUB_API_BASE}/repos/{owner}/{repo}/contents/{directory}".rstrip("/")
            resp = await client.get(url, headers=self._headers(), params={"ref": ref})
            if resp.status_code != 200:
                continue
            items = resp.json()
            if isinstance(items, list):
                for item in items:
                    if (
                        item.get("type") == "file"
                        and Path(item.get("path", "")).suffix in SUPPORTED_EXTENSIONS
                    ):
                        paths.add(item["path"])
        return paths

    async def _fetch_file_content(
        self,
        client: httpx.AsyncClient,
        owner: str,
        repo: str,
        path: str,
        ref: str,
    ) -> str | None:
        resp = await client.get(
            f"{GITHUB_API_BASE}/repos/{owner}/{repo}/contents/{path}",
            headers=self._headers(),
            params={"ref": ref},
        )
        if resp.status_code != 200:
            return None
        data = resp.json()
        if data.get("encoding") == "base64" and data.get("content"):
            return base64.b64decode(data["content"]).decode("utf-8", errors="replace")
        return None
