"""
Regression test for a real path-traversal finding from the M13 audit:
a crafted targetCellId/otherModules key reaching compile_multi_in's
f"cell_{cell_id}.v" filename construction unvalidated. Fixed via
app/services/cell_id.py + Pydantic validators on both request models
that flow into it (NotebookSimulateRequest, AutoTestRequest).
"""
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.services.cell_id import is_valid_cell_id


@pytest.fixture
def client():
    return TestClient(app)


@pytest.mark.parametrize(
    "bad_id",
    ["../../../etc/passwd", "a/b", "a\\b", "", "a b", "a.b"],
)
def test_is_valid_cell_id_rejects_unsafe_values(bad_id):
    assert is_valid_cell_id(bad_id) is False


@pytest.mark.parametrize("good_id", ["rtl_ab12cd3", "cell1", "A-B_9"])
def test_is_valid_cell_id_accepts_normal_ids(good_id):
    assert is_valid_cell_id(good_id) is True


def test_notebook_simulate_rejects_path_traversal_in_target_cell_id(client):
    response = client.post(
        "/api/notebook/simulate",
        json={
            "targetCellId": "../../../../tmp/pwned",
            "targetDesign": "module m; endmodule",
            "testbench": "module testbench; endmodule",
            "otherModules": {},
        },
    )
    assert response.status_code == 422


def test_notebook_simulate_rejects_path_traversal_in_other_modules_key(client):
    response = client.post(
        "/api/notebook/simulate",
        json={
            "targetCellId": "valid_cell",
            "targetDesign": "module m; endmodule",
            "testbench": "module testbench; endmodule",
            "otherModules": {"../../etc/evil": "module x; endmodule"},
        },
    )
    assert response.status_code == 422


def test_auto_test_rejects_path_traversal_in_target_cell_id(client):
    response = client.post(
        "/api/notebook/auto-test",
        json={
            "targetCellId": "../../../../tmp/pwned",
            "design": "module m(input a, output y); assign y=a; endmodule",
            "testCount": 3,
            "otherModules": {},
        },
    )
    assert response.status_code == 422
