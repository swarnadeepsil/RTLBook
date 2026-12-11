"""
GET /api/simulation/{id}/signals (Milestone 8).

Deliberately a separate router/path prefix from routers/simulate.py:
POST /api/simulate *runs* a simulation; GET /api/simulation/{id}/*
*retrieves* results from one that already ran, per the M0 API design.
Only /signals is implemented here - /status and /waveform (raw file
retrieval) remain for a later milestone, matching the "only build what
this milestone actually needs" discipline used throughout the project.
"""
from fastapi import APIRouter, HTTPException

from app.config import settings
from app.models.vcd import ParsedWaveform
from app.services.vcd_parser import VcdParser
from app.services.waveform_service import (
    SimulationNotFoundError,
    WaveformNotAvailableError,
    WaveformService,
)

router = APIRouter(tags=["simulation"])
_service = WaveformService(settings.simulations_dir, VcdParser())


@router.get("/simulation/{simulation_id}/signals", response_model=ParsedWaveform)
def get_simulation_signals(simulation_id: str) -> ParsedWaveform:
    try:
        return _service.get_signals(simulation_id)
    except SimulationNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except WaveformNotAvailableError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
