"""
Looks up a simulation's persisted waveform.vcd (written by
SimulationService, M7) and parses it (Milestone 8).

Kept separate from VcdParser itself: this module knows about simulation
ids and the on-disk workspace layout; VcdParser only knows about VCD
text. That split is what lets VcdParser be reused unchanged if/when this
project parses a VCD from somewhere other than a simulation workspace.
"""
from pathlib import Path

from app.models.vcd import ParsedWaveform
from app.services.vcd_parser import VcdParser
from app.services.simulation_service import WAVEFORM_FILENAME


class SimulationNotFoundError(Exception):
    def __init__(self, simulation_id: str):
        self.simulation_id = simulation_id
        super().__init__(f"Simulation '{simulation_id}' not found")


class WaveformNotAvailableError(Exception):
    def __init__(self, simulation_id: str):
        self.simulation_id = simulation_id
        super().__init__(f"No waveform is available for simulation '{simulation_id}'")


class WaveformService:
    def __init__(self, simulations_dir: Path, parser: VcdParser):
        self._simulations_dir = simulations_dir
        self._parser = parser

    def get_signals(self, simulation_id: str) -> ParsedWaveform:
        workspace = self._simulations_dir / simulation_id
        if not workspace.is_dir():
            raise SimulationNotFoundError(simulation_id)

        vcd_path = workspace / WAVEFORM_FILENAME
        if not vcd_path.exists():
            # A real, distinct case, not a bug: compilation may have
            # failed, or the testbench simply never called $dumpvars -
            # see SimulationService/README for why RTLBook never forces
            # a waveform into existence.
            raise WaveformNotAvailableError(simulation_id)

        return self._parser.parse(vcd_path)
