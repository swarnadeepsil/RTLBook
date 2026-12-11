"""
Verilog/SystemVerilog module port parsing (Auto Random Testing feature).

Regex/heuristic-based, not a real parser - same deliberate tradeoff as
module_discovery.py ("prefer a robust and simple implementation").
Handles ANSI-style port lists, which is the overwhelmingly common modern
style:

    module alu(
        input [7:0] a,
        input signed [7:0] b,
        input [2:0] opcode,
        output [7:0] result
    );

Non-ANSI port lists (separate `input`/`output` statements after the
module header) are NOT supported - see UnsupportedPortError, raised
rather than silently misparsing.
"""
import re
from dataclasses import dataclass
from typing import List, Literal, Optional

Direction = Literal["input", "output", "inout"]


class NoModuleFoundError(Exception):
    def __init__(self):
        super().__init__("No module definition found in this Design.")


class AmbiguousModuleError(Exception):
    def __init__(self, names: List[str]):
        self.names = names
        super().__init__(
            f"Multiple modules found in this Design ({', '.join(names)}) - "
            f"Automatic Random Testing needs a single, unambiguous top module."
        )


class UnsupportedPortError(Exception):
    def __init__(self, raw_declaration: str):
        self.raw_declaration = raw_declaration
        super().__init__(
            f"Could not parse port declaration: '{raw_declaration.strip()}'. "
            f"Automatic Random Testing currently supports simple ANSI-style "
            f"input/output/inout ports (e.g. 'input [7:0] a')."
        )


@dataclass
class PortInfo:
    name: str
    direction: Direction
    width: int
    signed: bool


@dataclass
class ModuleInterface:
    name: str
    ports: List[PortInfo]


_MODULE_HEADER_RE = re.compile(r"\bmodule\s+([A-Za-z_][A-Za-z0-9_$]*)")

_PORT_DECL_RE = re.compile(
    r"^\s*(input|output|inout)\s+"
    r"(?:(reg|wire|logic|tri)\s+)?"
    r"(signed\s+)?"
    r"(?:\[\s*(\d+)\s*:\s*(\d+)\s*\]\s*)?"
    r"(signed\s+)?"
    r"([A-Za-z_][A-Za-z0-9_$]*)"
    r"\s*(?:\[[^\]]*\])?"  # trailing unpacked-array dimension, ignored
    r"\s*$"
)


def _find_matching_paren(text: str, open_index: int) -> int:
    """Given the index of a '(' in text, returns the index of its
    matching ')'. Raises ValueError if unbalanced."""
    depth = 0
    for i in range(open_index, len(text)):
        if text[i] == "(":
            depth += 1
        elif text[i] == ")":
            depth -= 1
            if depth == 0:
                return i
    raise ValueError("Unbalanced parentheses")


def _strip_comments(source: str) -> str:
    without_block = re.sub(r"/\*.*?\*/", lambda m: re.sub(r"[^\n]", " ", m.group(0)), source, flags=re.DOTALL)
    return re.sub(r"//[^\n]*", "", without_block)


def _extract_port_list_text(source: str, module_name: str) -> str:
    """Finds `module <module_name> [#(...)] ( ... )` and returns the raw
    text between the port list's parentheses."""
    header_match = re.search(rf"\bmodule\s+{re.escape(module_name)}\b", source)
    if not header_match:
        raise NoModuleFoundError()

    pos = header_match.end()
    remainder = source[pos:]

    # skip an optional #(...) parameter list
    stripped = remainder.lstrip()
    skipped = len(remainder) - len(stripped)
    if stripped.startswith("#"):
        hash_index = pos + skipped
        paren_index = source.index("(", hash_index)
        end_index = _find_matching_paren(source, paren_index)
        pos = end_index + 1
        remainder = source[pos:]

    stripped = remainder.lstrip()
    skipped = len(remainder) - len(stripped)
    if not stripped.startswith("("):
        # No port list at all (e.g. `module foo;` with old-style
        # separate port declarations, or a module with no ports) -
        # unsupported for auto-testing either way.
        raise UnsupportedPortError(f"module {module_name}(...) - no ANSI-style port list found")

    paren_index = pos + skipped
    end_index = _find_matching_paren(source, paren_index)
    return source[paren_index + 1 : end_index]


def _split_top_level(text: str) -> List[str]:
    """Splits on commas, ignoring commas nested inside [...] or (...)."""
    parts: List[str] = []
    depth = 0
    current = []
    for ch in text:
        if ch in "([":
            depth += 1
        elif ch in ")]":
            depth -= 1
        if ch == "," and depth == 0:
            parts.append("".join(current))
            current = []
        else:
            current.append(ch)
    if current:
        parts.append("".join(current))
    return parts


def parse_module_ports(source: str, module_name: Optional[str] = None) -> ModuleInterface:
    """Parses the port interface of a single module in `source`. If
    `module_name` isn't given, the source must define exactly one
    module (otherwise AmbiguousModuleError/NoModuleFoundError)."""
    clean = _strip_comments(source)

    if module_name is None:
        names = _MODULE_HEADER_RE.findall(clean)
        if not names:
            raise NoModuleFoundError()
        unique_names = list(dict.fromkeys(names))  # de-dup, keep order
        if len(unique_names) > 1:
            raise AmbiguousModuleError(unique_names)
        module_name = unique_names[0]
    elif not re.search(rf"\bmodule\s+{re.escape(module_name)}\b", clean):
        raise NoModuleFoundError()

    port_list_text = _extract_port_list_text(clean, module_name)
    # normalize whitespace/newlines within each declaration so the regex
    # (anchored with ^...$) can match a multi-line entry as one line
    entries = [" ".join(p.split()) for p in _split_top_level(port_list_text)]
    entries = [e for e in entries if e]  # drop empty (trailing comma etc.)

    ports: List[PortInfo] = []
    last_direction: Optional[Direction] = None
    for entry in entries:
        match = _PORT_DECL_RE.match(entry)
        if not match:
            raise UnsupportedPortError(entry)
        direction = match.group(1)
        last_direction = direction  # type: ignore[assignment]
        signed = bool(match.group(3) or match.group(6))
        msb = match.group(4)
        lsb = match.group(5)
        name = match.group(7)
        width = abs(int(msb) - int(lsb)) + 1 if msb is not None else 1
        ports.append(PortInfo(name=name, direction=direction, width=width, signed=signed))  # type: ignore[arg-type]

    if not ports:
        raise UnsupportedPortError("(empty port list)")

    return ModuleInterface(name=module_name, ports=ports)
