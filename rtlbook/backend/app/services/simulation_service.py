"""
vvp integration (Milestone 7).

Pipeline: compile (reusing CompilationService.compile_in against a
*persistent* workspace, not compile()'s ephemeral one) -> if that
succeeds, run `vvp` on the resulting binary -> detect whether a VCD
waveform was produced -> return a structured result.

Unlike CompilationService, the workspace here is NOT deleted after the
request returns: it's kept under settings.simulations_dir, named by
simulation_id, so a later milestone's GET /api/simulation/{id}/* can
still read the waveform/logs. See the module docstring in
workspace_manager.py for the contrast with compile's fully ephemeral
temp directories.
"""
import re
import subprocess
import uuid
from pathlib import Path
from typing import Dict

from app.config import settings
from app.models.modules import NotebookCompileErrorEntry, NotebookSimulateResponse
from app.models.simulation import SimulateResponse
from app.services.compilation_service import CompilationService

# Matches the same diagnostic format CompilationService parses for the
# single-source path (design.v:17: message). Kept as its own copy here
# rather than importing CompilationService's private _ERROR_LINE_RE /
# _parse_errors: this path needs to resolve the matched filename back to
# a cellId afterward, which the single-source parser has no notion of -
# see simulate_multi's docstring.
_ERROR_LINE_RE = re.compile(r"^(?P<file>[^\s:][^:]*):(?P<line>\d+):\s*(?P<message>.*)$")

# Canonical name we rename the produced waveform to, if any. The user's
# testbench chooses its own $dumpfile("whatever.vcd") name (or none at
# all, if it doesn't call $dumpvars) - we don't control or assume that,
# we just look for whatever *.vcd showed up after running vvp and give
# it one predictable name so later milestones (waveform retrieval) have
# a fixed path to read, regardless of what the testbench named it.
WAVEFORM_FILENAME = "waveform.vcd"


