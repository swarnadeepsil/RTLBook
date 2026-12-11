"""
Notebook CRUD API (Milestone 4).

Thin per the M1 architecture principle - all real logic lives in
NotebookManager; this module is just request/response + error mapping.
"""
from fastapi import APIRouter, HTTPException
from pydantic import ValidationError

from app.config import settings
from app.models.notebook import (
    NotebookCreateRequest,
    NotebookFile,
    NotebookSaveRequest,
    NotebookSummary,
)
from app.services.notebook_manager import (
    NotebookManager,
    NotebookNotFoundError,
    NotebookValidationError,
)

router = APIRouter(tags=["notebooks"])
_manager = NotebookManager(settings.notebooks_dir)


@router.post("/notebooks", response_model=NotebookFile)
def create_notebook(request: NotebookCreateRequest) -> NotebookFile:
    try:
        return _manager.create(request)
    except ValidationError as exc:
        # e.g. a submitted cell links to a partner that doesn't exist,
        # or two cells don't link back to each other reciprocally
        raise HTTPException(status_code=422, detail=str(exc))


@router.get("/notebooks", response_model=list[NotebookSummary])
def list_notebooks() -> list[NotebookSummary]:
    return _manager.list()


@router.get("/notebooks/{notebook_id}", response_model=NotebookFile)
def get_notebook(notebook_id: str) -> NotebookFile:
    try:
        return _manager.get(notebook_id)
    except NotebookNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except NotebookValidationError as exc:
        raise HTTPException(status_code=500, detail=str(exc))


@router.put("/notebooks/{notebook_id}", response_model=NotebookFile)
def save_notebook(notebook_id: str, request: NotebookSaveRequest) -> NotebookFile:
    try:
        return _manager.save(notebook_id, request)
    except NotebookNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except ValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
