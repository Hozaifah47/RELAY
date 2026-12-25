"""Race two offline auth checks before any task or model exists."""
import hashlib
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


def renew(mode):
    observe = mode in ("issue", "refuse", "drop", "rotate-drop")
    # The offline issuer and model may share a synthetic value over stdin.
    # It never appears in CLI arguments, environment or the evidence report.
    access = (sys.stdin.readline().strip() or secrets.token_hex(32)) if observe else ACCESS
    if observe:
        assert len(access) == 64 and all(c in "0123456789abcdef" for c in access)
    evidence = {}
    locked = mode != "renew-copies"
    ttl = 1 if mode == "renew-expiring" else 3600
    device = runpy.run_path("/device.py")
    active_refresh = device["refresh"]
    pending = threading.Event()
    release = threading.Event()
    attempts = []
    blocked = []
    mutex = threading.Lock()

    class Rotate(http.server.BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_POST(self):
            nonlocal active_refresh
            assert self.path == "/console/auth/device/token"
            body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            assert body["refresh_token"] == device["refresh"]
            if mode == "rotate-drop":
                with mutex:
                    if body["refresh_token"] != active_refresh:
                        attempts.append("retired")
                        self.send_error(403)
                        return
                    active_refresh = secrets.token_hex(24)
                    attempts.append("rotated")
                    evidence.update(issued=hashlib.sha256(access.encode()).hexdigest(),
                                    expiresAt=int((time.time() + ttl) * 1000))
                self.close_connection = True
                return
            if mode in ("refuse", "drop"):
                attempts.append(mode)
                if mode == "refuse":
                    self.send_error(403)
                else:
                    self.close_connection = True
                return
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
            evidence.update(issued=hashlib.sha256(access.encode()).hexdigest(),
                            expiresAt=int((time.time() + ttl) * 1000))
            self.wfile.write(json.dumps(dict(access_token=access,
                                             refresh_token=secrets.token_hex(24),
                                             token_type="Bearer", expires_in=ttl)).encode())

        def do_GET(self):
            assert self.path == "/console/api/v2/config"
            assert self.headers.get_all("Authorization") == ["Bearer " + access]
            evidence["observed"] = hashlib.sha256(self.headers["Authorization"][7:].encode()).hexdigest()
            blocked.append(self.path)
            self.send_error(403)

    with http.server.ThreadingHTTPServer(("127.0.0.1", 8532), device["Console"]) as console:
        threading.Thread(target=console.serve_forever, daemon=True).start()
        console.ttl = 1
        device["login"](["/bin/opencode", "auth", "login", "opencode", "--method", "device",
                         "--answer", "server=" + device["origin"], "--standalone"])
        console.RequestHandlerClass = Rotate
        time.sleep(1.5)
        if observe:
            release.set()
            result = subprocess.run(STATUS, timeout=12, capture_output=True,
                                    stdin=subprocess.DEVNULL)
            if mode == "rotate-drop":
                # Reopen the same profile in a fresh CLI. Only the issuer has
                # the replacement, so the old credential cannot renew again.
                assert attempts[0] == "rotated"
                before_restart = len(attempts)
                restarted = subprocess.run(STATUS, timeout=12, capture_output=True,
                                           stdin=subprocess.DEVNULL)
                assert restarted.returncode == 0
                assert "retired" in attempts[before_restart:]
            console.shutdown()
            assert result.returncode == 0 and attempts
            if mode == "issue":
                assert attempts == ["issued"] and blocked == ["/console/api/v2/config"]
            elif mode == "rotate-drop":
                assert attempts.count("rotated") == 1 and not blocked
                assert set(evidence) == {"issued", "expiresAt"}
            else:
                assert set(attempts) == {mode} and not blocked and not evidence
            print(json.dumps(dict(status=result.returncode, evidence=evidence)))
            return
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
    renew(sys.argv[1])
