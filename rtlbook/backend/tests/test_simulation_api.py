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


def test_signals_endpoint_returns_structured_json_not_raw_vcd(client):
    sim = client.post(
        "/api/simulate",
        json={
            "rtl": "module dut(input wire clk); endmodule",
            "testbench": (
                "module testbench; reg clk=0; dut u_dut(.clk(clk)); "
                'initial begin $dumpfile("w.vcd"); $dumpvars(0, testbench); #10 $finish; end '
                "endmodule"
            ),
        },
    ).json()

    response = client.get(f"/api/simulation/{sim['simulationId']}/signals")
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("application/json")
    body = response.json()
    assert "signals" in body
    assert isinstance(body["signals"], list)
    assert any(s["name"] == "clk" for s in body["signals"])
    # every signal has the required extraction fields
    for s in body["signals"]:
        assert set(s.keys()) >= {"id", "name", "fullName", "width", "type", "hierarchy", "transitions"}


def test_signals_endpoint_unknown_simulation_404(client):
    response = client.get("/api/simulation/does-not-exist/signals")
    assert response.status_code == 404


def test_signals_endpoint_no_waveform_404(client):
    sim = client.post(
        "/api/simulate",
        json={"rtl": "module dut; endmodule", "testbench": "module testbench; initial #5 $finish; endmodule"},
    ).json()
    response = client.get(f"/api/simulation/{sim['simulationId']}/signals")
    assert response.status_code == 404
