"""
Tests run against the real `iverilog` binary (no mocking) - these are
the actual compiler outputs this milestone's parser was built against.
Requires Icarus Verilog on PATH; see README for install instructions.

Note: module name `design` is deliberately avoided in every fixture
below - it's a reserved word in this Icarus Verilog build (SystemVerilog
library/config syntax), which is also why the M2 seed template's default
RTL module is named `dut`, not `design`.
"""
import shutil

import pytest

from app.services.compilation_service import CompilationService
from app.services.workspace_manager import WorkspaceManager

pytestmark = pytest.mark.skipif(
    shutil.which("iverilog") is None,
    reason="iverilog not installed - see README for install instructions",
)

VALID_RTL = """\
module dut(input wire clk, input wire reset, output reg out);
  always @(posedge clk) begin
    if (reset) out <= 0;
    else out <= ~out;
  end
endmodule
"""

VALID_TESTBENCH = """\
module testbench;
  reg clk = 0;
  reg reset = 1;
  wire out;
  dut u_dut(.clk(clk), .reset(reset), .out(out));
  initial begin
    #10 reset = 0;
    #50 $finish;
  end
  always #5 clk = ~clk;
endmodule
"""

SYNTAX_ERROR_RTL = """\
module dut(input wire clk, output reg out)
  always @(posedge clk) out <= ~out;
endmodule
"""

MISSING_MODULE_TESTBENCH = """\
module testbench;
  reg clk;
  nonexistent_module u_dut(.clk(clk));
endmodule
"""

BAD_PORT_TESTBENCH = """\
module testbench;
  reg clk = 0;
  reg reset = 1;
  wire out;
  dut u_dut(.clk(clk), .reset(reset), .nonexistent_port(out));
  initial #10 $finish;
  always #5 clk = ~clk;
endmodule
"""


@pytest.fixture
def service():
    return CompilationService(WorkspaceManager())


def test_valid_verilog_compiles_successfully(service):
    result = service.compile(VALID_RTL, VALID_TESTBENCH)
    assert result.success is True
    assert result.errors == []
    assert result.stderr == ""


def test_syntax_error_is_reported(service):
    result = service.compile(SYNTAX_ERROR_RTL, VALID_TESTBENCH)
    assert result.success is False
    assert len(result.errors) >= 1
    assert result.errors[0].file == "design.v"
    assert result.errors[0].line == 2
    assert "syntax error" in result.errors[0].message


def test_missing_module_is_reported(service):
    result = service.compile("", MISSING_MODULE_TESTBENCH)
    assert result.success is False
    assert any("nonexistent_module" in e.message for e in result.errors)
    assert any(e.file == "testbench.v" for e in result.errors)


def test_invalid_port_connection_is_reported(service):
    result = service.compile(VALID_RTL, BAD_PORT_TESTBENCH)
    assert result.success is False
    assert any("nonexistent_port" in e.message for e in result.errors)


def test_column_is_always_none(service):
    # Icarus never reports a column - assert we're honest about that
    # rather than fabricating one.
    result = service.compile(SYNTAX_ERROR_RTL, VALID_TESTBENCH)
    assert all(e.column is None for e in result.errors)


def test_raw_stdout_and_stderr_are_preserved(service):
    result = service.compile(SYNTAX_ERROR_RTL, VALID_TESTBENCH)
    # the parsed `errors` list is a distillation; the full raw stderr
    # (including summary lines like "I give up.") must still be present
    assert "I give up." in result.stderr
