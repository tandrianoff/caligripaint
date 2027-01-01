"""Start Caligripaint. Builds the React front end first if it has not been built."""
import shutil
import subprocess
import sys
import threading
import webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parent
FRONTEND = ROOT / "frontend"
PORT = 8017

if __name__ == "__main__":
    if not (FRONTEND / "dist" / "index.html").exists():
        npm = shutil.which("npm")
        if not npm:
            sys.exit("Node.js (npm) is needed once, to build the front end.")
        if not (FRONTEND / "node_modules").exists():
            subprocess.run([npm, "install"], cwd=FRONTEND, check=True)
        subprocess.run([npm, "run", "build"], cwd=FRONTEND, check=True)

    import uvicorn

    sys.path.insert(0, str(ROOT))
    if "--no-browser" not in sys.argv:
        threading.Timer(1.2, webbrowser.open, [f"http://127.0.0.1:{PORT}"]).start()
    uvicorn.run("server.app:app", host="127.0.0.1", port=PORT)
