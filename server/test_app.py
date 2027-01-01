import pytest
from fastapi.testclient import TestClient

from server.app import app

STROKE = {"brush": "broad", "ink": "sumi", "size": 30, "angle": 40, "seed": 7,
          "points": [[10, 20, 0.5, 0], [30.5, 40, 0.6, 16]]}


def scroll(**over):
    return {"title": "Alpha", "paper": "vellum", "guide": "none", "strokes": [STROKE], **over}


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("CALIGRIPAINT_DB", str(tmp_path / "t.db"))
    return TestClient(app)


def test_save_load_update_delete(client):
    made = client.post("/api/scrolls", json=scroll())
    assert made.status_code == 201
    url = f"/api/scrolls/{made.json()['id']}"
    assert client.get(url).json()["strokes"] == [STROKE]

    assert client.put(url, json=scroll(title="Beta", strokes=[STROKE] * 3)).status_code == 200
    listed = client.get("/api/scrolls").json()
    assert [(s["title"], s["stroke_count"]) for s in listed] == [("Beta", 3)]
    assert "strokes" not in listed[0]

    assert client.delete(url).status_code == 204
    assert client.get(url).status_code == 404
    assert client.delete(url).status_code == 404
    assert client.put(url, json=scroll()).status_code == 404


def test_blank_title_gets_a_name(client):
    assert client.post("/api/scrolls", json=scroll(title="  ")).json()["title"] == "Untitled"


@pytest.mark.parametrize("bad", [
    {"paper": "<script>"},
    {"thumb": "javascript:alert(1)"},
    {"strokes": [{**STROKE, "points": []}]},
    {"strokes": [{**STROKE, "points": [[1, 2]]}]},
    {"strokes": [{**STROKE, "size": -4}]},
])
def test_rejects_malformed(client, bad):
    assert client.post("/api/scrolls", json=scroll(**bad)).status_code == 422
