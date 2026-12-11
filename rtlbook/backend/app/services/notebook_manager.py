"""
Notebook persistence (Milestone 4).

Notebooks are stored as one .rtlbook JSON file per notebook under
`settings.notebooks_dir`. This is a local-filesystem MVP store - see
the M0 architecture note on sandboxing: swapping this for a database
or object store later just means changing this one class, not any
router or frontend code.
"""
import json
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import List

from pydantic import ValidationError

from app.models.notebook import (
    SCHEMA_VERSION,
    NotebookCreateRequest,
    NotebookFile,
    NotebookMetadata,
    NotebookSaveRequest,
    NotebookSummary,
)


class NotebookNotFoundError(Exception):
    def __init__(self, notebook_id: str):
        self.notebook_id = notebook_id
        super().__init__(f"Notebook '{notebook_id}' not found")


class NotebookValidationError(Exception):
    def __init__(self, message: str):
        super().__init__(message)


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class NotebookManager:
    def __init__(self, storage_dir: Path):
        self.storage_dir = storage_dir
        self.storage_dir.mkdir(parents=True, exist_ok=True)

    def _path(self, notebook_id: str) -> Path:
        # notebook_id is always a uuid4 hex string we generated ourselves
        # (see create()), never taken verbatim from a URL path segment
        # elsewhere, so there's no path-traversal input here to sanitize.
        return self.storage_dir / f"{notebook_id}.rtlbook"

    def create(self, request: NotebookCreateRequest) -> NotebookFile:
        notebook_id = uuid.uuid4().hex
        now = _now_iso()
        notebook = NotebookFile(
            version=SCHEMA_VERSION,
            metadata=NotebookMetadata(
                id=notebook_id, name=request.name, createdAt=now, updatedAt=now
            ),
            cells=request.cells,
        )
        self._write(notebook)
        return notebook

    def get(self, notebook_id: str) -> NotebookFile:
        path = self._path(notebook_id)
        if not path.exists():
            raise NotebookNotFoundError(notebook_id)
        try:
            return NotebookFile.model_validate_json(path.read_text())
        except (ValidationError, json.JSONDecodeError) as exc:
            raise NotebookValidationError(f"Stored notebook '{notebook_id}' is corrupt: {exc}")

    def list(self) -> List[NotebookSummary]:
        summaries: List[NotebookSummary] = []
        for path in self.storage_dir.glob("*.rtlbook"):
            try:
                notebook = NotebookFile.model_validate_json(path.read_text())
            except (ValidationError, json.JSONDecodeError):
                continue  # skip corrupt files rather than failing the whole list
            summaries.append(
                NotebookSummary(
                    id=notebook.metadata.id,
                    name=notebook.metadata.name,
                    updatedAt=notebook.metadata.updatedAt,
                )
            )
        summaries.sort(key=lambda s: s.updatedAt, reverse=True)
        return summaries

    def save(self, notebook_id: str, request: NotebookSaveRequest) -> NotebookFile:
        existing = self.get(notebook_id)  # raises NotebookNotFoundError if missing
        updated = NotebookFile(
            version=SCHEMA_VERSION,
            metadata=NotebookMetadata(
                id=notebook_id,
                name=request.name,
                createdAt=existing.metadata.createdAt,
                updatedAt=_now_iso(),
            ),
            cells=request.cells,
        )
        self._write(updated)
        return updated

    def _write(self, notebook: NotebookFile) -> None:
        path = self._path(notebook.metadata.id)
        path.write_text(notebook.model_dump_json(indent=2))
