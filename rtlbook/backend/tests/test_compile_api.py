import shutil

import pytest
from fastapi.testclient import TestClient

from app.main import app

pytestmark = pytest.mark.skipif(
    shutil.which("iverilog") is None,
    reason="iverilog not installed - see README for install instructions",
)


@pytest.fixture
def client():
    return TestClient(app)


def test_compile_endpoint_success(client):
    response = client.post(
        "/api/compile",
        json={
            "rtl": "module dut(input wire clk); endmodule",
            "testbench": "module testbench; reg clk; dut u_dut(.clk(clk)); endmodule",
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert body["success"] is True
    assert body["errors"] == []


def test_compile_endpoint_failure_shape(client):
    response = client.post(
        "/api/compile",
        json={
            "rtl": "module dut(input wire clk) endmodule",  # missing semicolon
            "testbench": "module testbench; endmodule",
        },
    )
    assert response.status_code == 200  # a failed *compile* is not an HTTP error
    body = response.json()
    assert body["success"] is False
    assert isinstance(body["errors"], list)
    assert len(body["errors"]) >= 1
    err = body["errors"][0]
    assert set(err.keys()) == {"file", "line", "column", "message"}


def test_compile_endpoint_requires_both_fields(client):
    response = client.post("/api/compile", json={"rtl": "module dut; endmodule"})
    assert response.status_code == 422  # missing `testbench`
