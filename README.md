# Caligripaint

Calligraphy painted on parchment. There are no fonts involved: every mark is a pen
stroke (position, pressure, time) laid down by a simulated nib or brush.

## Run

    pip install -r server/requirements.txt
    python run.py

Opens http://127.0.0.1:8017. The first run builds the front end (needs Node.js).
Scrolls are kept in `data/caligripaint.db` (SQLite; set `CALIGRIPAINT_DB` to move it).

## Keys

| Key | Does |
| --- | --- |
| `1`–`9` | choose a brush |
| `[` `]` | smaller / larger |
| `,` `.` | turn the nib |
| `Ctrl+Z`, `Ctrl+Shift+Z` | undo, redo |
| `Ctrl+S` | save |

## Working on it

    python run.py --no-browser      # API on 8017
    cd frontend && npm run dev      # live-reloading front end
    cd frontend && npm run build    # after changes, for run.py to serve
    python -m pytest server

- `server/app.py`: FastAPI + SQLite
- `frontend/src/engine/materials.js`: brushes, inks and papers; new ones start here
- `frontend/src/engine/painter.js`: the shape each kind of tip leaves
- `frontend/src/engine/press.js`: how ink pools, bleeds and gilds
- `frontend/src/engine/studio.js`: pointer input, undo, replay, export
