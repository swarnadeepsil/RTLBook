"""
Real end-to-end tests against actual iverilog/vvp for the Auto Random
Testing pipeline - no mocking of the toolchain, no computed-in-Python
expected outputs (results are read from real $display output).
"""
import shutil

import pytest

from app.services.auto_test_service import AutoTestService
from app.services.compilation_service import CompilationService
from app.services.simulation_service import SimulationService
from app.services.workspace_manager import WorkspaceManager

pytestmark = pytest.mark.skipif(
    shutil.which("iverilog") is None or shutil.which("vvp") is None,
    reason="iverilog/vvp not installed - see README for install instructions",
)

ONE_BIT = "module m(input a, output y); assign y = ~a; endmodule"
FOUR_BIT = "module m(input [3:0] a, output [3:0] y); assign y = ~a; endmodule"
EIGHT_BIT = "module m(input [7:0] a, output [7:0] y); assign y = a; endmodule"
SIGNED = "module m(input signed [7:0] a, output signed [7:0] y); assign y = -a; endmodule"
MULTI_INPUT = (
    "module alu(input [7:0] a, input [7:0] b, input [2:0] opcode, output [7:0] result); "
    "assign result = (opcode == 0) ? (a + b) : (a - b); endmodule"
)
MULTI_OUTPUT = (
    "module m(input [3:0] a, input [3:0] b, output [4:0] sum, output carry); "
    "assign sum = a + b; assign carry = (a + b) > 15; endmodule"
)
SEQUENTIAL = """
module m(input clk, input [3:0] d, output reg [3:0] q);
  always @(posedge clk) q <= d;
endmodule
"""
ADDER = "module adder(input [3:0] a, input [3:0] b, output [4:0] sum); assign sum=a+b; endmodule"
TOP_USES_ADDER = "module top(input [3:0] a, input [3:0] b, output [4:0] result); adder u1(.a(a),.b(b),.sum(result)); endmodule"


@pytest.fixture
def service(tmp_path):
    compiler = CompilationService(WorkspaceManager())
    sim_service = SimulationService(compiler, tmp_path / "simulations")
    return AutoTestService(sim_service)


def test_1_bit_input(service):
    result = service.run("cell1", ONE_BIT, test_count=5, seed=1, other_modules={})
    assert result.status == "success"
    assert result.testsExecuted == 5
    for r in result.results:
        assert r.values["a"] in ("0", "1")


def test_4_bit_unsigned_input(service):
    result = service.run("cell1", FOUR_BIT, test_count=5, seed=1, other_modules={})
    assert result.status == "success"
    for r in result.results:
        assert len(r.values["a"]) == 4
        # NOT-gate: verify against the REAL simulated output, not a
        # Python-computed expectation
        a = int(r.values["a"], 2)
        y = int(r.values["y"], 2)
        assert y == (~a) & 0b1111


def test_8_bit_unsigned_input(service):
    result = service.run("cell1", EIGHT_BIT, test_count=5, seed=1, other_modules={})
    assert result.status == "success"
    for r in result.results:
        assert r.values["a"] == r.values["y"]  # passthrough, real sim output


def test_signed_input(service):
    result = service.run("cell1", SIGNED, test_count=10, seed=5, other_modules={})
    assert result.status == "success"
    saw_negative = False
    for r in result.results:
        a_signed = int(r.values["a"], 2)
        if a_signed >= 128:
            a_signed -= 256
        if a_signed < 0:
            saw_negative = True
    assert saw_negative


def test_multiple_inputs(service):
    result = service.run("cell1", MULTI_INPUT, test_count=5, seed=1, other_modules={})
    assert result.status == "success"
    for r in result.results:
        assert set(["a", "b", "opcode", "result"]).issubset(r.values.keys())


def test_multiple_outputs(service):
    result = service.run("cell1", MULTI_OUTPUT, test_count=5, seed=1, other_modules={})
    assert result.status == "success"
    for r in result.results:
        assert "sum" in r.values and "carry" in r.values


def test_reproducible_seed_produces_identical_results(service):
    r1 = service.run("cell1", MULTI_INPUT, test_count=5, seed=999, other_modules={})
    r2 = service.run("cell1", MULTI_INPUT, test_count=5, seed=999, other_modules={})
    assert r1.status == r2.status == "success"
    assert [r.values for r in r1.results] == [r.values for r in r2.results]
    assert r1.seed == r2.seed == 999


def test_3_test_cases(service):
    result = service.run("cell1", FOUR_BIT, test_count=3, seed=1, other_modules={})
    assert result.testsRequested == 3
    assert result.testsExecuted == 3


def test_10_test_cases(service):
    result = service.run("cell1", FOUR_BIT, test_count=10, seed=1, other_modules={})
    assert result.testsExecuted == 10


def test_compilation_failure_reported_clearly(service):
    result = service.run("cell1", "module m(input a, output y) syntax error here", test_count=3, seed=1, other_modules={})
    assert result.status == "error"
    assert result.errorMessage is not None


def test_sequential_design_refused_not_faked(service):
    result = service.run("cell1", SEQUENTIAL, test_count=5, seed=1, other_modules={})
    assert result.status == "error"
    assert "combinational" in result.errorMessage.lower()
    assert result.results == []  # no fabricated results


def test_module_dependency_from_another_cell(service):
    result = service.run(
        "cell_top", TOP_USES_ADDER, test_count=5, seed=1, other_modules={"cell_adder": ADDER}
    )
    assert result.status == "success"
    assert set(result.includedCellIds) == {"cell_top", "cell_adder"}
    for r in result.results:
        a = int(r.values["a"], 2)
        b = int(r.values["b"], 2)
        result_val = int(r.values["result"], 2)
        assert result_val == a + b  # real adder output via the dependency cell


def test_invalid_test_count_rejected():
    from app.services.compilation_service import CompilationService as CS
    from app.services.simulation_service import SimulationService as SS
    import tempfile
    from pathlib import Path

    service = AutoTestService(SS(CS(WorkspaceManager()), Path(tempfile.mkdtemp())))
    result = service.run("cell1", FOUR_BIT, test_count=100000, seed=1, other_modules={})
    assert result.status == "error"
    assert "between 1 and" in result.errorMessage


def test_waveform_available_and_readable(service, tmp_path):
    from app.services.vcd_parser import VcdParser
    from app.services.waveform_service import WaveformService

    result = service.run("cell1", FOUR_BIT, test_count=3, seed=1, other_modules={})
    assert result.waveformAvailable is True
    assert result.simulationId

    waveform_service = WaveformService(tmp_path / "simulations", VcdParser())
    parsed = waveform_service.get_signals(result.simulationId)
    names = {s.name for s in parsed.signals}
    assert "a" in names and "y" in names
