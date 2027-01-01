"""Caligripaint API: stores calligraphy as vector strokes in SQLite."""
from __future__ import annotations

import json
import os
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Annotated, Iterator

from fastapi import FastAPI, HTTPException, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field, FiniteFloat

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "frontend" / "dist"

SCHEMA = """
CREATE TABLE IF NOT EXISTS scrolls (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    title        TEXT    NOT NULL,
    paper        TEXT    NOT NULL,
    guide        TEXT    NOT NULL,
    strokes      TEXT    NOT NULL,           -- JSON, see Stroke below
    stroke_count INTEGER NOT NULL,
    thumb        TEXT    NOT NULL DEFAULT '', -- JPEG data URL
    created_at   TEXT    NOT NULL,
    updated_at   TEXT    NOT NULL
);
CREATE INDEX IF NOT EXISTS scrolls_updated ON scrolls (updated_at DESC);
"""


def db_path() -> Path:
    return Path(os.environ.get("CALIGRIPAINT_DB", ROOT / "data" / "caligripaint.db"))


@contextmanager
def database() -> Iterator[sqlite3.Connection]:
    """One short-lived connection per request; commits unless something raises."""
    path = db_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(path)
    con.row_factory = sqlite3.Row
    try:
        con.executescript(SCHEMA)
        with con:
            yield con
    finally:
        con.close()


Name = Annotated[str, Field(pattern=r"^[a-z]{1,24}$")]
# x, y, pressure 0..1, milliseconds since the stroke began
Point = tuple[FiniteFloat, FiniteFloat, FiniteFloat, FiniteFloat]


class Stroke(BaseModel):
    model_config = ConfigDict(extra="forbid")

    brush: Name
    ink: Name
    size: float = Field(gt=0, le=400, allow_inf_nan=False)
    angle: float = Field(ge=-180, le=180, allow_inf_nan=False)
    seed: int = Field(ge=0, lt=2**31)
    points: list[Point] = Field(min_length=1, max_length=50_000)


class ScrollIn(BaseModel):
    title: str = Field(default="", max_length=120)
    paper: Name
    guide: Name
    strokes: list[Stroke] = Field(max_length=20_000)
    thumb: str = Field(
        default="", max_length=600_000,
        pattern=r"^(data:image/jpeg;base64,[A-Za-z0-9+/=]+)?$",
    )

    def row(self) -> dict:
        return {
            "title": self.title.strip() or "Untitled",
            "paper": self.paper,
            "guide": self.guide,
            "strokes": json.dumps([s.model_dump() for s in self.strokes], separators=(",", ":")),
            "stroke_count": len(self.strokes),
            "thumb": self.thumb,
            "now": datetime.now(timezone.utc).isoformat(),
        }


SUMMARY = "id, title, paper, guide, stroke_count, thumb, created_at, updated_at"

app = FastAPI(title="Caligripaint")


def summary(con: sqlite3.Connection, scroll_id: int) -> dict:
    return dict(con.execute(f"SELECT {SUMMARY} FROM scrolls WHERE id = ?", (scroll_id,)).fetchone())


@app.get("/api/scrolls")
def list_scrolls() -> list[dict]:
    with database() as con:
        return [dict(r) for r in con.execute(f"SELECT {SUMMARY} FROM scrolls ORDER BY updated_at DESC, id DESC")]


@app.post("/api/scrolls", status_code=201)
def create_scroll(body: ScrollIn) -> dict:
    with database() as con:
        cur = con.execute(
            "INSERT INTO scrolls (title, paper, guide, strokes, stroke_count, thumb, created_at, updated_at)"
            " VALUES (:title, :paper, :guide, :strokes, :stroke_count, :thumb, :now, :now)",
            body.row(),
        )
        return summary(con, cur.lastrowid)


@app.get("/api/scrolls/{scroll_id}")
def get_scroll(scroll_id: int) -> dict:
    with database() as con:
        row = con.execute("SELECT * FROM scrolls WHERE id = ?", (scroll_id,)).fetchone()
    if row is None:
        raise HTTPException(404, "That scroll no longer exists.")
    return {**dict(row), "strokes": json.loads(row["strokes"])}


@app.put("/api/scrolls/{scroll_id}")
def update_scroll(scroll_id: int, body: ScrollIn) -> dict:
    with database() as con:
        cur = con.execute(
            "UPDATE scrolls SET title=:title, paper=:paper, guide=:guide, strokes=:strokes,"
            " stroke_count=:stroke_count, thumb=:thumb, updated_at=:now WHERE id=:id",
            {**body.row(), "id": scroll_id},
        )
        if cur.rowcount == 0:
            raise HTTPException(404, "That scroll no longer exists.")
        return summary(con, scroll_id)


@app.delete("/api/scrolls/{scroll_id}", status_code=204)
def delete_scroll(scroll_id: int) -> Response:
    with database() as con:
        if con.execute("DELETE FROM scrolls WHERE id = ?", (scroll_id,)).rowcount == 0:
            raise HTTPException(404, "That scroll no longer exists.")
    return Response(status_code=204)


# Mounted last so it never shadows the API. Absent during frontend development.
if DIST.is_dir():
    app.mount("/", StaticFiles(directory=DIST, html=True), name="frontend")
