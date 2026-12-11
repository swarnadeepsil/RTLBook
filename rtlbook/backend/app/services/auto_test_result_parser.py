"""
Parses the RTLBOOK_AUTOTEST lines a generated auto-testbench's
$display calls produce (see auto_testbench_generator.py) back into
structured per-test, per-port raw values.

Values stay as raw VCD-style bit strings ("00101101", "xxxxxxxx") -
never converted to int here. That's deliberate: converting early would
either lose x/z information or force a decision about how to represent
"partially defined", and the frontend already has exactly the right
tool for this (signalValueUtils.formatValue, built for M9/M10) once it
receives the raw string.
"""
import re
from typing import Dict, List

_RESULT_LINE_RE = re.compile(r"RTLBOOK_AUTOTEST\s+test=(\d+)\s+(.*)$")
_KV_RE = re.compile(r"(\w+)=([01xzXZ]+)")


def parse_auto_test_output(stdout: str) -> List[Dict[str, str]]:
    """Returns one {portName: rawValue} dict per test, in test order."""
    results: List[Dict[str, str]] = []
    for line in stdout.splitlines():
        match = _RESULT_LINE_RE.search(line.strip())
        if not match:
            continue
        kvs = dict(_KV_RE.findall(match.group(2)))
        results.append(kvs)
    return results
