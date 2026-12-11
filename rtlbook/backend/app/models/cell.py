"""
.rtlbook cell schema (Milestone 4).

Field names are camelCase (linkedCellId, executionState) rather than the
usual Python snake_case, deliberately: this module's job is to mirror
the on-disk/over-the-wire .rtlbook JSON format exactly, which is shared
with the frontend's TypeScript types (see frontend/src/types/notebook.ts
and notebookFile.ts). Keeping one casing convention for the file format
avoids an alias-mapping layer that would just be a source of bugs.

Execution state is intentionally minimal: only `{"status": "idle"}` is
ever written by the server today. Real run results (compiler output,
signals, waveforms) are simulation artifacts, addressed separately by a
future `simulation_id` starting in M5-M7, and must never be embedded in
notebook JSON - see NotebookFile in notebook.py for the fuller rationale.
"""
from typing import Annotated, Literal, Optional, Union

from pydantic import BaseModel, Field

CellType = Literal["markdown", "rtl", "testbench"]
CodeLanguage = Literal["verilog", "systemverilog"]


class CellMetadata(BaseModel):
    linkedCellId: Optional[str] = None


class ExecutionState(BaseModel):
    status: Literal["idle"] = "idle"


class MarkdownCellSchema(BaseModel):
    id: str
    type: Literal["markdown"]
    content: str
    metadata: CellMetadata = Field(default_factory=CellMetadata)
    executionState: ExecutionState = Field(default_factory=ExecutionState)


class RTLCellSchema(BaseModel):
    id: str
    type: Literal["rtl"]
    language: CodeLanguage
    content: str
    metadata: CellMetadata = Field(default_factory=CellMetadata)
    executionState: ExecutionState = Field(default_factory=ExecutionState)


class TestbenchCellSchema(BaseModel):
    id: str
    type: Literal["testbench"]
    language: CodeLanguage
    content: str
    metadata: CellMetadata = Field(default_factory=CellMetadata)
    executionState: ExecutionState = Field(default_factory=ExecutionState)


NotebookCellSchema = Annotated[
    Union[MarkdownCellSchema, RTLCellSchema, TestbenchCellSchema],
    Field(discriminator="type"),
]
