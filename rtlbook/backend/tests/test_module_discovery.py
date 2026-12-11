from app.services.module_discovery import discover_definitions, discover_instantiations

ADDER = """\
module adder (
    input [3:0] a,
    input [3:0] b,
    output [4:0] sum
);
  assign sum = a + b;
endmodule
"""

TOP = """\
module top (
    input [3:0] a,
    input [3:0] b,
    output [4:0] result
);

  adder u_adder (
      .a(a),
      .b(b),
      .sum(result)
  );

endmodule
"""


def test_discovers_simple_module_definition():
    defs = discover_definitions(ADDER)
    assert len(defs) == 1
    assert defs[0].name == "adder"
    assert defs[0].line == 1


def test_discovers_instantiation():
    insts = discover_instantiations(TOP)
    names = [i.name for i in insts]
    assert "adder" in names


def test_ignores_keywords_and_ports():
    # "input", "output", "assign" etc. must never be reported as
    # instantiations even though some superficially resemble the pattern
    insts = discover_instantiations(ADDER)
    assert insts == []


def test_ignores_gate_primitives():
    source = "module m; wire y,a,b; and g1(y, a, b); endmodule"
    insts = discover_instantiations(source)
    assert insts == []


def test_multiple_modules_in_one_source():
    source = "module a; endmodule\nmodule b; endmodule\n"
    defs = discover_definitions(source)
    assert [d.name for d in defs] == ["a", "b"]
    assert [d.line for d in defs] == [1, 2]


def test_comments_are_stripped_and_line_numbers_preserved():
    source = "// module fake; endmodule\nmodule real_mod;\nendmodule\n"
    defs = discover_definitions(source)
    assert len(defs) == 1
    assert defs[0].name == "real_mod"
    assert defs[0].line == 2


def test_block_comment_does_not_hide_definitions_after_it():
    source = "/* module hidden;\nendmodule */\nmodule visible;\nendmodule\n"
    defs = discover_definitions(source)
    assert [d.name for d in defs] == ["visible"]
    assert defs[0].line == 3


def test_instantiation_with_parameter_override():
    source = "module top; adder #(.WIDTH(4)) u1 (.a(a)); endmodule"
    insts = discover_instantiations(source)
    assert [i.name for i in insts] == ["adder"]


def test_instantiation_array():
    source = "module top;\n  adder u1[3:0] (.a(a));\nendmodule\n"
    insts = discover_instantiations(source)
    assert [i.name for i in insts] == ["adder"]


def test_no_false_positive_on_function_call():
    # a single identifier followed by "(" (no second identifier) is a
    # function/task call, not an instantiation - must not match
    source = "module m; initial begin foo(x); end endmodule"
    insts = discover_instantiations(source)
    assert insts == []
