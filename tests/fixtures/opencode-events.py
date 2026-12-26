"""Compare the v2 event stream with a disposable issuer. No model listener."""
from __main__ import (api, auth, cli_server, empty_session, sign_in_methods,
                      wait_for_agent, wait_ready)
from contextlib import contextmanager
import http.client
import http.server
import json
import runpy
import secrets
import threading
import time


def observe(mode):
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
                patch = http.client.HTTPConnection("127.0.0.1", 4199, timeout=8)
                try:
                    patch.request("PATCH", "/api/credential/" + ident,
                                  json.dumps(dict(label="Test label")), headers)
                    assert patch.getresponse().status == 204
                finally:
                    patch.close()
                marker = empty_session()
                control = until_session(events, ident, [marker["id"]])
                for opened in (initial, barrier, marker):
                    assert not api("session/" + opened["id"] + "/message")
        console.shutdown()
        assert not unexpected and attempts
        return dict(attempts=len(attempts), presented=presented, updates=changes,
                    flagged="status" in connection, labelUpdates=control)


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
