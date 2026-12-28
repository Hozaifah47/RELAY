"""Compare the v2 event stream with a disposable issuer. No model listener."""
from __main__ import (api, auth, cli_server, empty_session, sign_in_methods,
                      wait_for_agent, wait_ready)
from contextlib import contextmanager
import http.client
import http.server
import json
import os
from pathlib import Path
import runpy
import secrets
import shutil
import subprocess
import tempfile
import threading
import time


def observe(mode):
    offline = mode.startswith("offline-")
    mode = mode.removeprefix("offline-")
    device = runpy.run_path("/device.py")
    subscribed = threading.Event()
    finished = threading.Event()
    access = secrets.token_hex(24)
    attempts = []
    presented = []
    unexpected = []

    class Issuer(http.server.BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_POST(self):
            if self.path != "/console/auth/device/token":
                unexpected.append(True)
                self.send_error(403)
                return
            body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            assert body["refresh_token"] == device["refresh"]
            assert subscribed.wait(10)
            attempts.append(True)
            if mode == "drop":
                self.close_connection = True
            elif mode == "refuse":
                self.send_error(403)
            else:
                self.send_response(400 if mode == "invalid" else 200)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                data = (dict(error="invalid_grant") if mode == "invalid" else
                        dict(access_token=access, refresh_token=secrets.token_hex(24),
                             token_type="Bearer", expires_in=3600))
                self.wfile.write(json.dumps(data).encode())
            if mode != "issue":
                finished.set()

        def do_GET(self):
            if self.path != "/console/api/v2/config":
                unexpected.append(True)
            presented.append(self.headers.get_all("Authorization") == ["Bearer " + access])
            self.send_error(403)
            finished.set()

    headers = {"Authorization": "Basic " + auth, "Content-Type": "application/json"}
    with http.server.ThreadingHTTPServer(("127.0.0.1", 8532), device["Console"]) as console:
        threading.Thread(target=console.serve_forever, daemon=True).start()
        console.ttl = 1
        device["login"](["/bin/opencode", "auth", "login", "opencode", "--method", "device",
                         "--answer", "server=" + device["origin"], "--standalone"])
        console.RequestHandlerClass = Issuer
        time.sleep(1.5)
        with cli_server():
            wait_ready()
            with stream_events(headers) as events:
                assert event(events)["type"] == "server.connected"
                subscribed.set()
                sign_in_methods()
                initial = empty_session()
                assert finished.wait(8)
                assert len(wait_for_agent("single")) == 1
                entry = next(e for e in api("integration") if e["id"] == "opencode")
                connection, = entry["connections"]
                ident = connection["id"]
                assert ident.startswith("cred_")
                # Bound each observation by a known session in this same stream.
                # Renaming the disposable connection is the positive control.
                barrier = empty_session()
                changes = until_session(events, ident, [initial["id"], barrier["id"]])
                markers = [initial, barrier]
                if not offline:
                    patch = http.client.HTTPConnection("127.0.0.1", 4199, timeout=8)
                    try:
                        patch.request("PATCH", "/api/credential/" + ident,
                                      json.dumps(dict(label="Test label")), headers)
                        assert patch.getresponse().status == 204
                    finally:
                        patch.close()
                    marker = empty_session()
                    control = until_session(events, ident, [marker["id"]])
                    markers.append(marker)
                for opened in markers:
                    assert not api("session/" + opened["id"] + "/message")
        console.shutdown()
        assert not unexpected and attempts
    report = dict(attempts=len(attempts), presented=presented, updates=changes,
                  flagged="status" in connection)
    if offline:
        # No issuer listener, no label mutation and no server left running.
        report["offline"] = offline_status(ident)
    else:
        report["labelUpdates"] = control
    return report


def offline_status(ident):
    database = Path("/tmp/.local/share/opencode/opencode.db")
    with tempfile.TemporaryDirectory(dir="/tmp") as home:
        copy = Path(home) / ".local/share/opencode/opencode.db"
        copy.parent.mkdir(parents=True)
        shutil.copyfile(database, copy)
        copy.chmod(0o600)
        copied = listed_warning(ident, home)
    return dict(copy=copied, original=listed_warning(ident, "/tmp"))


def listed_warning(ident, home):
    result = subprocess.run(
        ["/bin/opencode", "auth", "list", "--format", "json", "--standalone"],
        input=b"", capture_output=True, timeout=10, check=True,
        env={**os.environ, "HOME": home, "XDG_DATA_HOME": str(Path(home) / ".local/share")})
    assert len(result.stdout) <= 65536
    entry, = json.loads(result.stdout)
    assert entry["id"] == "opencode"
    saved, = entry["connections"]
    assert saved["id"] == ident and saved["type"] == "credential"
    assert saved["method"] == "oauth"
    return "status" in saved


@contextmanager
def stream_events(headers):
    stream = http.client.HTTPConnection("127.0.0.1", 4199, timeout=8)
    try:
        stream.request("GET", "/api/event", headers=headers)
        with stream.getresponse() as reply:
            assert reply.status == 200
            yield reply
    finally:
        stream.close()


def event(events):
    while True:
        line = events.readline(262144)
        assert line and line.endswith(b"\n")
        if line.startswith(b"data:"):
            return json.loads(line[5:])


def until_session(events, ident, remaining):
    changes = 0
    while remaining:
        item = event(events)
        if item["type"] == "session.created":
            data = item["data"]
            assert data["sessionID"] == remaining.pop(0)
        elif item["type"] == "credential.updated":
            assert item["data"] == dict(integrationID="opencode", credentialID=ident)
            changes += 1
    return changes
