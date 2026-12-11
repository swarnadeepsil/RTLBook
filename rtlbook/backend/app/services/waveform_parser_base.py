"""
Abstract interface for waveform-file parsers (Milestone 8).

Exists so a future FST parser can be added as a sibling to VcdParser
without anything that consumes a parser (waveform_service.py, and later
any router) needing to change - they depend on this interface, not on
VcdParser specifically. Intentionally minimal: one method, no shared
implementation to inherit, since VCD and FST parsing share essentially
no code (different binary/text formats, different libraries).
"""
from abc import ABC, abstractmethod
from pathlib import Path

from app.models.vcd import ParsedWaveform


class WaveformParser(ABC):
    @abstractmethod
    def parse(self, path: Path) -> ParsedWaveform:
        """Parses a waveform file into the shared ParsedWaveform shape."""
        raise NotImplementedError
