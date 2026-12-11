"""
.rtlbook notebook schema (Milestone 4).

    {
      "version": "1.0",
      "metadata": { "id", "name", "createdAt", "updatedAt" },
      "cells": [ ... ]
    }

Deliberately excludes anything simulation-related: no stdout, no VCD, no
signal data. That data belongs to a simulation run (M5-M7), addressed by
its own id, and would make notebooks large, non-diffable, and quickly
stale if embedded here. A notebook file is pure source + structure.
"""
from typing import List

from pydantic import BaseModel, Field, field_validator

from app.models.cell import NotebookCellSchema

SCHEMA_VERSION = "1.0"


class NotebookMetadata(BaseModel):
    id: str
    name: str = "Untitled Notebook"
    createdAt: str
    updatedAt: str


class NotebookSummary(BaseModel):
    """Lightweight listing entry - used by GET /api/notebooks so the
    frontend's Load picker doesn't have to fetch every notebook's full
    cell content just to show a list."""

    id: str
    name: str
    updatedAt: str


class NotebookFile(BaseModel):
    version: str = SCHEMA_VERSION
    metadata: NotebookMetadata
    cells: List[NotebookCellSchema] = Field(default_factory=list)

    @field_validator("version")
    @classmethod
    def check_version(cls, v: str) -> str:
        if v != SCHEMA_VERSION:
            raise ValueError(
                f"Unsupported .rtlbook schema version '{v}' (this build supports '{SCHEMA_VERSION}')"
            )
        return v

    @field_validator("cells")
    @classmethod
    def check_cell_links(cls, cells: List[NotebookCellSchema]) -> List[NotebookCellSchema]:
        ids = [c.id for c in cells]
        if len(ids) != len(set(ids)):
            raise ValueError("Notebook contains duplicate cell ids")

        by_id = {c.id: c for c in cells}
        for cell in cells:
            linked = cell.metadata.linkedCellId
            if linked is None:
                continue
            partner = by_id.get(linked)
            if partner is None:
                raise ValueError(f"Cell '{cell.id}' links to unknown cell '{linked}'")
            if partner.metadata.linkedCellId != cell.id:
                raise ValueError(
                    f"Cell '{cell.id}' and '{linked}' must link back to each other"
                )
        return cells


class NotebookCreateRequest(BaseModel):
    name: str = "Untitled Notebook"
    cells: List[NotebookCellSchema] = Field(default_factory=list)


class NotebookSaveRequest(BaseModel):
    name: str
    cells: List[NotebookCellSchema] = Field(default_factory=list)
