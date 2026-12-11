"""
Request/response schema for POST /api/simulate (Milestone 7).
"""
from typing import List, Literal

from pydantic import BaseModel, Field

from app.models.compile import CompileErrorEntry


class SimulateRequest(BaseModel):
    rtl: str
    testbench: str


CompilationStatus = Literal["success", "failed"]
# "not_run": compilation failed, so simulation was never attempted.
# "timeout": vvp was killed after exceeding the configured time limit.
# "failed": vvp ran but exited with a non-zero return code.
# "completed": vvp ran and exited zero.
SimulationStatus = Literal["completed", "failed", "timeout", "not_run"]


class SimulateResponse(BaseModel):
    simulationId: str
    compilationStatus: CompilationStatus
    simulationStatus: SimulationStatus
    stdout: str
    stderr: str
    waveformAvailable: bool
    # Structured compile errors, same shape as /api/compile - only
    # populated when compilationStatus is "failed". Not in the milestone
    # spec's literal field list, but free to include since it's the same
    # data /api/compile already returns and saves the frontend from a
    # second round trip to explain *why* compilation failed.
    compileErrors: List[CompileErrorEntry] = Field(default_factory=list)
