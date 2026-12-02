from __future__ import annotations

from unidiff import PatchSet

from app.schemas.analysis import DiffHunkRange, DiffSummary, GraphNode, ModifiedFileDiff


def _strip_git_prefix(path: str) -> str:
    if path.startswith(("a/", "b/")):
        return path[2:]
    return path


class DiffParser:
    """Parses unified git diffs and maps modified line ranges to AST symbols."""

    def parse_diff(self, diff_text: str, nodes: list[GraphNode]) -> DiffSummary:
        """Parse unified diff text and resolve exact modified GraphNode IDs."""
        patch_set = PatchSet(diff_text)
        nodes_by_file: dict[str, list[GraphNode]] = {}
        for node in nodes:
            nodes_by_file.setdefault(node.file_path, []).append(node)

        modified_files: list[ModifiedFileDiff] = []
        all_modified_node_ids: list[str] = []
        seen_node_ids: set[str] = set()

        for patched_file in patch_set:
            rel_path = _strip_git_prefix(patched_file.path)
            hunks: list[DiffHunkRange] = []
            file_nodes = nodes_by_file.get(rel_path, [])
            matched_nodes_for_file: list[GraphNode] = []

            for hunk in patched_file:
                added_lines = [line.target_line_no for line in hunk if line.is_added and line.target_line_no]
                removed_lines = [line.source_line_no for line in hunk if line.is_removed and line.source_line_no]

                if removed_lines:
                    start_line = min(removed_lines)
                    end_line = max(removed_lines)
                else:
                    start_line = max(1, hunk.source_start)
                    end_line = max(start_line, hunk.source_start + max(hunk.source_length - 1, 0))

                hunks.append(
                    DiffHunkRange(
                        start_line=start_line,
                        end_line=end_line,
                        added_lines=added_lines,
                        removed_lines=removed_lines,
                    )
                )

                overlapping = [
                    n for n in file_nodes if n.start_line <= end_line and n.end_line >= start_line
                ]
                # Prefer specific methods/functions over enclosing classes when both match.
                specific = [n for n in overlapping if n.kind != "class"]
                chosen = specific if specific else overlapping
                for n in chosen:
                    if n.id not in {m.id for m in matched_nodes_for_file}:
                        matched_nodes_for_file.append(n)

            mod_ids = [n.id for n in matched_nodes_for_file]
            for nid in mod_ids:
                if nid not in seen_node_ids:
                    seen_node_ids.add(nid)
                    all_modified_node_ids.append(nid)

            modified_files.append(
                ModifiedFileDiff(
                    file_path=rel_path,
                    is_added=patched_file.is_added_file,
                    is_deleted=patched_file.is_removed_file,
                    hunks=hunks,
                    modified_symbols=mod_ids,
                )
            )

        return DiffSummary(files=modified_files, modified_node_ids=all_modified_node_ids)
