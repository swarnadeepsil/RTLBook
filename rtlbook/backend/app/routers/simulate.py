"""
POST /api/simulate (Milestone 7).

Thin per the project's router/service split - all real logic lives in
SimulationService (which itself delegates compilation to
CompilationService).
"""
from fastapi import APIRouter

from app.config import settings
from app.models.simulation import SimulateRequest, SimulateResponse
from app.services.compilation_service import CompilationService
from app.services.simulation_service import SimulationService
from app.services.workspace_manager import WorkspaceManager

router = APIRouter(tags=["simulate"])
_compilation_service = CompilationService(WorkspaceManager())
_service = SimulationService(_compilation_service, settings.simulations_dir)


@router.post("/simulate", response_model=SimulateResponse)
def simulate_verilog(request: SimulateRequest) -> SimulateResponse:
    return _service.simulate(request.rtl, request.testbench)
