"""
Generates a temporary testbench for Auto Random Testing, from a parsed
module interface and a list of already-generated input vectors.

Signal names are always derived from the actual port list - never
hardcoded (per the feature request) - so this works for any
combinational module regardless of its port names/widths/count.

Captures results via $display with %b (full-width binary, per signal),
not %d: %b preserves partial x/z per bit exactly the way VCD does,
which is what lets the same formatValue() logic already built for the
Signal Values table (M9) and waveform viewer (M10) work unchanged on
auto-test results too - see auto_test_service.py's result parsing.
"""
from typing import Dict, List

from app.services.port_parser import ModuleInterface, PortInfo

RESULT_TAG = "RTLBOOK_AUTOTEST"


def _declaration(port: PortInfo) -> str:
    net_type = "reg" if port.direction == "input" else "wire"
    signed = "signed " if port.signed else ""
    range_part = f"[{port.width - 1}:0] " if port.width > 1 else ""
    return f"  {net_type} {signed}{range_part}{port.name};"


def _port_connection(port: PortInfo) -> str:
    return f".{port.name}({port.name})"


def _assignment(port: PortInfo, value: int) -> str:
    # Unsigned: an explicit sized literal (avoids any width ambiguity).
    # Signed: a plain decimal literal - the target reg's own declared
    # `signed` and width handle sign-extension/truncation correctly:
    # Verilog assignment context always adapts the RHS to the LHS.
    if port.signed:
        return f"  {port.name} = {value};"
    return f"  {port.name} = {port.width}'d{value};"


def generate_auto_testbench(interface: ModuleInterface, vectors: List[Dict[str, int]]) -> str:
    input_ports = [p for p in interface.ports if p.direction == "input"]
    output_like_ports = [p for p in interface.ports if p.direction != "input"]

    declarations = "\n".join(_declaration(p) for p in interface.ports)
    connections = ",\n".join(f"    {_port_connection(p)}" for p in interface.ports)
    display_fields = " ".join(f"{p.name}=%b" for p in interface.ports)
    display_args = ", ".join(["test_index", *[p.name for p in interface.ports]])

    test_blocks = []
    for i, vector in enumerate(vectors, start=1):
        assignments = "\n".join(_assignment(p, vector[p.name]) for p in input_ports)
        test_blocks.append(
            f"  // Test {i}\n"
            f"  test_index = {i};\n"
            f"{assignments}\n"
            f"  #1;\n"
            f'  $display("{RESULT_TAG} test=%0d {display_fields}", {display_args});'
        )
    tests_text = "\n\n".join(test_blocks)

    # output_like_ports isn't referenced further (kept for clarity/name
    # symmetry with input_ports above; declarations/connections already
    # cover them uniformly), but listing it explicitly documents that
    # outputs are captured, never assigned.
    _ = output_like_ports

    return f"""\
module auto_tb;
{declarations}

  integer test_index;

  {interface.name} dut (
{connections}
  );

  initial begin
    $dumpfile("auto.vcd");
    $dumpvars(0, auto_tb);

{tests_text}

    $finish;
  end
endmodule
"""
