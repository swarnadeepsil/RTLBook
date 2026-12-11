import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.routers import notebooks as notebooks_router
from app.services.notebook_manager import NotebookManager


@pytest.fixture(autouse=True)
def isolated_manager(tmp_path, monkeypatch):
    """Point the router's notebook manager at a throwaway directory for
    every test, instead of the real backend/data/notebooks/."""
    test_manager = NotebookManager(tmp_path / "notebooks")
    monkeypatch.setattr(notebooks_router, "_manager", test_manager)
    yield test_manager


@pytest.fixture
def client():
    return TestClient(app)


def test_create_notebook(client):
    response = client.post("/api/notebooks", json={"name": "New Notebook", "cells": []})
    assert response.status_code == 200
    body = response.json()
    assert body["metadata"]["name"] == "New Notebook"
    assert body["version"] == "1.0"
    assert body["cells"] == []


def test_get_notebook_not_found(client):
    response = client.get("/api/notebooks/nonexistent")
    assert response.status_code == 404


def test_full_crud_flow(client):
    created = client.post("/api/notebooks", json={"name": "Flow Test", "cells": []}).json()
    notebook_id = created["metadata"]["id"]

    fetched = client.get(f"/api/notebooks/{notebook_id}")
    assert fetched.status_code == 200
    assert fetched.json()["metadata"]["name"] == "Flow Test"

    listing = client.get("/api/notebooks")
    assert listing.status_code == 200
    assert any(n["id"] == notebook_id for n in listing.json())

    saved = client.put(
        f"/api/notebooks/{notebook_id}",
        json={"name": "Flow Test (renamed)", "cells": []},
    )
    assert saved.status_code == 200
    assert saved.json()["metadata"]["name"] == "Flow Test (renamed)"
    assert saved.json()["metadata"]["createdAt"] == created["metadata"]["createdAt"]


def test_save_missing_notebook_404(client):
    response = client.put("/api/notebooks/nonexistent", json={"name": "X", "cells": []})
    assert response.status_code == 404


def test_create_with_linked_pair(client):
    cells = [
        {
            "id": "rtl1",
            "type": "rtl",
            "language": "verilog",
            "content": "module m; endmodule",
            "metadata": {"linkedCellId": "tb1"},
        },
        {
            "id": "tb1",
            "type": "testbench",
            "language": "verilog",
            "content": "module tb; endmodule",
            "metadata": {"linkedCellId": "rtl1"},
        },
    ]
    response = client.post("/api/notebooks", json={"name": "Paired", "cells": cells})
    assert response.status_code == 200
    assert len(response.json()["cells"]) == 2


def test_create_with_bad_link_is_rejected(client):
    cells = [
        {
            "id": "rtl1",
            "type": "rtl",
            "language": "verilog",
            "content": "",
            "metadata": {"linkedCellId": "does-not-exist"},
        },
    ]
    response = client.post("/api/notebooks", json={"name": "Bad", "cells": cells})
    assert response.status_code == 422
