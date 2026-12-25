"""Race two offline auth checks before any task or model exists."""
import http.server
import json
import os
import runpy
import secrets
import shutil
import subprocess
import sys
import tempfile
import threading
import time

# Public fixture value shared by two disjoint network namespaces.
ACCESS = "synthetic-renewed-access-only"
PROFILE = "/tmp/.local/share/opencode"
STATUS = ["/bin/opencode", "auth", "list", "--format", "json", "--standalone"]


def race(mode):
    locked = mode != "renew-copies"
    ttl = 1 if mode == "renew-expiring" else 3600
    device = runpy.run_path("/device.py")
    pending = threading.Event()
    release = threading.Event()
    attempts = []
    blocked = []
    mutex = threading.Lock()

    class Rotate(http.server.BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_POST(self):
            assert self.path == "/console/auth/device/token"
            body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            assert body["refresh_token"] == device["refresh"]
            with mutex:
                first = not attempts
                attempts.append("issued" if first else "refused")
            if not first:
                self.send_error(403)
                return
            pending.set()
            assert release.wait(15)
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(json.dumps(dict(access_token=ACCESS,
                                             refresh_token=secrets.token_hex(24),
                                             token_type="Bearer", expires_in=ttl)).encode())

        def do_GET(self):
            assert self.path == "/console/api/v2/config"
            assert self.headers.get_all("Authorization") == ["Bearer " + ACCESS]
            blocked.append(self.path)
            self.send_error(403)

    with http.server.ThreadingHTTPServer(("127.0.0.1", 8532), device["Console"]) as console:
        threading.Thread(target=console.serve_forever, daemon=True).start()
        console.ttl = 1
        device["login"](["/bin/opencode", "auth", "login", "opencode", "--method", "device",
                         "--answer", "server=" + device["origin"], "--standalone"])
        console.RequestHandlerClass = Rotate
        time.sleep(1.5)
        with tempfile.TemporaryDirectory() as other:
            # The unguarded control takes a second snapshot of the same login.
            if not locked:
                data = other + "/.local/share/opencode"
                os.makedirs(data)
                shutil.copyfile(PROFILE + "/opencode.db", data + "/opencode.db")
            quiet = dict(stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                         stderr=subprocess.DEVNULL)
            with subprocess.Popen(STATUS, **quiet) as owner:
                try:
                    assert pending.wait(8), "First renewal never arrived"
                    cmd = ["/bin/flock", "-n", "-E", "75", PROFILE] + STATUS if locked else STATUS
                    second = subprocess.run(cmd, env={**os.environ, "HOME": "/tmp" if locked else other},
                                            timeout=10, **quiet)
                    assert second.returncode == (75 if locked else 0)
                    assert owner.poll() is None
                finally:
                    release.set()
                assert owner.wait(timeout=8) == 0
        console.shutdown()
    assert attempts == (["issued"] if locked else ["issued", "refused"])
    assert blocked == ["/console/api/v2/config"]
    if ttl == 1:
        time.sleep(1.5)
    print(json.dumps({"renewals": attempts, "busy": second.returncode == 75}))


if __name__ == "__main__":
    race(sys.argv[1])
