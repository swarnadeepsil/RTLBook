"""
Request/response schema for the notebook-wide module reuse feature:
POST /api/notebook/modules (module browser) and
POST /api/notebook/simulate (dependency-aware run).

Kept separate from models/compile.py and models/simulation.py rather
than extending those models in place: those are used by /api/compile
and /api/simulate, whose existing response shape must not change (see
CompileErrorEntry's exact-key-set assertions in the M5 test suite).
NotebookCompileErrorEntry below is a superset (adds cellId/section) used
only by this feature's own response type.
"""
from typing import Dict, List, Literal, Optional

from pydantic import BaseModel, Field, field_validator

from app.services.cell_id import is_valid_cell_id


class ModuleBrowserRequest(BaseModel):
    # cellId -> Design content, for every RTL cell in the notebook
    modules: Dict[str, str] = Field(default_factory=dict)


class ModuleBrowserEntry(BaseModel):
    name: str
    cellIds: List[str]
    line: int


class ModuleBrowserResponse(BaseModel):
    modules: List[ModuleBrowserEntry] = Field(default_factory=list)
    # Convenience subset of `modules` where len(cellIds) > 1 - the same
    # information, just pre-filtered so the UI doesn't have to.
    duplicates: List[ModuleBrowserEntry] = Field(default_factory=list)


class NotebookSimulateRequest(BaseModel):
    targetCellId: str
    targetDesign: str
    testbench: str
    # cellId -> Design content for every OTHER RTL cell in the notebook -
    # candidates the dependency resolver may need to pull in. Testbench
    # content for cells other than the target is never sent, and
    # wouldn't be used even if it were - see "Testbench isolation" in
    # the README.
    otherModules: Dict[str, str] = Field(default_factory=dict)

    @field_validator("targetCellId")
    @classmethod
    def validate_target_cell_id(cls, v: str) -> str:
        # Cell ids reach the filesystem directly (compile_multi_in writes
        # "cell_<id>.v") - reject anything that isn't a plain
        # alphanumeric/underscore/hyphen token before it gets anywhere
        # near a path, rather than relying on incidental string-join
        # behavior to contain a malformed one (see cell_id.py's docstring).
        if not is_valid_cell_id(v):
            raise ValueError(f"Invalid cell id: {v!r}")
        return v

    @field_validator("otherModules")
    @classmethod
    def validate_other_module_ids(cls, v: Dict[str, str]) -> Dict[str, str]:
        for key in v:
            if not is_valid_cell_id(key):
                raise ValueError(f"Invalid cell id: {key!r}")
        return v


class NotebookCompileErrorEntry(BaseModel):
    file: str
    line: Optional[int] = None
    column: Optional[int] = None
    message: str
    # Source-mapped back to the originating cell where possible - None
    # for errors that aren't tied to one file (e.g. a resolution failure
    # that happened before compilation even started).
    cellId: Optional[str] = None
    section: Optional[Literal["design", "testbench"]] = None


CompilationStatus = Literal["success", "failed"]
SimulationStatus = Literal["completed", "failed", "timeout", "not_run"]


class NotebookSimulateResponse(BaseModel):
    # None only when dependency resolution itself failed (duplicate/
    # missing module) before any workspace was even created.
    simulationId: Optional[str] = None
    compilationStatus: CompilationStatus
    simulationStatus: SimulationStatus
    stdout: str
    stderr: str
    waveformAvailable: bool
    compileErrors: List[NotebookCompileErrorEntry] = Field(default_factory=list)
    # Which cells' Design sources actually got compiled in for this run
    # (always includes targetCellId) - transparency into what the
    # resolver decided, useful for debugging and for the module browser
    # to cross-reference.
    includedCellIds: List[str] = Field(default_factory=list)
