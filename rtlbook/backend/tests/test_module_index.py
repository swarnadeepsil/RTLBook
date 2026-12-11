import pytest

from app.services.module_index import (
    DuplicateModuleError,
    MissingModuleError,
    build_module_browser,
    resolve_dependencies,
)

ADDER = "module adder(input [3:0] a, input [3:0] b, output [4:0] sum); assign sum=a+b; endmodule"
MUX = "module mux(input a, input b, input sel, output y); assign y = sel ? b : a; endmodule"
ALU = """\
module alu(input [3:0] a, input [3:0] b, output [4:0] sum, output y);
  wire [4:0] s;
  adder u_adder(.a(a), .b(b), .sum(s));
  mux u_mux(.a(a[0]), .b(b[0]), .sel(1'b0), .y(y));
  assign sum = s;
endmodule
"""
TOP_USES_ALU = "module top; wire [4:0] sum; wire y; alu u_alu(.sum(sum), .y(y)); endmodule"
STANDALONE = "module standalone(input a, output b); assign b = a; endmodule"


def test_self_contained_module_needs_no_other_cells():
    sources = {"cell1": STANDALONE}
    included = resolve_dependencies("cell1", sources)
    assert included == {"cell1"}


def test_direct_dependency_is_included():
    sources = {"cell_top": "module top; adder u1(.a(a),.b(b),.sum(s)); endmodule", "cell_adder": ADDER}
    included = resolve_dependencies("cell_top", sources)
    assert included == {"cell_top", "cell_adder"}


def test_transitive_dependency_chain_top_alu_adder_mux():
    sources = {
        "cell_adder": ADDER,
        "cell_mux": MUX,
        "cell_alu": ALU,
        "cell_top": TOP_USES_ALU,
    }
    included = resolve_dependencies("cell_top", sources)
    assert included == {"cell_top", "cell_alu", "cell_adder", "cell_mux"}


def test_running_a_leaf_cell_does_not_pull_in_unrelated_cells():
    sources = {"cell_adder": ADDER, "cell_mux": MUX, "cell_alu": ALU, "cell_top": TOP_USES_ALU}
    included = resolve_dependencies("cell_adder", sources)
    assert included == {"cell_adder"}


def test_missing_module_raises_with_context():
    sources = {"cell1": "module top; unknown_module u1(.a(a)); endmodule"}
    with pytest.raises(MissingModuleError) as exc_info:
        resolve_dependencies("cell1", sources)
    assert exc_info.value.name == "unknown_module"
    assert exc_info.value.used_by_cell_id == "cell1"


def test_duplicate_module_raises_when_actually_needed():
    sources = {
        "cell1": "module top; adder u1(.a(a)); endmodule",
        "cell2": ADDER,
        "cell5": ADDER,  # same module name "adder" defined again
    }
    with pytest.raises(DuplicateModuleError) as exc_info:
        resolve_dependencies("cell1", sources)
    assert exc_info.value.name == "adder"
    assert exc_info.value.cell_ids == ["cell2", "cell5"]


def test_duplicate_elsewhere_does_not_block_an_unrelated_run():
    # cell1 and cell2 both happen to define "adder", but cell3 never uses
    # "adder" at all - cell3 must still run independently (cells must
    # remain independently runnable per the feature request).
    sources = {"cell1": ADDER, "cell2": ADDER, "cell3": STANDALONE}
    included = resolve_dependencies("cell3", sources)
    assert included == {"cell3"}


def test_running_dependent_cell_without_running_dependency_first():
    # resolve_dependencies reads live source, not "has this cell been
    # run before" - there is no such state to depend on in the first
    # place, which is exactly the point.
    sources = {"cell_top": "module top; adder u1(.a(a)); endmodule", "cell_adder": ADDER}
    included = resolve_dependencies("cell_top", sources)
    assert "cell_adder" in included


def test_module_browser_lists_every_definition():
    sources = {"cell1": ADDER, "cell2": MUX}
    browser = build_module_browser(sources)
    names = {e.name for e in browser}
    assert names == {"adder", "mux"}
    for entry in browser:
        assert len(entry.cell_ids) == 1


def test_module_browser_flags_duplicates_regardless_of_usage():
    sources = {"cell1": ADDER, "cell5": ADDER, "cell3": STANDALONE}
    browser = build_module_browser(sources)
    adder_entry = next(e for e in browser if e.name == "adder")
    assert adder_entry.cell_ids == ["cell1", "cell5"]
