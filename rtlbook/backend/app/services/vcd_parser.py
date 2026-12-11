"""
VCD (Value Change Dump) parser (Milestone 8).

VCD is whitespace-delimited for every token that matters here - header
declarations (`$var reg 4 " a [3:0] $end`), time markers (`#10`), and
value changes (`b1010 "` for a vector, `1$` for a scalar - no space
between the value and the id in the scalar case). That means a single
whitespace split over the whole file, followed by a small token-stream
state machine, parses both the header and the value-change sections
uniformly. Built against real Icarus Verilog VCD output (probed by hand
before writing this, not guessed at) - see the module-level notes below
for the specific quirks that shaped this.

Aliasing note: a net connected straight through a port (e.g. a
testbench's `clk` wired directly to a submodule's `clk` input) gets ONE
VCD identifier shared by BOTH `$var` declarations - Icarus doesn't
duplicate the transition stream per hierarchical path. So one id can map
to multiple (name, hierarchy) pairs; this parser keeps one transition
list per id and gives each declared signal its own ParsedSignal that
shares (by copy) that same transition list, so the frontend can treat
"testbench.clk" and "testbench.u_dut.clk" as independent rows without
having to know about the aliasing itself.
"""
from pathlib import Path
from typing import Dict, Iterator, List, Optional, Tuple

from app.models.vcd import ParsedSignal, ParsedWaveform, Transition
from app.services.waveform_parser_base import WaveformParser

_SCALAR_VALUE_CHARS = set("01xXzZ")


class _VarDecl:
    __slots__ = ("id", "name", "width", "var_type", "hierarchy")

    def __init__(self, id_code: str, name: str, width: int, var_type: str, hierarchy: List[str]):
        self.id = id_code
        self.name = name
        self.width = width
        self.var_type = var_type
        self.hierarchy = hierarchy


def _consume_until_end(tokens: Iterator[str]) -> List[str]:
    """Collects tokens up to (not including) a bare "$end" token."""
    collected: List[str] = []
    for tok in tokens:
        if tok == "$end":
            break
        collected.append(tok)
    return collected


class VcdParser(WaveformParser):
    def parse(self, path: Path) -> ParsedWaveform:
        text = path.read_text(errors="replace")
        return self.parse_text(text)

    def parse_text(self, text: str) -> ParsedWaveform:
        tokens = iter(text.split())

        timescale: Optional[str] = None
        scope_stack: List[str] = []
        var_decls: List[_VarDecl] = []
        transitions_by_id: Dict[str, List[Tuple[int, str]]] = {}
        current_time = 0

        for tok in tokens:
            if tok == "$timescale":
                timescale = " ".join(_consume_until_end(tokens))

            elif tok == "$scope":
                # "$scope module <name> $end" - we only care about the name
                rest = _consume_until_end(tokens)
                if len(rest) >= 2:
                    scope_stack.append(rest[1])
                elif rest:
                    scope_stack.append(rest[0])

            elif tok == "$upscope":
                _consume_until_end(tokens)
                if scope_stack:
                    scope_stack.pop()

            elif tok == "$var":
                # "$var <type> <width> <id> <name> [<range>] $end"
                rest = _consume_until_end(tokens)
                if len(rest) >= 3:
                    var_type, width_str, id_code, name = rest[0], rest[1], rest[2], rest[3]
                    try:
                        width = int(width_str)
                    except ValueError:
                        width = 1
                    var_decls.append(_VarDecl(id_code, name, width, var_type, list(scope_stack)))
                # malformed $var line (fewer than 4 fields) - skip rather
                # than crash the whole parse over one bad declaration

            elif tok in ("$enddefinitions", "$dumpvars", "$dumpall", "$dumpon", "$dumpoff", "$end"):
                # structural markers with no extra tokens of their own to
                # consume here (their content, if any, is the value-change
                # lines that follow / precede them in the stream)
                continue

            elif tok.startswith("$"):
                # any other directive we don't specifically handle
                # ($comment, $date, $version, vendor extensions, ...) -
                # skip its content defensively rather than fail the parse
                _consume_until_end(tokens)

            elif tok.startswith("#"):
                try:
                    current_time = int(tok[1:])
                except ValueError:
                    pass  # malformed time marker - keep previous time

            elif tok[0] in ("b", "B"):
                value = tok[1:]
                id_code = next(tokens, None)
                if id_code is not None:
                    transitions_by_id.setdefault(id_code, []).append((current_time, value))

            elif tok[0] in ("r", "R"):
                value = tok[1:]
                id_code = next(tokens, None)
                if id_code is not None:
                    transitions_by_id.setdefault(id_code, []).append((current_time, value))

            elif tok[0] in _SCALAR_VALUE_CHARS:
                value = tok[0]
                id_code = tok[1:]
                if id_code:
                    transitions_by_id.setdefault(id_code, []).append((current_time, value))
                # a bare value char with no id (shouldn't happen in valid
                # VCD) is silently skipped rather than raising

            # any other stray token is ignored rather than raising - a
            # parser for another tool's output should degrade gracefully

        signals = [
            ParsedSignal(
                id=decl.id,
                name=decl.name,
                fullName=".".join([*decl.hierarchy, decl.name]),
                width=decl.width,
                type=decl.var_type,
                hierarchy=decl.hierarchy,
                transitions=[
                    Transition(time=t, value=v) for t, v in transitions_by_id.get(decl.id, [])
                ],
            )
            for decl in var_decls
        ]

        return ParsedWaveform(timescale=timescale, signals=signals)
