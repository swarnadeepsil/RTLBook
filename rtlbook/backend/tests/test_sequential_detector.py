from app.services.port_parser import PortInfo, parse_module_ports
from app.services.sequential_detector import looks_sequential


def test_combinational_design_not_flagged():
    src = "module m(input [3:0] a, input [3:0] b, output [4:0] sum); assign sum=a+b; endmodule"
    iface = parse_module_ports(src)
    assert looks_sequential(src, iface.ports) is False


def test_always_ff_flagged():
    src = """
    module m(input clkport, input [3:0] d, output reg [3:0] q);
      always_ff @(posedge clkport) q <= d;
    endmodule
    """
    iface = parse_module_ports(src)
    assert looks_sequential(src, iface.ports) is True


def test_always_posedge_flagged():
    src = """
    module m(input clkport, input [3:0] d, output reg [3:0] q);
      always @(posedge clkport) q <= d;
    endmodule
    """
    iface = parse_module_ports(src)
    assert looks_sequential(src, iface.ports) is True


def test_clock_like_port_name_flagged_even_without_always_block():
    # defensive heuristic - a port literally named "clk" is a strong
    # signal even if the always-block pattern wasn't matched for some
    # reason (e.g. unusual style)
    ports = [PortInfo(name="clk", direction="input", width=1, signed=False)]
    assert looks_sequential("module m(input clk); endmodule", ports) is True


def test_reset_like_port_name_flagged():
    ports = [PortInfo(name="rst_n", direction="input", width=1, signed=False)]
    assert looks_sequential("module m(input rst_n); endmodule", ports) is True


def test_unrelated_port_names_not_flagged():
    ports = [
        PortInfo(name="a", direction="input", width=4, signed=False),
        PortInfo(name="enable", direction="input", width=1, signed=False),
    ]
    assert looks_sequential("module m(input [3:0] a, input enable); endmodule", ports) is False
