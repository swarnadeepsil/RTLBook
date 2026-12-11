import pytest

from app.services.port_parser import (
    AmbiguousModuleError,
    NoModuleFoundError,
    UnsupportedPortError,
    parse_module_ports,
)


def test_unsigned_multi_bit_ports():
    src = "module alu(input [7:0] a, input [7:0] b, output [7:0] y); endmodule"
    iface = parse_module_ports(src)
    assert iface.name == "alu"
    by_name = {p.name: p for p in iface.ports}
    assert by_name["a"].width == 8
    assert by_name["a"].signed is False
    assert by_name["a"].direction == "input"
    assert by_name["y"].direction == "output"


def test_one_bit_ports():
    src = "module m(input clk, input rst, output q); endmodule"
    iface = parse_module_ports(src)
    assert all(p.width == 1 for p in iface.ports)


def test_signed_ports():
    src = "module m(input signed [7:0] a, output signed [8:0] y); endmodule"
    iface = parse_module_ports(src)
    by_name = {p.name: p for p in iface.ports}
    assert by_name["a"].signed is True
    assert by_name["y"].signed is True
    assert by_name["y"].width == 9


def test_no_module_found():
    with pytest.raises(NoModuleFoundError):
        parse_module_ports("// just a comment, no module here")


def test_ambiguous_module_when_multiple_defined():
    src = "module a(input x, output y); endmodule\nmodule b(input x, output y); endmodule\n"
    with pytest.raises(AmbiguousModuleError) as exc_info:
        parse_module_ports(src)
    assert set(exc_info.value.names) == {"a", "b"}


def test_explicit_module_name_resolves_ambiguity():
    src = "module a(input x, output y); endmodule\nmodule b(input x, output y); endmodule\n"
    iface = parse_module_ports(src, module_name="b")
    assert iface.name == "b"


def test_unsupported_port_declaration_reported_not_guessed():
    # parameterized (non-numeric) width is genuinely unresolvable without
    # elaborating parameters - must raise, not silently produce a wrong width
    src = "module m #(parameter WIDTH=8) (input [WIDTH-1:0] a, output y); endmodule"
    with pytest.raises(UnsupportedPortError):
        parse_module_ports(src)


def test_inout_port_supported():
    src = "module m(inout [3:0] bus, input en); endmodule"
    iface = parse_module_ports(src)
    bus = next(p for p in iface.ports if p.name == "bus")
    assert bus.direction == "inout"
    assert bus.width == 4
