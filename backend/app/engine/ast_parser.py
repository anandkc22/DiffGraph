from __future__ import annotations

import re
from pathlib import Path
from typing import Iterable, Optional

import tree_sitter_python as tspython
import tree_sitter_typescript as tstypescript
from tree_sitter import Language, Node, Parser

from app.schemas.analysis import GraphNode, NodeKind, NodeLayer

PY_LANGUAGE = Language(tspython.language())
TS_LANGUAGE = Language(tstypescript.language_typescript())
TSX_LANGUAGE = Language(tstypescript.language_tsx())

SUPPORTED_EXTENSIONS = {".py", ".ts", ".tsx"}
HTTP_METHODS = {"get", "post", "put", "patch", "delete", "options", "head"}


def _node_text(node: Node, source_bytes: bytes) -> str:
    return source_bytes[node.start_byte : node.end_byte].decode("utf-8", errors="replace")


def _walk_descendants(node: Node) -> Iterable[Node]:
    stack = [node]
    while stack:
        current = stack.pop()
        yield current
        for child in reversed(current.children):
            stack.append(child)


def classify_layer(
    file_path: str,
    kind: NodeKind,
    has_route: bool = False,
    bases: Optional[list[str]] = None,
) -> NodeLayer:
    """Classify a GraphNode into API | SERVICE | DB_MODEL | UI | TEST."""
    norm = file_path.replace("\\", "/").lower()
    filename = Path(norm).name

    if (
        norm.startswith("tests/")
        or "/tests/" in norm
        or filename.startswith("test_")
        or filename.endswith(("_test.py", ".test.ts", ".spec.ts", ".test.tsx", ".spec.tsx"))
    ):
        return "TEST"

    if norm.endswith(".tsx") or (norm.endswith(".ts") and ("frontend/" in norm or "components/" in norm)):
        return "UI"

    if has_route or "/api/" in norm or norm.startswith("api/") or "/routes/" in norm:
        return "API"

    model_bases = {"Base", "DeclarativeBase", "Model", "SQLModel"}
    if "/models/" in norm or norm.startswith("models/") or (bases and any(b in model_bases for b in bases)):
        return "DB_MODEL"

    return "SERVICE"


