"""
API-level tests for POST /api/notebook/simulate and
POST /api/notebook/modules, against the real toolchain.
"""
import shutil

import pytest
from fastapi.testclient import TestClient

from app.main import app

pytestmark = pytest.mark.skipif(
    shutil.which("iverilog") is None or shutil.which("vvp") is None,
    reason="iverilog/vvp not installed - see README for install instructions",
)

ADDER = """\
module adder(input [3:0] a, input [3:0] b, output [4:0] sum);
  assign sum = a + b;
endmodule
"""

MUX = "module mux(input a, input b, input sel, output y); assign y = sel ? b : a; endmodule"

ALU = """\
module alu(input [3:0] a, input [3:0] b, output [4:0] sum, output y);
  adder u_adder(.a(a), .b(b), .sum(sum));
  mux u_mux(.a(a[0]), .b(b[0]), .sel(1'b0), .y(y));
endmodule
"""

TOP_USES_ALU = """\
module top(input [3:0] a, input [3:0] b, output [4:0] sum, output y);
  alu u_alu(.a(a), .b(b), .sum(sum), .y(y));
endmodule
"""

TOP_TESTBENCH = """\
module testbench;
  reg [3:0] a=4'd3, b=4'd7;
  wire [4:0] sum; wire y;
  top u_top(.a(a), .b(b), .sum(sum), .y(y));
  initial begin
    $dumpfile("w.vcd"); $dumpvars(0, testbench);
    #10 $finish;
  end
endmodule
"""


@pytest.fixture
def client():
    return TestClient(app)


def test_dependency_on_two_modules_from_other_cells(client):
    # Cell 4 (top) -> alu -> {adder, mux}: the exact worked example from
    # the feature request.
    response = client.post(
        "/api/notebook/simulate",
        json={
            "targetCellId": "cell_top",
            "targetDesign": TOP_USES_ALU,
            "testbench": TOP_TESTBENCH,
            "otherModules": {"cell_adder": ADDER, "cell_mux": MUX, "cell_alu": ALU},
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert body["compilationStatus"] == "success"
    assert body["simulationStatus"] == "completed"
    assert set(body["includedCellIds"]) == {"cell_top", "cell_alu", "cell_adder", "cell_mux"}


def test_missing_module_returns_useful_error(client):
    response = client.post(
        "/api/notebook/simulate",
        json={
            "targetCellId": "cell1",
            "targetDesign": "module top; unknown_thing u1(.a(a)); endmodule",
            "testbench": "module testbench; endmodule",
            "otherModules": {},
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert body["compilationStatus"] == "failed"
    assert body["simulationStatus"] == "not_run"
    assert body["simulationId"] is None
    assert any("unknown_thing" in e["message"] for e in body["compileErrors"])
    assert body["compileErrors"][0]["cellId"] == "cell1"


def test_duplicate_module_returns_useful_error_naming_both_cells(client):
    response = client.post(
        "/api/notebook/simulate",
        json={
            "targetCellId": "cell1",
            "targetDesign": "module top; adder u1(.a(a)); endmodule",
            "testbench": "module testbench; endmodule",
            "otherModules": {"cell2": ADDER, "cell5": ADDER},
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert body["compilationStatus"] == "failed"
    message = body["compileErrors"][0]["message"]
    assert "adder" in message
    assert "cell2" in message and "cell5" in message


def test_testbench_isolation_other_cells_testbenches_never_used(client):
    # otherModules only ever carries Design content in this API - there
    # is no field for another cell's testbench at all, so it's
    # structurally impossible to accidentally pull one in. This test
    # confirms a cell with NO testbench-shaped content in otherModules
    # still resolves and runs correctly using only the target's own
    # testbench.
    response = client.post(
        "/api/notebook/simulate",
        json={
            "targetCellId": "cell_adder",
            "targetDesign": ADDER,
            "testbench": (
                "module testbench; reg [3:0] a=1,b=2; wire [4:0] sum; "
                "adder u_adder(.a(a),.b(b),.sum(sum)); initial #5 $finish; endmodule"
            ),
            "otherModules": {"cell_unrelated": MUX},
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert body["compilationStatus"] == "success"
    assert body["simulationStatus"] == "completed"
    # mux was never instantiated, so it's correctly excluded even though
    # it was offered as a candidate
    assert body["includedCellIds"] == ["cell_adder"]


def test_module_browser_lists_modules_and_duplicates(client):
    response = client.post(
        "/api/notebook/modules",
        json={"modules": {"cell1": ADDER, "cell2": MUX, "cell3": ADDER}},
    )
    assert response.status_code == 200
    body = response.json()
    names = {m["name"] for m in body["modules"]}
    assert names == {"adder", "mux"}
    assert len(body["duplicates"]) == 1
    assert body["duplicates"][0]["name"] == "adder"
    assert set(body["duplicates"][0]["cellIds"]) == {"cell1", "cell3"}


def test_independent_cells_still_work_via_api(client):
    # A plain, dependency-free cell must still work exactly as before
    # through this new endpoint.
    response = client.post(
        "/api/notebook/simulate",
        json={
            "targetCellId": "solo",
            "targetDesign": "module m(input a, output b); assign b = a; endmodule",
            "testbench": (
                'module testbench; reg a=1; wire b; m u(.a(a),.b(b)); '
                'initial begin $dumpfile("w.vcd"); $dumpvars(0,testbench); #5 $finish; end endmodule'
            ),
            "otherModules": {},
        },
    )
    body = response.json()
    assert body["compilationStatus"] == "success"
    assert body["simulationStatus"] == "completed"
    assert body["waveformAvailable"] is True
