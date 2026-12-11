"""
End-to-end tests against real iverilog/vvp for the notebook-wide module
reuse pipeline: dependency resolution -> multi-source compile -> real
simulation -> real waveform. No mocking of the toolchain.
"""
import shutil

import pytest

from app.services.compilation_service import CompilationService
from app.services.module_index import DuplicateModuleError, MissingModuleError, resolve_dependencies
from app.services.simulation_service import SimulationService
from app.services.waveform_service import WaveformService
from app.services.vcd_parser import VcdParser
from app.services.workspace_manager import WorkspaceManager

pytestmark = pytest.mark.skipif(
    shutil.which("iverilog") is None or shutil.which("vvp") is None,
    reason="iverilog/vvp not installed - see README for install instructions",
)

ADDER = """\
module adder(input [3:0] a, input [3:0] b, output [4:0] sum);
  assign sum = a + b;
endmodule
"""

TOP = """\
module top(input [3:0] a, input [3:0] b, output [4:0] result);
  adder u_adder(.a(a), .b(b), .sum(result));
endmodule
"""

TOP_TESTBENCH = """\
module testbench;
  reg [3:0] a = 4'd3;
  reg [3:0] b = 4'd7;
  wire [4:0] result;
  top u_top(.a(a), .b(b), .result(result));
  initial begin
    $dumpfile("w.vcd");
    $dumpvars(0, testbench);
    #10 $finish;
  end
endmodule
"""

ADDER_OWN_TESTBENCH = """\
module testbench;
  reg [3:0] a = 4'd1;
  reg [3:0] b = 4'd2;
  wire [4:0] sum;
  adder u_adder(.a(a), .b(b), .sum(sum));
  initial begin
    $dumpfile("w.vcd");
    $dumpvars(0, testbench);
    #5 $finish;
  end
endmodule
"""


@pytest.fixture
def services(tmp_path):
    compiler = CompilationService(WorkspaceManager())
    simulations_dir = tmp_path / "simulations"
    sim_service = SimulationService(compiler, simulations_dir)
    waveform_service = WaveformService(simulations_dir, VcdParser())
    return sim_service, waveform_service


def test_cell_using_module_from_another_cell_compiles_and_simulates(services):
    sim_service, waveform_service = services
    sources = {"cell_adder": ADDER, "cell_top": TOP}
    included = resolve_dependencies("cell_top", sources)
    design_sources = {cid: sources[cid] for cid in included}

    result = sim_service.simulate_multi(design_sources, TOP_TESTBENCH)

    assert result.compilationStatus == "success"
    assert result.simulationStatus == "completed"
    assert result.waveformAvailable is True
    assert set(result.includedCellIds) == {"cell_adder", "cell_top"}

    parsed = waveform_service.get_signals(result.simulationId)
    names = {s.name for s in parsed.signals}
    assert "result" in names


def test_independent_execution_of_the_dependency_cell_alone(services):
    # Cell 1 (adder) must be runnable completely independently, without
    # ever having "run" cell_top first - there's no such state anyway.
    sim_service, _ = services
    result = sim_service.simulate_multi({"cell_adder": ADDER}, ADDER_OWN_TESTBENCH)
    assert result.compilationStatus == "success"
    assert result.simulationStatus == "completed"
    assert result.includedCellIds == ["cell_adder"]


def test_two_independent_cells_do_not_interfere(services):
    sim_service, _ = services
    result_a = sim_service.simulate_multi({"cell_adder": ADDER}, ADDER_OWN_TESTBENCH)
    sources = {"cell_adder": ADDER, "cell_top": TOP}
    included = resolve_dependencies("cell_top", sources)
    result_b = sim_service.simulate_multi({cid: sources[cid] for cid in included}, TOP_TESTBENCH)

    assert result_a.simulationId != result_b.simulationId
    assert result_a.compilationStatus == "success"
    assert result_b.compilationStatus == "success"


def test_existing_simple_single_module_design_still_works(services):
    # Sanity check: a plain self-contained design (no cross-cell
    # dependency at all) still compiles/simulates correctly through the
    # multi-source path, not just the original single-source one.
    sim_service, _ = services
    result = sim_service.simulate_multi({"cell_adder": ADDER}, ADDER_OWN_TESTBENCH)
    assert result.simulationStatus == "completed"
    assert "$finish called" in result.stdout