class ASTParser:
    """Deterministic Tree-sitter AST parser for Python, TypeScript, and TSX files."""

    def __init__(self) -> None:
        self._py_parser = Parser(PY_LANGUAGE)
        self._ts_parser = Parser(TS_LANGUAGE)
        self._tsx_parser = Parser(TSX_LANGUAGE)

    def parse_repository(self, repo_root: Path) -> list[GraphNode]:
        """Parse all supported source files in a repository."""
        nodes: list[GraphNode] = []
        for path in sorted(repo_root.rglob("*")):
            if not path.is_file() or path.suffix not in SUPPORTED_EXTENSIONS:
                continue
            if any(part.startswith(".") or part in {"node_modules", "__pycache__", ".venv"} for part in path.parts):
                continue
            rel_path = path.relative_to(repo_root).as_posix()
            nodes.extend(self.parse_file(path, rel_path))
        return nodes

    def parse_file(self, file_path: Path, rel_path: str) -> list[GraphNode]:
        """Parse a single .py, .ts, or .tsx file into GraphNode objects."""
        source_bytes = file_path.read_bytes()
        suffix = file_path.suffix
        if suffix == ".py":
            return self._parse_python(source_bytes, rel_path)
        if suffix == ".ts":
            return self._parse_typescript(source_bytes, rel_path, is_tsx=False)
        if suffix == ".tsx":
            return self._parse_typescript(source_bytes, rel_path, is_tsx=True)
        return []

    def _parse_python(self, source_bytes: bytes, rel_path: str) -> list[GraphNode]:
        tree = self._py_parser.parse(source_bytes)
        root = tree.root_node

        imports = self._extract_python_imports(root, source_bytes)
        router_prefix = self._extract_fastapi_router_prefix(root, source_bytes)
        nodes: list[GraphNode] = []

        for child in root.children:
            if child.type == "class_definition":
                nodes.extend(self._extract_python_class(child, source_bytes, rel_path, imports))
            elif child.type in {"function_definition", "decorated_definition"}:
                node = self._extract_python_function_or_decorated(
                    child, source_bytes, rel_path, imports, class_name=None, router_prefix=router_prefix
                )
                if node is not None:
                    nodes.append(node)

        return nodes

    def _extract_python_imports(self, root: Node, source_bytes: bytes) -> list[str]:
        imports: list[str] = []
        for child in root.children:
            if child.type == "import_statement":
                for name_node in child.children:
                    if name_node.type == "dotted_name":
                        imports.append(_node_text(name_node, source_bytes))
            elif child.type == "import_from_statement":
                module_node = child.child_by_field_name("module_name")
                module_name = _node_text(module_node, source_bytes) if module_node else ""
                imported_names: list[str] = []
                seen_import_kw = False
                for sub in child.children:
                    if sub.type == "import":
                        seen_import_kw = True
                    elif seen_import_kw and sub.type in {"dotted_name", "aliased_import"}:
                        if sub.type == "aliased_import":
                            target = sub.child_by_field_name("name")
                            if target:
                                imported_names.append(_node_text(target, source_bytes))
                        else:
                            imported_names.append(_node_text(sub, source_bytes))
                for sym in imported_names:
                    imports.append(f"{module_name}.{sym}" if module_name else sym)
        return imports

    def _extract_fastapi_router_prefix(self, root: Node, source_bytes: bytes) -> str:
        text = source_bytes.decode("utf-8", errors="replace")
        match = re.search(r'APIRouter\([^)]*prefix\s*=\s*["\']([^"\']+)["\']', text)
        return match.group(1) if match else ""

    def _extract_python_class(
        self,
        class_node: Node,
        source_bytes: bytes,
        rel_path: str,
        imports: list[str],
    ) -> list[GraphNode]:
        name_node = class_node.child_by_field_name("name")
        if name_node is None:
            return []
        class_name = _node_text(name_node, source_bytes)

        bases: list[str] = []
        super_node = class_node.child_by_field_name("superclasses")
        if super_node is not None:
            for sub in super_node.children:
                if sub.type in {"identifier", "attribute"}:
                    bases.append(_node_text(sub, source_bytes))

        body_node = class_node.child_by_field_name("body")
        class_calls: list[str] = []
        if body_node is not None:
            for child in body_node.children:
                if child.type not in {"function_definition", "decorated_definition"}:
                    class_calls.extend(self._extract_python_calls(child, source_bytes))
        layer = classify_layer(rel_path, kind="class", bases=bases)

        extracted: list[GraphNode] = [
            GraphNode(
                id=f"{rel_path}::{class_name}",
                name=class_name,
                qualified_name=class_name,
                file_path=rel_path,
                layer=layer,
                kind="class",
                start_line=class_node.start_point[0] + 1,
                end_line=class_node.end_point[0] + 1,
                calls=class_calls,
                imports=imports,
            )
        ]

        if body_node is not None:
            for child in body_node.children:
                if child.type in {"function_definition", "decorated_definition"}:
                    method = self._extract_python_function_or_decorated(
                        child, source_bytes, rel_path, imports, class_name=class_name, router_prefix=""
                    )
                    if method is not None:
                        extracted.append(method)
        return extracted

    def _extract_python_function_or_decorated(
        self,
        node: Node,
        source_bytes: bytes,
        rel_path: str,
        imports: list[str],
        class_name: Optional[str],
        router_prefix: str,
    ) -> Optional[GraphNode]:
        decorators: list[Node] = []
        func_node = node
        if node.type == "decorated_definition":
            for child in node.children:
                if child.type == "decorator":
                    decorators.append(child)
                elif child.type == "function_definition":
                    func_node = child
        if func_node.type != "function_definition":
            return None

        name_node = func_node.child_by_field_name("name")
        if name_node is None:
            return None
        func_name = _node_text(name_node, source_bytes)
        qualified_name = f"{class_name}.{func_name}" if class_name else func_name

        http_method, route_path = self._parse_route_decorators(decorators, source_bytes, router_prefix)
        kind: NodeKind = "route" if route_path else ("method" if class_name else "function")
        layer = classify_layer(rel_path, kind=kind, has_route=route_path is not None)
        calls = self._extract_python_calls(func_node, source_bytes)

        return GraphNode(
            id=f"{rel_path}::{qualified_name}",
            name=func_name,
            qualified_name=qualified_name,
            file_path=rel_path,
            layer=layer,
            kind=kind,
            start_line=node.start_point[0] + 1,
            end_line=node.end_point[0] + 1,
            route_path=route_path,
            http_method=http_method,
            calls=calls,
            imports=imports,
        )

    def _parse_route_decorators(
        self, decorators: list[Node], source_bytes: bytes, router_prefix: str
    ) -> tuple[Optional[str], Optional[str]]:
        for dec in decorators:
            dec_text = _node_text(dec, source_bytes)
            match = re.search(
                r"@\w+\.(" + "|".join(HTTP_METHODS) + r')\s*\(\s*["\']([^"\']+)["\']',
                dec_text,
            )
            if match:
                method = match.group(1).upper()
                sub_path = match.group(2)
                full_path = f"{router_prefix.rstrip('/')}/{sub_path.lstrip('/')}" if router_prefix else sub_path
                if not full_path.startswith("/"):
                    full_path = "/" + full_path
                return method, full_path
        return None, None

    def _extract_python_calls(self, node: Node, source_bytes: bytes) -> list[str]:
        calls: list[str] = []
        seen: set[str] = set()
        for desc in _walk_descendants(node):
            if desc.type == "call":
                func_node = desc.child_by_field_name("function")
                if func_node is None:
                    continue
                raw = _node_text(func_node, source_bytes)
                short = raw.split(".")[-1]
                for candidate in (raw, short):
                    if candidate and candidate not in seen:
                        seen.add(candidate)
                        calls.append(candidate)

                args_node = desc.child_by_field_name("arguments")
                if args_node is not None:
                    for arg_child in args_node.children:
                        if arg_child.type == "identifier":
                            arg_name = _node_text(arg_child, source_bytes)
                            if arg_name and arg_name not in seen:
                                seen.add(arg_name)
                                calls.append(arg_name)
        return calls

    def _parse_typescript(self, source_bytes: bytes, rel_path: str, is_tsx: bool) -> list[GraphNode]:
        parser = self._tsx_parser if is_tsx else self._ts_parser
        tree = parser.parse(source_bytes)
        root = tree.root_node
        imports = self._extract_ts_imports(root, source_bytes)
        nodes: list[GraphNode] = []

        for child in root.children:
            target = child
            if child.type == "export_statement":
                decl = child.child_by_field_name("declaration")
                if decl is not None:
                    target = decl

            if target.type == "function_declaration":
                name_node = target.child_by_field_name("name")
                if name_node is None:
                    continue
                name = _node_text(name_node, source_bytes)
                kind: NodeKind = "component" if (is_tsx and name[:1].isupper()) else "function"
                calls = self._extract_ts_calls(target, source_bytes)
                nodes.append(
                    GraphNode(
                        id=f"{rel_path}::{name}",
                        name=name,
                        qualified_name=name,
                        file_path=rel_path,
                        layer=classify_layer(rel_path, kind=kind),
                        kind=kind,
                        start_line=child.start_point[0] + 1,
                        end_line=child.end_point[0] + 1,
                        calls=calls,
                        imports=imports,
                    )
                )
            elif target.type == "lexical_declaration":
                for decl in target.children:
                    if decl.type == "variable_declarator":
                        name_node = decl.child_by_field_name("name")
                        val_node = decl.child_by_field_name("value")
                        if name_node and val_node and val_node.type in {"arrow_function", "function_expression"}:
                            name = _node_text(name_node, source_bytes)
                            kind = "component" if (is_tsx and name[:1].isupper()) else "function"
                            calls = self._extract_ts_calls(val_node, source_bytes)
                            nodes.append(
                                GraphNode(
                                    id=f"{rel_path}::{name}",
                                    name=name,
                                    qualified_name=name,
                                    file_path=rel_path,
                                    layer=classify_layer(rel_path, kind=kind),
                                    kind=kind,
                                    start_line=child.start_point[0] + 1,
                                    end_line=child.end_point[0] + 1,
                                    calls=calls,
                                    imports=imports,
                                )
                            )
        return nodes

    def _extract_ts_imports(self, root: Node, source_bytes: bytes) -> list[str]:
        imports: list[str] = []
        for child in root.children:
            if child.type == "import_statement":
                text = _node_text(child, source_bytes)
                source_match = re.search(r'from\s+["\']([^"\']+)["\']', text)
                if source_match:
                    imports.append(source_match.group(1))
        return imports

    def _extract_ts_calls(self, node: Node, source_bytes: bytes) -> list[str]:
        calls: list[str] = []
        seen: set[str] = set()
        for desc in _walk_descendants(node):
            if desc.type == "call_expression":
                func_node = desc.child_by_field_name("function")
                if func_node is None:
                    continue
                raw = _node_text(func_node, source_bytes)
                short = raw.split(".")[-1]
                for candidate in (raw, short):
                    if candidate and candidate not in seen:
                        seen.add(candidate)
                        calls.append(candidate)

                args_node = desc.child_by_field_name("arguments")
                if args_node is not None:
                    for arg_child in args_node.children:
                        if arg_child.type == "identifier":
                            arg_name = _node_text(arg_child, source_bytes)
                            if arg_name and arg_name not in seen:
                                seen.add(arg_name)
                                calls.append(arg_name)

                if short == "fetch":
                    args_node = desc.child_by_field_name("arguments")
                    if args_node is not None:
                        args_text = _node_text(args_node, source_bytes)
                        route_match = re.search(r'["\'](/[^"\']+)["\']', args_text)
                        if route_match:
                            route_call = f"route:{route_match.group(1)}"
                            if route_call not in seen:
                                seen.add(route_call)
                                calls.append(route_call)
        return calls
