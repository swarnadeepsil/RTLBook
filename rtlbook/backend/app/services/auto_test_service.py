"""
Auto Random Testing orchestration.

Deliberately built almost entirely out of existing pieces rather than a
new simulation pathway: module dependency resolution reuses
module_index.py (the notebook-wide module reuse feature) unchanged, and
compilation/simulation reuses SimulationService.simulate_multi unchanged
(the exact same one module reuse uses) - so a waveform produced by an
auto-test is a completely ordinary simulation result as far as the rest
of RTLBook is concerned. No second waveform system, no second
compilation pathway.
"""
import random
from typing import Dict, Optional

from app.config import settings
from app.models.auto_test import AutoTestPortInfo, AutoTestResponse, AutoTestVectorResult
from app.services.auto_test_result_parser import parse_auto_test_output
from app.services.auto_testbench_generator import generate_auto_testbench
from app.services.module_index import DuplicateModuleError, MissingModuleError, resolve_dependencies
from app.services.port_parser import (
    AmbiguousModuleError,
    NoModuleFoundError,
    UnsupportedPortError,
    parse_module_ports,
)
from app.services.random_test_generator import generate_test_vectors
from app.services.sequential_detector import looks_sequential
from app.services.simulation_service import SimulationService


class AutoTestService:
    def __init__(self, simulation_service: SimulationService):
        self._simulation_service = simulation_service

    def run(
        self,
        target_cell_id: str,
        design: str,
        test_count: int,
        seed: Optional[int],
        other_modules: Dict[str, str],
        module_name: Optional[str] = None,
    ) -> AutoTestResponse:
        if test_count < 1 or test_count > settings.auto_test_max_count:
            return self._error(
                f"Test count must be between 1 and {settings.auto_test_max_count} "
                f"(got {test_count})."
            )

        try:
            interface = parse_module_ports(design, module_name)
        except (NoModuleFoundError, AmbiguousModuleError, UnsupportedPortError) as exc:
            return self._error(str(exc))

        if looks_sequential(design, interface.ports):
            return self._error(
                "Automatic Random Testing currently supports combinational designs "
                "only. This design appears to use clocked logic (a clocked always "
                "block, or a clock/reset-like port name) - generating a "
                "combinational-only testbench for it would produce meaningless "
                "results, so this isn't attempted. Use a manual testbench with "
                "clock/reset handling instead."
            )

        actual_seed = seed if seed is not None else random.randrange(0, 2**31 - 1)
        input_ports = [p for p in interface.ports if p.direction == "input"]
        vectors = generate_test_vectors(input_ports, test_count, actual_seed)
        testbench_source = generate_auto_testbench(interface, vectors)

        sources = {target_cell_id: design, **other_modules}
        try:
            included = resolve_dependencies(target_cell_id, sources)
        except MissingModuleError as exc:
            return self._error(str(exc), interface=interface, seed=actual_seed)
        except DuplicateModuleError as exc:
            return self._error(str(exc), interface=interface, seed=actual_seed)

        design_sources = {cid: sources[cid] for cid in included}
        sim_result = self._simulation_service.simulate_multi(design_sources, testbench_source)

        if sim_result.compilationStatus != "success":
            return self._error(
                "Compilation failed while building the automatic test. "
                "See stdout/stderr for details.",
                interface=interface,
                seed=actual_seed,
                stdout=sim_result.stdout,
                stderr=sim_result.stderr,
                included_cell_ids=sorted(included),
            )

        if sim_result.simulationStatus == "timeout":
            return self._error(
                "The automatic test simulation timed out.",
                interface=interface,
                seed=actual_seed,
                stdout=sim_result.stdout,
                stderr=sim_result.stderr,
                included_cell_ids=sorted(included),
            )
        if sim_result.simulationStatus != "completed":
            return self._error(
                "The automatic test simulation failed to complete.",
                interface=interface,
                seed=actual_seed,
                stdout=sim_result.stdout,
                stderr=sim_result.stderr,
                included_cell_ids=sorted(included),
            )

        raw_results = parse_auto_test_output(sim_result.stdout)
        results = [
            AutoTestVectorResult(test=i + 1, values=values) for i, values in enumerate(raw_results)
        ]

        return AutoTestResponse(
            status="success",
            moduleName=interface.name,
            ports=[
                AutoTestPortInfo(name=p.name, direction=p.direction, width=p.width, signed=p.signed)
                for p in interface.ports
            ],
            testsRequested=test_count,
            testsExecuted=len(results),
            seed=actual_seed,
            simulationId=sim_result.simulationId,
            waveformAvailable=sim_result.waveformAvailable,
            includedCellIds=sorted(included),
            results=results,
            stdout=sim_result.stdout,
            stderr=sim_result.stderr,
        )

    @staticmethod
    def _error(
        message: str,
        interface=None,
        seed: Optional[int] = None,
        stdout: str = "",
        stderr: str = "",
        included_cell_ids=None,
    ) -> AutoTestResponse:
        return AutoTestResponse(
            status="error",
            errorMessage=message,
            moduleName=interface.name if interface else None,
            ports=[
                AutoTestPortInfo(name=p.name, direction=p.direction, width=p.width, signed=p.signed)
                for p in (interface.ports if interface else [])
            ],
            seed=seed,
            stdout=stdout,
            stderr=stderr,
            includedCellIds=included_cell_ids or [],
        )
