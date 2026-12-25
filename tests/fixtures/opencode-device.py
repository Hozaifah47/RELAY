"""Disposable OpenCode Console peer inside the login test's private network."""
import http.server
import json
import os
import secrets
import subprocess
import sys
import threading

device = secrets.token_hex(24)
access = secrets.token_hex(24)
refresh = secrets.token_hex(24)
origin = "http://127.0.0.1:8532/console"
paths = []


class Console(http.server.BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        if self.path == "/console/auth/device/code":
            assert body["client_id"]
            self.reply(dict(device_code=device, user_code="TEST-ONLY",
                            verification_uri=origin + "/verify",
                            verification_uri_complete=origin + "/verify?code=test",
                            expires_in=120, interval=1))
        elif self.path == "/console/auth/device/token":
            if "refresh_token" in body:
                assert getattr(self.server, "ttl", None) == 1
                assert body["refresh_token"] == refresh
            else:
                assert body["device_code"] == device
            self.reply(dict(access_token=access, refresh_token=refresh,
                            token_type="Bearer", expires_in=getattr(self.server, "ttl", 3600)))
        else:
            self.send_error(403)

    def do_GET(self):
        if self.path == "/console/api/user":
            self.reply(dict(id="test-user", name="Offline User",
                            email="offline@example.invalid", username="offline", image=None))
        elif self.path == "/console/api/orgs":
            self.reply([dict(id="test-org", name="Offline Test", slug="offline",
                             role="owner", orgID="test-org")])
        elif self.path in ("/console/api/v2/config", "/console/api/v2/instructions",
                           "/console/api/v2/skills"):
            self.reply({})
        else:
            self.send_error(403)

    def reply(self, data):
        paths.append(self.path)
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(json.dumps(data).encode())


def login(command, home="/tmp"):
    assert os.environ["HOME"] == "/tmp" and os.getcwd() == "/tmp/work"
    assert "OPENCODE_API_KEY" not in os.environ
    result = subprocess.run(command, capture_output=True, input=b"", timeout=20,
                            env={**os.environ, "HOME": home})
    assert result.returncode == 0
    assert paths[:2] == ["/console/auth/device/code", "/console/auth/device/token"]
    assert "/console/api/user" in paths and "/console/api/orgs" in paths
    assert not any(p.endswith("/completions") for p in paths)


if __name__ == "__main__":
    with http.server.HTTPServer(("127.0.0.1", 8532), Console) as server:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        login(sys.argv[1:])
