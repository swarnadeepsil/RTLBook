"""
Request/response schema for POST /api/compile (Milestone 5).

Separate from models/simulation.py (M7) on purpose: compiling and
simulating are distinct operations with distinct result shapes, even
though M7's /api/simulate will internally reuse CompilationService as
its first step.
"""
from typing import List, Optional

from pydantic import BaseModel, Field


class CompileRequest(BaseModel):
    rtl: str
    testbench: str


class CompileErrorEntry(BaseModel):
    file: str
    line: Optional[int] = None
    # Icarus Verilog does not report column numbers in its diagnostics,
    # so this is always None today. The field is kept (rather than
    # dropped) because the response shape was specified with it, and a
    # future simulator (Verilator, etc.) may actually provide it.
    column: Optional[int] = None
    message: str


class CompileResponse(BaseModel):
    success: bool
    stdout: str
    stderr: str
    errors: List[CompileErrorEntry] = Field(default_factory=list)
