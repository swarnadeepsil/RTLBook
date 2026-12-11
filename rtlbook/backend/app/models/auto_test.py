"""
Request/response schema for POST /api/notebook/auto-test (Auto Random
Testing feature).

A single response shape covers both success and every listed error case
(no module found, ambiguous module, unsupported port, sequential design,
compilation failure, simulation failure, timeout, invalid test count,
simulator unavailable) via status="error" + a clear errorMessage,
rather than inventing a distinct shape per error kind - keeps the
contract simple and frontend rendering uniform.
"""
from typing import Dict, List, Literal, Optional

from pydantic import BaseModel, Field, field_validator

from app.services.cell_id import is_valid_cell_id


class AutoTestRequest(BaseModel):
    targetCellId: str
    design: str
    # Explicit override when the Design defines more than one module;
    # if omitted, the Design must define exactly one.
    moduleName: Optional[str] = None
    testCount: int = Field(ge=1)
    seed: Optional[int] = None
    # Same shape/meaning as NotebookSimulateRequest.otherModules - every
    # other RTL cell's Design content, for the module-reuse dependency
    # resolver. Never testbench content.
    otherModules: Dict[str, str] = Field(default_factory=dict)

    @field_validator("targetCellId")
    @classmethod
    def validate_target_cell_id(cls, v: str) -> str:
        # See NotebookSimulateRequest's identical validator in
        # models/modules.py for why - same filesystem-facing risk,
        # same fix, applied here since AutoTestService also calls
        # compile_multi_in via simulate_multi.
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


class AutoTestPortInfo(BaseModel):
    name: str
    direction: Literal["input", "output", "inout"]
    width: int
    signed: bool


class AutoTestVectorResult(BaseModel):
    test: int
    # portName -> raw VCD-style bit string ("00101101", "xxxxxxxx") -
    # never a converted int; see auto_test_result_parser.py.
    values: Dict[str, str]


class AutoTestResponse(BaseModel):
    status: Literal["success", "error"]
    errorMessage: Optional[str] = None

    moduleName: Optional[str] = None
    ports: List[AutoTestPortInfo] = Field(default_factory=list)

    testsRequested: int = 0
    testsExecuted: int = 0
    seed: Optional[int] = None

    simulationId: Optional[str] = None
    waveformAvailable: bool = False
    includedCellIds: List[str] = Field(default_factory=list)

    results: List[AutoTestVectorResult] = Field(default_factory=list)

    # Kept available for debugging even on success, per the feature
    # request ("Keep the normal compilation/simulation output available
    # for debugging").
    stdout: str = ""
    stderr: str = ""
