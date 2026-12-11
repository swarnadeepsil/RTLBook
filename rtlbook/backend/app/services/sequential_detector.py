"""
Heuristic "does this look like a clocked/sequential design" check
(Auto Random Testing feature).

Intentionally conservative: if there's real uncertainty, this reports
"looks sequential" (blocking automatic testing) rather than guessing
combinational and generating a testbench that would silently produce
meaningless results (outputs just sitting at their reset/initial value,
since a single #1 settle never toggles a clock). "Do not fake support."
"""
import re
from typing import List

from app.services.port_parser import PortInfo

_CLOCKED_ALWAYS_RE = re.compile(r"\balways(_ff)?\s*@\s*\(\s*(pos|neg)edge\b")

_CLOCK_LIKE_NAMES = {"clk", "clock", "clk_i", "clock_i", "clkin"}
_RESET_LIKE_NAMES = {"rst", "reset", "rst_n", "resetn", "rstn", "reset_n"}


def looks_sequential(source: str, ports: List[PortInfo]) -> bool:
    """True if the source contains a clocked always block, OR any input
    port is named like a clock/reset signal - either is treated as
    "likely sequential", since missing one would mean silently
    generating a combinational-only testbench for a clocked design."""
    without_comments = re.sub(r"/\*.*?\*/", " ", source, flags=re.DOTALL)
    without_comments = re.sub(r"//[^\n]*", "", without_comments)

    if _CLOCKED_ALWAYS_RE.search(without_comments):
        return True

    for port in ports:
        if port.direction != "input":
            continue
        lowered = port.name.lower()
        if lowered in _CLOCK_LIKE_NAMES or lowered in _RESET_LIKE_NAMES:
            return True

    return False
