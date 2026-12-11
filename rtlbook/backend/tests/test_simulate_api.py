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


def test_simulate_endpoint_success_shape(client):
    response = client.post(
        "/api/simulate",
        json={
            "rtl": "module dut(input wire clk); endmodule",
            "testbench": (
                "module testbench; reg clk=0; dut u_dut(.clk(clk)); "
                'initial begin $dumpfile("w.vcd"); $dumpvars(0, testbench); #10 $finish; end '
                "endmodule"
            ),
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert set(body.keys()) == {
        "simulationId",
        "compilationStatus",
        "simulationStatus",
        "stdout",
        "stderr",
        "waveformAvailable",
        "compileErrors",
    }
    assert body["compilationStatus"] == "success"
    assert body["simulationStatus"] == "completed"
    assert body["waveformAvailable"] is True


def test_simulate_endpoint_compile_failure(client):
    response = client.post(
        "/api/simulate",
        json={"rtl": "module dut( endmodule", "testbench": "module testbench; endmodule"},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["compilationStatus"] == "failed"
    assert body["simulationStatus"] == "not_run"


def test_simulate_endpoint_requires_both_fields(client):
    response = client.post("/api/simulate", json={"rtl": "module dut; endmodule"})
    assert response.status_code == 422
