"""
Icarus Verilog integration (Milestone 5).

Pipeline: write design.v + testbench.v into an isolated workspace, run
`iverilog` as an argv list (never a shell string - see the module-level
note below), capture stdout/stderr/return code, and parse per-error
file:line:message entries out of stderr.
"""
import re
import subprocess
from dataclasses import dataclass, field
from pathlib import Path
from typing import Dict, List

from app.config import settings
from app.models.compile import CompileErrorEntry, CompileResponse
from app.services.cell_id import is_valid_cell_id
from app.services.workspace_manager import WorkspaceManager

# Matches Icarus Verilog's diagnostic line format, e.g.:
#   design.v:17: syntax error
#   testbench.v:5: error: port ``foo'' is not a port of u_dut.
# Icarus never emits a column number, so `column` in the parsed entry is
# always None - we don't invent one.
_ERROR_LINE_RE = re.compile(r"^(?P<file>[^\s:][^:]*):(?P<line>\d+):\s*(?P<message>.*)$")


@dataclass
class MultiCompileRawResult:
    """Raw result of compile_multi_in - deliberately not a Pydantic
    response model (that's NotebookSimulateResponse, assembled by the
    caller): this just carries what's needed to build one, including the
    filename->cellId map needed for source-mapped error parsing."""

    success: bool
    stdout: str
    stderr: str
    filenames: Dict[str, str] = field(default_factory=dict)  # "cell_<id>.v" -> cellId


class CompilationService:
    def __init__(self, workspace_manager: WorkspaceManager):
        self._workspaces = workspace_manager

    def compile(self, rtl: str, testbench: str) -> CompileResponse:
        """Compiles into a fresh, auto-deleted temp workspace - used by
        POST /api/compile, where nothing needs to survive past the
        response."""
        with self._workspaces.create() as workspace:
            return self.compile_in(workspace, rtl, testbench)

    def compile_in(self, workspace: Path, rtl: str, testbench: str) -> CompileResponse:
        """Same compilation, but into a workspace the caller owns and is
        responsible for cleaning up (or not) - used by SimulationService
        (M7), which needs the compiled binary (and, later, the workspace
        directory itself) to still exist after this call returns so it
        can run vvp against it and keep the resulting waveform around."""
        design_path = workspace / "design.v"
        testbench_path = workspace / "testbench.v"
        output_path = workspace / "sim.out"

        design_path.write_text(rtl)
        testbench_path.write_text(testbench)

        # argv list, never a shell string: subprocess.run here takes a
        # list and (with the default shell=False) execs iverilog
        # directly, so there is no shell to inject into regardless of
        # what the RTL/testbench source contains.
        #
        # Relative filenames (not design_path/testbench_path's full
        # paths) are passed deliberately: iverilog echoes back exactly
        # what it's given in diagnostics, and we want "design.v:17:...",
        # not "/tmp/rtlbook_xyz/design.v:17:...".
        argv = [
            settings.iverilog_path,
            "-g2012",
            "-o",
            output_path.name,
            design_path.name,
            testbench_path.name,
        ]

        try:
            proc = subprocess.run(
                argv,
                cwd=workspace,
                capture_output=True,
                text=True,
                timeout=settings.compile_timeout_seconds,
                shell=False,
            )
        except FileNotFoundError:
            return CompileResponse(
                success=False,
                stdout="",
                stderr=(
                    f"Could not find the Icarus Verilog executable "
                    f"('{settings.iverilog_path}'). Is it installed and on "
                    f"PATH? (see README for install instructions, or set "
                    f"RTLBOOK_IVERILOG_PATH to its full path)"
                ),
                errors=[],
            )
        except subprocess.TimeoutExpired:
            return CompileResponse(
                success=False,
                stdout="",
                stderr=f"Compilation timed out after {settings.compile_timeout_seconds}s",
                errors=[],
            )

        return CompileResponse(
            success=(proc.returncode == 0),
            stdout=proc.stdout,
            stderr=proc.stderr,
            errors=self._parse_errors(proc.stderr),
        )

    @staticmethod
    def _parse_errors(stderr: str) -> List[CompileErrorEntry]:
        entries: List[CompileErrorEntry] = []
        for raw_line in stderr.splitlines():
            match = _ERROR_LINE_RE.match(raw_line.strip())
            if not match:
                # Summary/noise lines ("I give up.", "N error(s) during
                # elaboration.", the "*** These modules were missing"
                # block) don't match and are skipped here - they're still
                # present verbatim in the response's `stderr` field.
                continue
            entries.append(
                CompileErrorEntry(
                    file=match.group("file"),
                    line=int(match.group("line")),
                    column=None,
                    message=match.group("message").strip(),
                )
            )
        return entries

    def compile_multi_in(
        self, workspace: Path, design_sources: Dict[str, str], testbench: str
    ) -> "MultiCompileRawResult":
        """Compiles multiple Design sources (one per contributing
        notebook cell, for the module-reuse feature) plus one testbench
        together. Each design source is written as `cell_<cellId>.v` so
        errors stay traceable to the cell they came from (the returned
        `filenames` map is exactly that file->cellId lookup for the
        caller to do source-mapped error parsing with - see
        module_index.py's resolver, which produces `design_sources`, and
        routers/notebook_run.py, which maps errors back to cells).

        Deliberately a separate method from compile()/compile_in() rather
        than a generalization of either - those two remain untouched so
        every existing test/behavior for the single-design-file path is
        unaffected by this feature.
        """
        filenames: Dict[str, str] = {}
        for cell_id, content in design_sources.items():
            # Defense in depth: NotebookSimulateRequest/AutoTestRequest
            # already reject a malformed cell_id at the API boundary
            # (see models/modules.py, models/auto_test.py), but this
            # method writes directly to the filesystem and shouldn't
            # trust that every future caller goes through those models.
            if not is_valid_cell_id(cell_id):
                return MultiCompileRawResult(
                    success=False,
                    stdout="",
                    stderr=f"Invalid cell id: {cell_id!r}",
                    filenames={},
                )
            filename = f"cell_{cell_id}.v"
            (workspace / filename).write_text(content)
            filenames[filename] = cell_id

        testbench_path = workspace / "testbench.v"
        testbench_path.write_text(testbench)
        output_path = workspace / "sim.out"

        argv = [
            settings.iverilog_path,
            "-g2012",
            "-o",
            output_path.name,
            *filenames.keys(),
            testbench_path.name,
        ]

        try:
            proc = subprocess.run(
                argv,
                cwd=workspace,
                capture_output=True,
                text=True,
                timeout=settings.compile_timeout_seconds,
                shell=False,
            )
        except FileNotFoundError:
            return MultiCompileRawResult(
                success=False,
                stdout="",
                stderr=(
                    f"Could not find the Icarus Verilog executable "
                    f"('{settings.iverilog_path}'). Is it installed and on "
                    f"PATH? (see README for install instructions, or set "
                    f"RTLBOOK_IVERILOG_PATH to its full path)"
                ),
                filenames=filenames,
            )
        except subprocess.TimeoutExpired:
            return MultiCompileRawResult(
                success=False,
                stdout="",
                stderr=f"Compilation timed out after {settings.compile_timeout_seconds}s",
                filenames=filenames,
            )

        return MultiCompileRawResult(
            success=(proc.returncode == 0),
            stdout=proc.stdout,
            stderr=proc.stderr,
            filenames=filenames,
        )
