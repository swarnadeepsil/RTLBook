"""
Tests run against the real `iverilog`/`vvp` binaries (no mocking), same
policy as test_compilation_service.py. See that file's note on why
`design` is never used as a module name in fixtures here.
"""
import shutil

import pytest

from app.config import settings
from app.services.compilation_service import CompilationService
from app.services.simulation_service import SimulationService
from app.services.workspace_manager import WorkspaceManager

pytestmark = pytest.mark.skipif(
    shutil.which("iverilog") is None or shutil.which("vvp") is None,
    reason="iverilog/vvp not installed - see README for install instructions",
)

DUT = """\
module dut(input wire clk, output reg out);
  initial out = 0;
  always @(posedge clk) out <= ~out;
endmodule
"""

TESTBENCH_WITH_DUMP = """\
module testbench;
  reg clk = 0;
  wire out;
  dut u_dut(.clk(clk), .out(out));
  initial begin
    $dumpfile("whatever_name.vcd");
    $dumpvars(0, testbench);
    #20 $finish;
  end
  always #5 clk = ~clk;
endmodule
"""

TESTBENCH_NO_DUMP = """\
module testbench;
  reg clk = 0;
  wire out;
  dut u_dut(.clk(clk), .out(out));
  initial #20 $finish;
  always #5 clk = ~clk;
endmodule
"""

TESTBENCH_FATAL = """\
module testbench;
  initial $fatal(1, "boom");
endmodule
"""

TESTBENCH_INFINITE = """\
module testbench;
  initial forever #1;
endmodule
"""

SYNTAX_ERROR_RTL = "module dut(input wire clk, output reg out) endmodule"


@pytest.fixture
def service(tmp_path):
    return SimulationService(CompilationService(WorkspaceManager()), tmp_path / "simulations")


def test_simulation_completes_and_captures_waveform(service):
    result = service.simulate(DUT, TESTBENCH_WITH_DUMP)
    assert result.compilationStatus == "success"
    assert result.simulationStatus == "completed"
    assert result.waveformAvailable is True
    assert "$finish called" in result.stdout
    assert result.simulationId


def test_waveform_unavailable_without_dumpvars(service):
    result = service.simulate(DUT, TESTBENCH_NO_DUMP)
    assert result.simulationStatus == "completed"
    assert result.waveformAvailable is False


def test_waveform_file_actually_written_to_disk(service, tmp_path):
    result = service.simulate(DUT, TESTBENCH_WITH_DUMP)
    workspace = tmp_path / "simulations" / result.simulationId
    assert (workspace / "waveform.vcd").exists()


def test_compilation_failure_skips_simulation(service):
    result = service.simulate(SYNTAX_ERROR_RTL, TESTBENCH_NO_DUMP)
    assert result.compilationStatus == "failed"
    assert result.simulationStatus == "not_run"
    assert result.waveformAvailable is False
    assert len(result.compileErrors) >= 1


def test_runtime_failure_is_reported(service):
    result = service.simulate("", TESTBENCH_FATAL)
    assert result.compilationStatus == "success"
    assert result.simulationStatus == "failed"
    assert "FATAL" in result.stdout


def test_timeout_is_enforced_and_never_hangs(service, monkeypatch):
    monkeypatch.setattr(settings, "simulate_timeout_seconds", 1)
    result = service.simulate("", TESTBENCH_INFINITE)
    assert result.simulationStatus == "timeout"
    assert "timed out" in result.stderr