class SimulationService:
    def __init__(self, compilation_service: CompilationService, simulations_dir: Path):
        self._compiler = compilation_service
        self._simulations_dir = simulations_dir
        self._simulations_dir.mkdir(parents=True, exist_ok=True)

    def simulate(self, rtl: str, testbench: str) -> SimulateResponse:
        simulation_id = uuid.uuid4().hex
        workspace = self._simulations_dir / simulation_id
        workspace.mkdir(parents=True, exist_ok=False)

        compile_result = self._compiler.compile_in(workspace, rtl, testbench)

        if not compile_result.success:
            return SimulateResponse(
                simulationId=simulation_id,
                compilationStatus="failed",
                simulationStatus="not_run",
                stdout=compile_result.stdout,
                stderr=compile_result.stderr,
                waveformAvailable=False,
                compileErrors=compile_result.errors,
            )

        sim_status, stdout, stderr = self._run_vvp(workspace)
        waveform_available = self._collect_waveform(workspace)

        return SimulateResponse(
            simulationId=simulation_id,
            compilationStatus="success",
            simulationStatus=sim_status,
            stdout=stdout,
            stderr=stderr,
            waveformAvailable=waveform_available,
            compileErrors=[],
        )

    def _run_vvp(self, workspace: Path) -> tuple[str, str, str]:
        """Returns (simulation_status, stdout, stderr)."""
        argv = [settings.vvp_path, "sim.out"]

        try:
            proc = subprocess.run(
                argv,
                cwd=workspace,
                capture_output=True,
                text=True,
                timeout=settings.simulate_timeout_seconds,
                shell=False,
            )
        except FileNotFoundError:
            return (
                "failed",
                "",
                (
                    f"Could not find the vvp executable ('{settings.vvp_path}'). "
                    f"Is Icarus Verilog installed and on PATH? (see README, or "
                    f"set RTLBOOK_VVP_PATH to its full path)"
                ),
            )
        except subprocess.TimeoutExpired as exc:
            # subprocess.run kills the child process itself before raising
            # this - an infinite/hung simulation can never outlive the
            # configured timeout and hang the server.
            partial_stdout = exc.stdout or ""
            return (
                "timeout",
                partial_stdout if isinstance(partial_stdout, str) else partial_stdout.decode(errors="replace"),
                f"Simulation timed out after {settings.simulate_timeout_seconds}s and was terminated.",
            )

        status = "completed" if proc.returncode == 0 else "failed"
        return status, proc.stdout, proc.stderr

    @staticmethod
    def _collect_waveform(workspace: Path) -> bool:
        """Looks for any *.vcd the simulation produced and, if found,
        renames the first one to a canonical filename. Returns whether a
        waveform is available at all."""
        vcd_files = sorted(workspace.glob("*.vcd"))
        if not vcd_files:
            return False

        canonical = workspace / WAVEFORM_FILENAME
        first = vcd_files[0]
        if first != canonical:
            first.rename(canonical)
        # Any additional *.vcd files (unusual - would mean the testbench
        # called $dumpfile more than once) are left as-is rather than
        # silently deleted; only the canonical one is what future
        # waveform-retrieval endpoints will read.
        return True

    def simulate_multi(
        self, design_sources: Dict[str, str], testbench: str
    ) -> NotebookSimulateResponse:
        """Notebook-wide module reuse feature: same pipeline as
        simulate(), but compiling multiple Design sources (one per
        contributing cell) together via CompilationService.compile_multi_in
        instead of a single design/testbench pair. Reuses _run_vvp and
        _collect_waveform unchanged - once compiled, running the
        resulting binary and finding its waveform doesn't care how many
        source files went into it.
        """
        simulation_id = uuid.uuid4().hex
        workspace = self._simulations_dir / simulation_id
        workspace.mkdir(parents=True, exist_ok=False)

        raw = self._compiler.compile_multi_in(workspace, design_sources, testbench)

        if not raw.success:
            return NotebookSimulateResponse(
                simulationId=simulation_id,
                compilationStatus="failed",
                simulationStatus="not_run",
                stdout=raw.stdout,
                stderr=raw.stderr,
                waveformAvailable=False,
                compileErrors=self._parse_errors_with_cell_mapping(raw.stderr, raw.filenames),
                includedCellIds=sorted(design_sources.keys()),
            )

        sim_status, stdout, stderr = self._run_vvp(workspace)
        waveform_available = self._collect_waveform(workspace)

        return NotebookSimulateResponse(
            simulationId=simulation_id,
            compilationStatus="success",
            simulationStatus=sim_status,
            stdout=stdout,
            stderr=stderr,
            waveformAvailable=waveform_available,
            compileErrors=[],
            includedCellIds=sorted(design_sources.keys()),
        )

    @staticmethod
    def _parse_errors_with_cell_mapping(
        stderr: str, filenames: Dict[str, str]
    ) -> "list[NotebookCompileErrorEntry]":
        """Same file:line:message extraction as CompilationService's
        single-source parser, plus resolving the matched filename back to
        the cellId that produced it (the "generated source -> notebook
        cell -> section -> line number" mapping the feature asks for).
        `testbench.v` maps to no cellId here since the caller doesn't
        pass its cell id down this deep - see notebook_run.py, which
        knows the target cell id and fills in `section`/`cellId` for
        testbench.v errors itself."""
        entries: "list[NotebookCompileErrorEntry]" = []
        for raw_line in stderr.splitlines():
            match = _ERROR_LINE_RE.match(raw_line.strip())
            if not match:
                continue
            file_name = match.group("file")
            entries.append(
                NotebookCompileErrorEntry(
                    file=file_name,
                    line=int(match.group("line")),
                    column=None,
                    message=match.group("message").strip(),
                    cellId=filenames.get(file_name),
                    section="design" if file_name in filenames else None,
                )
            )
        return entries
