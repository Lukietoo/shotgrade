#!/usr/bin/env python3
"""Launch the already-built ShotGrade app on your own computer. Standard library only."""
import argparse
import errno
import functools
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import threading
import webbrowser

ROOT = Path(__file__).resolve().parent

def app_directory(root=ROOT):
    for candidate in (root / "dist", root):
        if (candidate / "index.html").is_file() and (candidate / "models" / "pose_landmarker_lite.task").is_file() and (candidate / "wasm").is_dir():
            return candidate
    raise SystemExit("No built app found. Unzip the complete local build, or run npm ci and npm run build in the source folder.")

class LocalHandler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".wasm": "application/wasm", ".webm": "video/webm", ".js": "text/javascript"}
    def parse_request(self):
        if not super().parse_request():
            return False
        # A local static server only; do not serve requests carrying arbitrary Host names.
        port = self.server.server_port
        allowed = {"127.0.0.1:" + str(port), "localhost:" + str(port)}
        if self.headers.get("Host", "").lower() not in allowed:
            self.send_error(400, "Local host required")
            return False
        return True

    def list_directory(self, path):
        self.send_error(403, "Directory listing disabled")
        return None

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=5178, help="Preferred loopback port; 0 chooses an available port.")
    parser.add_argument("--no-open", action="store_true", help="Print local URL without opening the browser.")
    args = parser.parse_args()
    if not 0 <= args.port <= 65535:
        parser.error("port must be 0–65535")
    directory = app_directory()
    handler = functools.partial(LocalHandler, directory=str(directory))
    try:
        server = ThreadingHTTPServer(("127.0.0.1", args.port), handler)
    except OSError as exc:
        if exc.errno not in {errno.EADDRINUSE, 10048}:
            raise
        server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    url = f"http://127.0.0.1:{server.server_port}/"
    print(f"ShotGrade ready: {url}", flush=True)
    print("Video analysis stays on your device. Press Ctrl+C to stop.", flush=True)
    if not args.no_open:
        threading.Timer(0.4, lambda: webbrowser.open(url)).start()
    try:
        with server:
            server.serve_forever()
    except KeyboardInterrupt:
        print("\nShotGrade stopped.", flush=True)

if __name__ == "__main__":
    main()
