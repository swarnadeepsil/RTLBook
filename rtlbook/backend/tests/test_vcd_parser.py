"""
Parser tests use small hand-written VCD fixtures (not the real
iverilog/vvp toolchain) - the format was verified against actual Icarus
Verilog output by hand before writing VcdParser (see its module
docstring), so these fixtures mirror real output structure.
"""
from app.services.vcd_parser import VcdParser

SIMPLE_VCD = """\
$date
\tMon Sep  7 00:00:00 2026
$end
$version
\tIcarus Verilog
$end
$timescale
\t1s
$end
$scope module testbench $end
$var reg 1 $ clk $end
$var wire 5 ! sum [4:0] $end
$upscope $end
$enddefinitions $end
#0
$dumpvars
0$
bx !
$end
#5
1$
b1010 !
#10
0$
"""

HIERARCHY_VCD = """\
$timescale
\t1ns
$end
$scope module testbench $end
$var reg 1 $ clk $end
$scope module u_dut $end
$var wire 1 $ clk $end
$var wire 4 % count [3:0] $end
$upscope $end
$upscope $end
$enddefinitions $end
#0
0$
b0000 %
#10
1$
b0001 %
"""

MALFORMED_VCD = """\
$scope module testbench $end
$var reg 1 $ clk $end
$upscope $end
$enddefinitions $end
#0
0$
this is not a valid vcd line at all
#garbage_time
1$
#10
0$
"""


def test_extracts_signal_names_and_full_names():
    result = VcdParser().parse_text(SIMPLE_VCD)
    names = {s.name for s in result.signals}
    assert names == {"clk", "sum"}
    full_names = {s.fullName for s in result.signals}
    assert "testbench.clk" in full_names
    assert "testbench.sum" in full_names


def test_extracts_width_and_type():
    result = VcdParser().parse_text(SIMPLE_VCD)
    by_name = {s.name: s for s in result.signals}
    assert by_name["clk"].width == 1
    assert by_name["clk"].type == "reg"
    assert by_name["sum"].width == 5
    assert by_name["sum"].type == "wire"


def test_extracts_hierarchy():
    result = VcdParser().parse_text(HIERARCHY_VCD)
    by_full_name = {s.fullName: s for s in result.signals}
    assert by_full_name["testbench.clk"].hierarchy == ["testbench"]
    assert by_full_name["testbench.u_dut.clk"].hierarchy == ["testbench", "u_dut"]
    assert by_full_name["testbench.u_dut.count"].hierarchy == ["testbench", "u_dut"]


def test_extracts_scalar_transitions_in_order():
    result = VcdParser().parse_text(SIMPLE_VCD)
    clk = next(s for s in result.signals if s.name == "clk")
    assert [(t.time, t.value) for t in clk.transitions] == [(0, "0"), (5, "1"), (10, "0")]


def test_extracts_vector_transitions():
    result = VcdParser().parse_text(SIMPLE_VCD)
    sum_sig = next(s for s in result.signals if s.name == "sum")
    assert [(t.time, t.value) for t in sum_sig.transitions] == [(0, "x"), (5, "1010")]


def test_extracts_timescale():
    result = VcdParser().parse_text(SIMPLE_VCD)
    assert result.timescale == "1s"


def test_aliased_id_shared_across_hierarchy_gets_same_transitions():
    # testbench.clk and testbench.u_dut.clk share VCD id "$" in the
    # fixture (a net wired straight through a port) - both should show
    # the same transition history despite being separate ParsedSignals.
    result = VcdParser().parse_text(HIERARCHY_VCD)
    by_full_name = {s.fullName: s for s in result.signals}
    top_clk = by_full_name["testbench.clk"]
    inner_clk = by_full_name["testbench.u_dut.clk"]
    assert top_clk.id == inner_clk.id
    assert [(t.time, t.value) for t in top_clk.transitions] == [(t.time, t.value) for t in inner_clk.transitions]
    assert [(t.time, t.value) for t in top_clk.transitions] == [(0, "0"), (10, "1")]


def test_malformed_lines_do_not_crash_parser():
    # a parser for another tool's output should degrade gracefully on
    # unrecognized tokens rather than raising
    result = VcdParser().parse_text(MALFORMED_VCD)
    clk = next(s for s in result.signals if s.name == "clk")
    # the "#garbage_time" marker is ignored (keeps previous time) rather
    # than crashing the whole parse; the value changes around it still
    # get captured
    assert (0, "0") in [(t.time, t.value) for t in clk.transitions]
    assert (10, "0") in [(t.time, t.value) for t in clk.transitions]


def test_empty_vcd_produces_empty_result():
    result = VcdParser().parse_text("")
    assert result.signals == []
    assert result.timescale is None
