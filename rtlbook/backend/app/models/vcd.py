"""
Parsed-waveform schema (Milestone 8).

This is both the parser's internal representation AND the API response
shape for GET /api/simulation/{id}/signals - one Pydantic model serves
both jobs, since duplicating "internal dataclass" + "API schema" would
just be two copies of the same fields to keep in sync. Field names are
camelCase to match the rest of this backend's public schema layer (see
models/cell.py's docstring for why).

Deliberately excludes anything about *how* a value should be displayed
(hex/decimal formatting, etc.) - `value` is the raw string VCD gave us
(e.g. "0", "1", "1010", "x"). Formatting is a frontend/M9 concern.
"""
from typing import List, Optional

from pydantic import BaseModel, Field


class Transition(BaseModel):
    time: int
    value: str


class ParsedSignal(BaseModel):
    # The VCD identifier code (e.g. "!", "\"") - not meaningful to a user,
    # but useful for debugging and for correlating two signals that
    # share one id (see VcdParser's module docstring on aliasing).
    id: str
    name: str
    fullName: str
    width: int
    # "wire", "reg", "integer", "real", etc. - whatever VCD's $var line
    # says. None only if the source VCD is malformed enough that even
    # this couldn't be read (should be rare).
    type: Optional[str] = None
    # Scope path from the root, e.g. ["testbench", "u_dut"] - NOT
    # including this signal's own name.
    hierarchy: List[str] = Field(default_factory=list)
    transitions: List[Transition] = Field(default_factory=list)


class ParsedWaveform(BaseModel):
    # Raw $timescale content (e.g. "1 s") if the file declared one.
    # Not one of the required extraction items, but essentially free to
    # capture while parsing and useful for a future waveform viewer's
    # time axis - see module docstring.
    timescale: Optional[str] = None
    signals: List[ParsedSignal] = Field(default_factory=list)
