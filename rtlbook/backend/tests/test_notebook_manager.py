from app.models.notebook import NotebookCreateRequest, NotebookSaveRequest
from app.models.cell import MarkdownCellSchema, RTLCellSchema, TestbenchCellSchema
from app.services.notebook_manager import (
    NotebookManager,
    NotebookNotFoundError,
)
import pytest


def make_manager(tmp_path):
    return NotebookManager(tmp_path / "notebooks")


def test_create_and_get_roundtrip(tmp_path):
    manager = make_manager(tmp_path)
    created = manager.create(NotebookCreateRequest(name="My Notebook"))

    assert created.metadata.name == "My Notebook"
    assert created.metadata.id
    assert created.cells == []

    fetched = manager.get(created.metadata.id)
    assert fetched == created


def test_get_missing_raises(tmp_path):
    manager = make_manager(tmp_path)
    with pytest.raises(NotebookNotFoundError):
        manager.get("does-not-exist")


def test_save_preserves_created_at_and_bumps_updated_at(tmp_path):
    manager = make_manager(tmp_path)
    created = manager.create(NotebookCreateRequest(name="Untitled"))

    saved = manager.save(
        created.metadata.id,
        NotebookSaveRequest(name="Renamed", cells=[]),
    )

    assert saved.metadata.name == "Renamed"
    assert saved.metadata.createdAt == created.metadata.createdAt
    assert saved.metadata.updatedAt >= created.metadata.updatedAt


def test_list_returns_summaries_sorted_by_recency(tmp_path):
    manager = make_manager(tmp_path)
    a = manager.create(NotebookCreateRequest(name="A"))
    manager.create(NotebookCreateRequest(name="B"))
    manager.save(a.metadata.id, NotebookSaveRequest(name="A (edited)", cells=[]))

    summaries = manager.list()
    assert summaries[0].name == "A (edited)"
    assert len(summaries) == 2


def test_linked_pair_round_trips(tmp_path):
    manager = make_manager(tmp_path)
    rtl = RTLCellSchema(id="rtl1", type="rtl", language="verilog", content="module m; endmodule",
                          metadata={"linkedCellId": "tb1"})
    tb = TestbenchCellSchema(id="tb1", type="testbench", language="verilog", content="module tb; endmodule",
                               metadata={"linkedCellId": "rtl1"})
    created = manager.create(NotebookCreateRequest(name="Pair", cells=[rtl, tb]))
    fetched = manager.get(created.metadata.id)
    assert len(fetched.cells) == 2


def test_unreciprocated_link_is_rejected(tmp_path):
    manager = make_manager(tmp_path)
    rtl = RTLCellSchema(id="rtl1", type="rtl", language="verilog", content="",
                          metadata={"linkedCellId": "tb1"})
    tb = TestbenchCellSchema(id="tb1", type="testbench", language="verilog", content="",
                               metadata={})  # does not link back
    with pytest.raises(Exception):
        manager.create(NotebookCreateRequest(name="Bad pair", cells=[rtl, tb]))


def test_markdown_cell_minimal(tmp_path):
    manager = make_manager(tmp_path)
    md = MarkdownCellSchema(id="md1", type="markdown", content="# Hi")
    created = manager.create(NotebookCreateRequest(name="MD", cells=[md]))
    assert created.cells[0].content == "# Hi"
    assert created.cells[0].executionState.status == "idle"
