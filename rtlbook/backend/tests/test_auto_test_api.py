import shutil

import pytest
from fastapi.testclient import TestClient

from app.main import app

pytestmark = pytest.mark.skipif(
    shutil.which("iverilog") is None or shutil.which("vvp") is None,
    reason="iverilog/vvp not installed - see README for install instructions",
)


@pytest.fixture
def client():
    return TestClient(app)


def test_auto_test_endpoint_success(client):
    response = client.post(
        "/api/notebook/auto-test",
        json={
            "targetCellId": "cell1",
            "design": "module m(input [3:0] a, output [3:0] y); assign y = a; endmodule",
            "testCount": 5,
            "seed": 42,
            "otherModules": {},
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "success"
    assert body["testsExecuted"] == 5
    assert body["seed"] == 42
    assert body["moduleName"] == "m"
    assert len(body["results"]) == 5


def test_auto_test_endpoint_no_module_found(client):
    response = client.post(
        "/api/notebook/auto-test",
        json={"targetCellId": "cell1", "design": "// nothing here", "testCount": 3, "otherModules": {}},
    )
    body = response.json()
    assert body["status"] == "error"
    assert "no module" in body["errorMessage"].lower()


def test_auto_test_endpoint_invalid_test_count_via_schema(client):
    # testCount=0 violates the Field(ge=1) schema constraint - 422
    response = client.post(
        "/api/notebook/auto-test",
        json={"targetCellId": "cell1", "design": "module m; endmodule", "testCount": 0, "otherModules": {}},
    )
    assert response.status_code == 422


def test_auto_test_endpoint_module_dependency(client):
    response = client.post(
        "/api/notebook/auto-test",
        json={
            "targetCellId": "cell_top",
            "design": (
                "module top(input [3:0] a, input [3:0] b, output [4:0] result); "
                "adder u1(.a(a),.b(b),.sum(result)); endmodule"
            ),
            "testCount": 3,
            "seed": 1,
            "otherModules": {
                "cell_adder": "module adder(input [3:0] a, input [3:0] b, output [4:0] sum); assign sum=a+b; endmodule"
            },
        },
    )
    body = response.json()
    assert body["status"] == "success"
    assert set(body["includedCellIds"]) == {"cell_top", "cell_adder"}


def test_manual_testbench_endpoint_unaffected_by_this_feature(client):
    # /api/notebook/simulate (module reuse feature) must still work
    # exactly as before - this feature added a new endpoint, changed
    # nothing about that one.
    response = client.post(
        "/api/notebook/simulate",
        json={
            "targetCellId": "cell1",
            "targetDesign": "module m(input a, output y); assign y = a; endmodule",
            "testbench": "module testbench; reg a=1; wire y; m u(.a(a),.y(y)); initial #5 $finish; endmodule",
            "otherModules": {},
        },
    )
    assert response.status_code == 200
    assert response.json()["compilationStatus"] == "success"
