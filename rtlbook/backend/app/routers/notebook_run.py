"""
Notebook-wide module reuse feature: dependency-aware compilation/
simulation, and the module browser.

Two endpoints:
  POST /api/notebook/modules  - module discovery + duplicate listing
                                 for the whole notebook (UI browser panel)
  POST /api/notebook/simulate - runs one cell, automatically including
                                 whatever other cells' Design sections it
                                 depends on

Thin per the project's router/service split: resolution logic lives in
module_index.py, compilation/simulation in Compilation/SimulationService.
"""
from fastapi import APIRouter, HTTPException

from app.config import settings
from app.models.modules import (
    ModuleBrowserEntry,
    ModuleBrowserRequest,
    ModuleBrowserResponse,
    NotebookSimulateRequest,
    NotebookSimulateResponse,
)
from app.services.compilation_service import CompilationService
from app.services.module_index import (
    DuplicateModuleError,
    MissingModuleError,
    build_module_browser,
    resolve_dependencies,
)
from app.services.simulation_service import SimulationService
from app.services.workspace_manager import WorkspaceManager

router = APIRouter(tags=["notebook"])
_compilation_service = CompilationService(WorkspaceManager())
_simulation_service = SimulationService(_compilation_service, settings.simulations_dir)


@router.post("/notebook/modules", response_model=ModuleBrowserResponse)
def get_module_browser(request: ModuleBrowserRequest) -> ModuleBrowserResponse:
    entries = build_module_browser(request.modules)
    response_entries = [
        ModuleBrowserEntry(name=e.name, cellIds=e.cell_ids, line=e.line) for e in entries
    ]
    duplicates = [e for e in response_entries if len(e.cellIds) > 1]
    return ModuleBrowserResponse(modules=response_entries, duplicates=duplicates)


@router.post("/notebook/simulate", response_model=NotebookSimulateResponse)
def notebook_simulate(request: NotebookSimulateRequest) -> NotebookSimulateResponse:
    sources = {request.targetCellId: request.targetDesign, **request.otherModules}

    try:
        included = resolve_dependencies(request.targetCellId, sources)
    except MissingModuleError as exc:
        return NotebookSimulateResponse(
            simulationId=None,
            compilationStatus="failed",
            simulationStatus="not_run",
            stdout="",
            stderr=str(exc),
            waveformAvailable=False,
            compileErrors=[
                {
                    "file": f"cell_{exc.used_by_cell_id}.v",
                    "line": exc.line,
                    "column": None,
                    "message": str(exc),
                    "cellId": exc.used_by_cell_id,
                    "section": "design",
                }
            ],
            includedCellIds=[],
        )
    except DuplicateModuleError as exc:
        return NotebookSimulateResponse(
            simulationId=None,
            compilationStatus="failed",
            simulationStatus="not_run",
            stdout="",
            stderr=str(exc),
            waveformAvailable=False,
            compileErrors=[
                {
                    "file": "<module resolution>",
                    "line": None,
                    "column": None,
                    "message": str(exc),
                    "cellId": None,
                    "section": None,
                }
            ],
            includedCellIds=[],
        )

    design_sources = {cell_id: sources[cell_id] for cell_id in included}
    result = _simulation_service.simulate_multi(design_sources, request.testbench)

    # testbench.v errors carry no cellId from simulate_multi (it only
    # knows about design filenames) - fill in the target cell's identity
    # here, since the router is the layer that actually knows "this
    # testbench belongs to targetCellId".
    for error in result.compileErrors:
        if error.file == "testbench.v" and error.cellId is None:
            error.cellId = request.targetCellId
            error.section = "testbench"

    return result
