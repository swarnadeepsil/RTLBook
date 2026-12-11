"""
Regex-based Verilog/SystemVerilog module discovery (notebook-wide module
reuse feature).

Deliberately a heuristic, not a real parser: "prefer a robust and simple
implementation" per the feature request, and precise instantiation
detection technically requires a real grammar (Verilog's syntax is
genuinely ambiguous without one). This handles the common, idiomatic
case cleanly:

    module_name instance_name (.port(x), ...);
    module_name #(.WIDTH(4)) instance_name (...);
    module_name instance_name [3:0] (...);

and deliberately does NOT handle: parameter overrides or instance names
spanning multiple lines, instantiations that aren't the first thing on
their line, or anything requiring real expression parsing. Documented
here rather than silently wrong - see also the "Known limitations"
section this feature adds to the README.
"""
import re
from typing import List, NamedTuple

_VERILOG_KEYWORDS = frozenset({
    "input", "output", "inout", "wire", "reg", "tri", "logic", "bit", "byte",
    "shortint", "longint", "int", "integer", "real", "shortreal", "time",
    "string", "void", "chandle", "event",
    "always", "always_comb", "always_ff", "always_latch", "initial", "final",
    "begin", "end", "if", "else", "case", "casex", "casez", "endcase", "default",
    "for", "while", "do", "repeat", "forever", "function", "endfunction",
    "task", "endtask", "parameter", "localparam", "defparam", "assign",
    "posedge", "negedge", "edge", "generate", "endgenerate", "genvar",
    "module", "endmodule", "specify", "endspecify", "primitive", "endprimitive",
    "table", "endtable", "fork", "join", "join_any", "join_none", "disable",
    "wait", "force", "release", "deassign", "supply0", "supply1",
    "typedef", "enum", "struct", "union", "packed", "unpacked", "interface",
    "endinterface", "modport", "class", "endclass", "extends", "implements",
    "package", "endpackage", "import", "export", "program", "endprogram",
    "clocking", "endclocking", "automatic", "static", "virtual", "const",
    "rand", "randc", "constraint", "covergroup", "endgroup", "coverpoint",
    "cross", "bins", "property", "endproperty", "sequence", "endsequence",
    "assert", "assume", "cover", "restrict", "bind", "unique", "unique0",
    "priority", "foreach", "inside", "dist", "ref", "context", "pure",
    "extern", "local", "protected", "type", "signed", "unsigned", "return",
    "break", "continue", "this", "super", "new",
})

# Built-in gate primitives (`and g1(y, a, b);`) look exactly like a module
# instantiation to a heuristic scanner - excluded so they're never
# reported as an unresolved/missing "module".
_GATE_PRIMITIVES = frozenset({
    "and", "nand", "or", "nor", "xor", "xnor", "buf", "not",
    "bufif0", "bufif1", "notif0", "notif1",
    "nmos", "pmos", "cmos", "rnmos", "rpmos", "rcmos",
    "tran", "tranif0", "tranif1", "rtran", "rtranif0", "rtranif1",
    "pullup", "pulldown",
})

_NOT_A_MODULE_INSTANCE = _VERILOG_KEYWORDS | _GATE_PRIMITIVES

_MODULE_DECL_RE = re.compile(r"\bmodule\s+([A-Za-z_][A-Za-z0-9_$]*)")

_INSTANTIATION_RE = re.compile(
    r"^\s*([A-Za-z_][A-Za-z0-9_$]*)\s*"  # module type name
    r"(?:#\s*\([^;]*?\))?\s+"  # optional #(...) parameter override
    r"([A-Za-z_][A-Za-z0-9_$]*)\s*"  # instance name
    r"(?:\[[^\]]*\])?\s*\("  # optional [range] for an instance array, then "("
)


class ModuleOccurrence(NamedTuple):
    name: str
    line: int  # 1-indexed


def _strip_comments(source: str) -> str:
    """Blanks out comment content (keeping newline structure, so line
    numbers reported afterward stay accurate) rather than deleting it."""
    without_block_comments = re.sub(
        r"/\*.*?\*/", lambda m: re.sub(r"[^\n]", " ", m.group(0)), source, flags=re.DOTALL
    )
    return re.sub(r"//[^\n]*", "", without_block_comments)


def discover_definitions(source: str) -> List[ModuleOccurrence]:
    """Every `module <name>` declaration in this source, in order."""
    clean = _strip_comments(source)
    results: List[ModuleOccurrence] = []
    for lineno, line in enumerate(clean.splitlines(), start=1):
        for m in _MODULE_DECL_RE.finditer(line):
            results.append(ModuleOccurrence(name=m.group(1), line=lineno))
    return results


def discover_instantiations(source: str) -> List[ModuleOccurrence]:
    """Every apparent module instantiation in this source (module-type
    keywords and gate primitives excluded), in order. See module
    docstring for the heuristic's known limitations."""
    clean = _strip_comments(source)
    results: List[ModuleOccurrence] = []
    for lineno, line in enumerate(clean.splitlines(), start=1):
        # Split on ";" before matching, not just per physical line: a
        # line like "module top; adder u1(.a(a));" has the instantiation
        # as the second *statement*, not the first token on the line, and
        # a plain anchored match against the whole line would miss it
        # entirely (verified by an actual failing test, not assumed).
        for statement in line.split(";"):
            m = _INSTANTIATION_RE.match(statement)
            if not m:
                continue
            name = m.group(1)
            if name in _NOT_A_MODULE_INSTANCE:
                continue
            results.append(ModuleOccurrence(name=name, line=lineno))
    return results
