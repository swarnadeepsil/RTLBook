"""
POST /api/compile (Milestone 5).

Thin per the project's router/service split - all real logic lives in
CompilationService.
"""
from fastapi import APIRouter

from app.config import settings
from app.models.compile import CompileRequest, CompileResponse
from app.services.compilation_service import CompilationService
from app.services.workspace_manager import WorkspaceManager

router = APIRouter(tags=["compile"])
_service = CompilationService(WorkspaceManager())


@router.post("/compile", response_model=CompileResponse)
def compile_verilog(request: CompileRequest) -> CompileResponse:
    return _service.compile(request.rtl, request.testbench)
