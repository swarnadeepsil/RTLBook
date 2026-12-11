"""
Integration test: real iverilog/vvp produces the VCD, then VcdParser
parses that real file - not a hand-written fixture. Complements
test_vcd_parser.py's unit tests with an end-to-end sanity check.
"""
import shutil

import pytest

from app.services.compilation_service import CompilationService
from app.services.simulation_service import SimulationService
from app.services.vcd_parser import VcdParser
from app.services.waveform_service import (
    SimulationNotFoundError,
    WaveformNotAvailableError,
    WaveformService,
)
from app.services.workspace_manager import WorkspaceManager

pytestmark = pytest.mark.skipif(
    shutil.which("iverilog") is None or shutil.which("vvp") is None,
    reason="iverilog/vvp not installed - see README for install instructions",
)

DUT = """\
module dut(input wire clk, input wire [3:0] a, output reg [3:0] q);
  always @(posedge clk) q <= a;
endmodule
"""

TESTBENCH = """\
module testbench;
  reg clk = 0;
  reg [3:0] a = 4'd5;
  wire [3:0] q;
  dut u_dut(.clk(clk), .a(a), .q(q));
  initial begin
    $dumpfile("w.vcd");
    $dumpvars(0, testbench);
    #10 a = 4'd9;
    #10 $finish;
  end
  always #5 clk = ~clk;
endmodule
"""


@pytest.fixture
def services(tmp_path):
    simulations_dir = tmp_path / "simulations"
    sim_service = SimulationService(CompilationService(WorkspaceManager()), simulations_dir)
    waveform_service = WaveformService(simulations_dir, VcdParser())
    return sim_service, waveform_service


def test_real_simulation_waveform_parses_correctly(services):
    sim_service, waveform_service = services
    sim_result = sim_service.simulate(DUT, TESTBENCH)
    assert sim_result.waveformAvailable is True

    parsed = waveform_service.get_signals(sim_result.simulationId)
    names = {s.name for s in parsed.signals}
    assert {"clk", "a", "q"}.issubset(names)

    a_signal = next(s for s in parsed.signals if s.name == "a" and s.hierarchy == ["testbench"])
    assert a_signal.width == 4
    values = [t.value for t in a_signal.transitions]
    assert "101" in values or "0101" in values or "5" in values  # 4'd5 in binary, unpadded


def test_unknown_simulation_id_raises(services):
    _, waveform_service = services
    with pytest.raises(SimulationNotFoundError):
        waveform_service.get_signals("does-not-exist")


def test_simulation_without_waveform_raises(services):
    sim_service, waveform_service = services
    # no $dumpfile/$dumpvars in this testbench
    sim_result = sim_service.simulate(DUT, "module testbench; initial #5 $finish; endmodule")
    assert sim_result.waveformAvailable is False
    with pytest.raises(WaveformNotAvailableError):
        waveform_service.get_signals(sim_result.simulationId)
