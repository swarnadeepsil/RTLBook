"""
POST /api/notebook/auto-test (Auto Random Testing feature).

Thin per the project's router/service split - all logic lives in
AutoTestService, which itself reuses SimulationService (unchanged) and
module_index.py (unchanged, from the module reuse feature).
"""
from fastapi import APIRouter

from app.config import settings
from app.models.auto_test import AutoTestRequest, AutoTestResponse
from app.services.auto_test_service import AutoTestService
from app.services.compilation_service import CompilationService
from app.services.simulation_service import SimulationService
from app.services.workspace_manager import WorkspaceManager

router = APIRouter(tags=["auto-test"])
_compilation_service = CompilationService(WorkspaceManager())
_simulation_service = SimulationService(_compilation_service, settings.simulations_dir)
_service = AutoTestService(_simulation_service)


@router.post("/notebook/auto-test", response_model=AutoTestResponse)
def run_auto_test(request: AutoTestRequest) -> AutoTestResponse:
    return _service.run(
        target_cell_id=request.targetCellId,
        design=request.design,
        test_count=request.testCount,
        seed=request.seed,
        other_modules=request.otherModules,
        module_name=request.moduleName,
    )
