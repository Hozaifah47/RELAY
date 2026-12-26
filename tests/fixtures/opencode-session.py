"""Exercise the installed v2 server and a simulated provider inside cliSandbox."""
import base64
from contextlib import contextmanager
import errno
import hashlib
import http.client
import http.server
import json
import os
import runpy
import secrets
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import time

MODE = sys.argv[1]
SAVED = MODE in ("rotated", "checkpointed")
RESTART = SAVED or MODE in ("stale", "interrupted")
REFRESH = RESTART or MODE in ("refresh", "expired")
ROUTED = MODE == "route-task"
TEAM = MODE == "team" or ROUTED
SNAPSHOT = MODE in ("renew-task", "renew-expired-task") or TEAM
FILE = "/tmp/work/fixture.txt"
MARKER = secrets.token_hex(16)
MODEL = {"providerID": "relay", "id": "reviewed", "variant": "default"}
BUILTIN = {"providerID": "opencode", "id": "big-pickle", "variant": "default"}
UPSTREAM = ("127.0.0.1", int(sys.stdin.readline()) if ROUTED else 9821)
COMPLETIONS = "/v1/chat/completions"
PRIVATE_URL = "http://127.0.0.1:9822/v1"
DENY = [{"action": "*", "resource": "*", "effect": "deny"}]
LOCATION = {"directory": "/tmp/work"}
password = secrets.token_urlsafe(24)
auth = base64.b64encode(("opencode:" + password).encode()).decode()


def api(path, body=None):
    headers = {"Authorization": "Basic " + auth, "Content-Type": "application/json"}
    conn = http.client.HTTPConnection("127.0.0.1", 4199, timeout=12)
    try:
        if body is None:
            conn.request("GET", "/api/" + path, headers=headers)
        else:
            conn.request("POST", "/api/" + path, json.dumps(body), headers)
        reply = conn.getresponse()
        if reply.status == 503 and body is None:
            raise ConnectionRefusedError()
        if path == "integration/opencode/connect/key":
            assert reply.status == 204
            return
        assert reply.status == 200, (path, reply.status)
        return json.load(reply)["data"]
    finally:
        conn.close()


class Model(http.server.BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def chunk(self, delta, finish=None):
        choice = {"index": 0, "delta": delta, "finish_reason": finish}
        data = {"id": "chatcmpl-test", "object": "chat.completion.chunk",
                "created": 1000, "model": self.server.calls[-1]["model"], "choices": [choice]}
        self.wfile.write(b"data: " + json.dumps(data).encode() + b"\n\n")

    def do_POST(self):
        self.server.received += 1
        if TEAM:
            print("delivered", flush=True)
        assert self.path == COMPLETIONS
        size = int(self.headers["Content-Length"])
        assert 0 < size <= 262144
        body = json.loads(self.rfile.read(size))
        if self.server.access:
            assert self.headers.get_all("Authorization") == ["Bearer " + self.server.access]
            assert not any(h.lower().startswith(("x-", "trace", "b3")) for h in self.headers)
        else:
            assert "Authorization" not in self.headers
        self.server.calls.append(body)
        if self.server.redirect:
            self.send_response(307)
            self.send_header("Location", "http://127.0.0.1:8532/unapproved")
            self.end_headers()
            return
        if self.server.busy and len(self.server.calls) == 1:
            self.send_error(503, "Fixture unavailable")
            return
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.end_headers()
        if len(self.server.calls) == 1 and self.server.tool:
            # Return the same call even when the session advertised no tools.
            read = {"name": "read", "arguments": json.dumps({"path": FILE})}
            call = {"index": 0, "id": "call_local", "type": "function", "function": read}
            self.chunk({"role": "assistant", "tool_calls": [call]})
            self.chunk({}, "tool_calls")
        else:
            self.chunk({"role": "assistant", "content": "ok"})
            self.chunk({}, "stop")
        self.wfile.write(b"data: [DONE]\n\n")


def direct_connection():
    with socket.socket() as direct:
        direct.settimeout(1)
        status = direct.connect_ex(UPSTREAM)
        assert status in (0, errno.ECONNREFUSED)
        return status == 0


def upstream_connection(model):
    conn = http.client.HTTPConnection(*UPSTREAM, timeout=3)
    if model.access:
        # Only the test server can open a channel to the OAuth model. No TCP listener.
        client, peer = socket.socketpair()
        client.settimeout(3)
        peer.settimeout(3)
        conn.auto_open = False
        conn.sock = client
        threading.Thread(target=model.process_request, args=(peer, UPSTREAM),
                         daemon=True).start()
    return conn


class Boundary(http.server.BaseHTTPRequestHandler):
    """Test-only, single-threaded listener between OpenCode and the fake upstream."""
    def log_message(self, *args):
        pass

    def do_POST(self):
        gate = self.server
        gate.attempts += 1
        assert self.path == COMPLETIONS
        assert self.headers.get_all("Host") == ["127.0.0.1:9822"]
        assert self.headers.get_all("Authorization") == ["Bearer " + gate.key]
        size = int(self.headers["Content-Length"])
        assert 0 < size <= 262144
        raw = self.rfile.read(size)
        assert MARKER.encode() not in raw and gate.key.encode() not in raw
        body = json.loads(raw)
        assert body["model"] == BUILTIN["id"] and body["stream"] is True
        assert body.get("tools", []) == []
        assert [m["role"] for m in body["messages"]] == ["system", "user", "assistant"]
        if gate.pending:
            gate.pending.set()
            assert gate.resume.wait(3)
        if gate.revoked:
            return self.reject("revoked")
        if gate.approved_destination != (*UPSTREAM, self.path):
            return self.reject("destination")
        if self.headers.get_all("x-opencode-session-id") != [gate.session]:
            return self.reject("session")
        if body["model"] != gate.review["model"]:
            return self.reject("model")
        if body["messages"][1] != gate.review["messages"][0]:
            return self.reject("changed")
        if gate.guarded and gate.spent:
            return self.reject("spent")
        # The single-threaded listener consumes the review before any upstream I/O.
        gate.spent = True
        if TEAM:
            print(json.dumps({"session": gate.session, "model": body["model"],
                              "destination": "http://%s:%d%s" % (*UPSTREAM, self.path),
                              "prompt": body["messages"][1]["content"]}), flush=True)
            if ROUTED:
                # No model in this namespace. The parent returns the actual SSE response.
                reply = json.loads(sys.stdin.readline())
                self.send_response(200)
                self.send_header("Content-Type", "text/event-stream")
                self.end_headers()
                self.wfile.write(reply.encode())
                return
            if sys.stdin.readline() != "allow\n":
                return self.reject("denied")
        headers = {"Content-Type": "application/json"}
        if gate.oauth:
            headers["Authorization"] = self.headers["Authorization"]
        conn = upstream_connection(gate.model)
        try:
            conn.request("POST", COMPLETIONS, json.dumps(gate.review), headers)
            response = conn.getresponse()
            if 300 <= response.status < 400:
                return self.reject("redirect")
            self.send_response(response.status)
            self.send_header("Content-Type", response.getheader("Content-Type"))
            self.end_headers()
            self.wfile.write(response.read())
        finally:
            conn.close()

    def reject(self, reason):
        self.server.rejected.append(reason)
        self.send_error(403)


def wait_for_agent(agent):
    # Empty sessions can precede agent registration. Only poll the read endpoint.
    for _ in range(80):
        agents = [a for a in api("agent") if a["id"] == agent]
        if agents:
            return agents
        time.sleep(0.05)
    return []


def prepare(model, denied, agent, selected):
    options = {"location": LOCATION, "agent": agent, "model": selected}
    if denied:
        options["permissions"] = DENY
    session = api("session", options)
    path = "session/" + session["id"]
    agents = wait_for_agent(agent)
    assert len(agents) == 1, "Missing or duplicate session agent"
    if agent == "single":
        assert agents[0]["steps"] == 1
    for state in (session, api(path)):
        assert state["id"] == session["id"]
        assert state["location"] == LOCATION and state["agent"] == agent
        assert state["model"] == selected
        assert state.get("permissions") == options.get("permissions")
    for action in ("read", "write", "shell", "skill", "subagent", "webfetch", "unknown"):
        decision = api(path + "/permission", {
            "action": action, "resources": [FILE], "agent": agent,
        })
        assert decision["effect"] == ("deny" if denied else "allow"), action
    assert api(path + "/permission") == [] and not model.calls
    return path


def submit(path, prompt, gate=None):
    api(path + "/prompt", {"text": prompt})
    if gate and gate.pending:
        assert gate.pending.wait(3)
        gate.revoked = True
        gate.resume.set()
    for _ in range(180):
        state = api(path)
        if state.get("outcome"):
            break
        time.sleep(0.05)
    assert state.get("outcome"), "Session did not finish"
    assert api(path + "/permission") == []
    return state


def exercise(model, denied, agent="build", busy=False):
    model.calls = []
    model.busy = busy
    model.tool = not busy
    path = prepare(model, denied, agent, MODEL)
    prompt = "Offline fixture " + secrets.token_hex(8)
    state = submit(path, prompt)
    assert state["outcome"] == "succeeded"
    assert state.get("permissions") == (DENY if denied else None)
    for body in model.calls:
        assert body["model"] == "reviewed"
        users = [m["content"] for m in body["messages"] if m["role"] == "user"]
        assert users == [prompt]
        if denied:
            assert body.get("tools", []) == []
            assert MARKER not in json.dumps(body)
        else:
            assert any(t["function"]["name"] == "read" for t in body["tools"])
    messages = api(path + "/message")
    tools = [item for msg in messages for item in msg.get("content", [])
             if item["type"] == "tool"]
    if denied:
        assert MARKER not in json.dumps(messages)
    if busy:
        assert not tools
        return {"requests": len(model.calls)}
    assert len(tools) == 1 and tools[0]["name"] == "read"
    result = tools[0]["state"]
    assert result["input"] == {"path": FILE}
    if denied:
        assert result["status"] == "error" and not tools[0]["executed"]
        reason = "maximum agent steps" if agent == "single" else 'No tool named "read"'
        assert reason in result["error"]["message"]
    assert MARKER not in json.dumps(model.calls[0])
    return {"read": "unavailable" if denied else result["status"],
            "marker": MARKER in json.dumps(model.calls[1:]), "requests": len(model.calls)}


def sign_in_methods():
    # The first nonempty catalog can precede registration of device OAuth.
    for _ in range(60):
        methods = {
            entry["id"]: sorted(
                (m["type"] + "/" + m["id"]) if m["type"] == "oauth" else m["type"]
                for m in entry["methods"]
            )
            for entry in api("integration")
            if entry["id"] in ("opencode", "opencode-go")
        }
        if "oauth/device" in methods.get("opencode", []) and "opencode-go" in methods:
            assert "key" in methods["opencode"]
            return methods
        time.sleep(0.1)
    raise TimeoutError("Review OpenCode device sign-in availability")


def built_in_case(model, gate, case):
    before = model.received
    model.redirect = case == "redirect"
    gate.approved_destination = (*UPSTREAM, COMPLETIONS)
    if case == "destination":
        gate.approved_destination = ("127.0.0.1", 8532, COMPLETIONS)
    gate.revoked = False
    gate.pending = threading.Event() if case == "revoked" else None
    gate.resume = threading.Event()
    gate.rejected = []
    model.calls = []
    model.busy = case in ("unguarded", "guarded")
    model.tool = case == "tool"
    gate.guarded = case != "unguarded"
    gate.spent = False
    gate.attempts = 0
    if MODE == "interrupted":
        session = empty_session()
        assert not wait_for_agent("single")
        path = "session/" + session["id"]
        assert api(path)["id"] == session["id"] and not api(path + "/message")
        return {"attempts": gate.attempts, "forwarded": model.received - before,
                "outcome": "agent-unavailable"}
    path = prepare(model, True, "single", BUILTIN)
    gate.session = path.split("/")[1]
    if TEAM:
        assert model.access.wait(4), "No credential presented by task"
        gate.key = model.access.token
        model.access = gate.key
        print(json.dumps(hashlib.sha256(gate.key.encode()).hexdigest()), flush=True)
        print(json.dumps(gate.session), flush=True)
        prompt = json.loads(sys.stdin.readline())
        assert isinstance(prompt, str) and 0 < len(prompt) <= 32000
    else:
        prompt = "Synthetic review " + secrets.token_hex(8)
    gate.review = {
        "model": BUILTIN["id"], "stream": True, "max_tokens": 1024,
        "messages": [{"role": "user", "content": prompt}],
    }
    if case == "session":
        path = prepare(model, True, "single", BUILTIN)
    if case == "model":
        gate.review["model"] = "other"
    provider = api("provider/opencode")
    assert provider["integrationID"] == "opencode"
    assert provider["settings"]["baseURL"] == PRIVATE_URL
    assert gate.attempts == 0
    state = submit(path, prompt + " changed" if case == "changed" else prompt, gate)
    assert model.received - before == len(model.calls)
    rejected = {"guarded": "spent", "unguarded": None,
                "text": None, "tool": None, "expired": None}.get(case, case)
    assert gate.rejected == ([rejected] if rejected else []), case
    assert state["permissions"] == DENY and state["model"] == BUILTIN
    assert all(body == gate.review for body in model.calls)
    messages = api(path + "/message")
    assert MARKER not in json.dumps(messages)
    assert gate.key not in json.dumps(messages)
    tools = [item for msg in messages for item in msg.get("content", [])
             if item["type"] == "tool"]
    if case == "tool":
        assert len(tools) == 1 and tools[0]["name"] == "read"
        assert not tools[0]["executed"] and tools[0]["state"]["status"] == "error"
        assert tools[0]["state"]["input"] == {"path": FILE}
    else:
        assert not tools
    replies = [item["text"] for msg in messages if msg["type"] == "assistant"
               for item in msg["content"] if item["type"] == "text"]
    assert replies == (["ok"] if case in ("unguarded", "text") else [])
    if TEAM:
        return {"session": gate.session, "tools": len(tools), "replies": replies,
                "outcome": state["outcome"]}
    return {
        "attempts": gate.attempts, "forwarded": len(model.calls),
        "outcome": state["outcome"],
    }


def built_in(model):
    methods = sign_in_methods()
    results = {} if model.access else {"methods": methods}
    with http.server.HTTPServer(("127.0.0.1", 9822), Boundary) as gate:
        gate.model = model
        gate.oauth = bool(model.access)
        gate.key = model.access or secrets.token_hex(32)
        if not gate.oauth:
            api("integration/opencode/connect/key", {"key": gate.key})
        threading.Thread(target=gate.serve_forever, daemon=True).start()
        try:
            if TEAM:
                case = json.loads(sys.stdin.readline())
                assert case in ("text", "tool", "guarded")
                return built_in_case(model, gate, case)
            if SNAPSHOT:
                return built_in_case(model, gate, "text" if MODE == "renew-task" else "expired")
            if REFRESH:
                case = "text" if (MODE == "refresh" or SAVED) else "expired"
                return built_in_case(model, gate, case)
            cases = ("unguarded", "guarded", "changed", "tool", "text")
            if gate.oauth:
                cases += ("destination", "session", "model", "revoked", "redirect")
            for case in cases:
                results[case] = built_in_case(model, gate, case)
        finally:
            gate.shutdown()
    return results


def wait_ready():
    for _ in range(120):
        try:
            api("session")
            break
        except ConnectionRefusedError:
            pass
        time.sleep(0.1)
    else:
        raise TimeoutError("OpenCode server did not become ready")


def run(model):
    wait_ready()
    if SNAPSHOT:
        assert api("session") == []
    if model.access:
        return built_in(model)
    return {"control": exercise(model, False), "denied": exercise(model, True),
            "single": exercise(model, True, "single"),
            "busy": exercise(model, True, "single", busy=True),
            "builtIn": built_in(model)}


def configure():
    assert os.getcwd() == "/tmp/work" and os.environ["HOME"] == "/tmp"
    with open(FILE, "x") as file:
        file.write(MARKER)
    config = {
        "model": "relay/reviewed", "update": "disable",
        "agents": {"title": {"disabled": True}, "summary": {"disabled": True},
                   "single": {"mode": "primary", "steps": 1}},
        "providers": {
            "opencode": {"settings": {"baseURL": PRIVATE_URL}},
            "relay": {
                "package": "@opencode/ai/providers/openai-compatible",
                "settings": {"baseURL": "http://127.0.0.1:9821/v1"},
                "models": {"reviewed": {"modelID": "reviewed", "capabilities": {"tools": True}}},
            },
        },
    }
    os.makedirs("/tmp/.config/opencode")
    with open("/tmp/.config/opencode/opencode.json", "x") as file:
        json.dump(config, file)


def main(access=None):
    with http.server.HTTPServer(UPSTREAM, Model, bind_and_activate=not access) as model:
        model.access = access
        model.received = 0
        model.redirect = False
        if not access:
            threading.Thread(target=model.serve_forever, daemon=True).start()
        assert direct_connection() == (not access)
        with cli_server():
            report = run(model)
            if TEAM:
                assert not direct_connection()
            else:
                report["directConnection"] = direct_connection()
            return report


@contextmanager
def cli_server():
    server = subprocess.Popen(
        ["/bin/opencode", "serve", "--hostname", "127.0.0.1", "--port", "4199"],
        env={**os.environ, "OPENCODE_SERVER_PASSWORD": password},
        stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    try:
        yield server
    finally:
        server.terminate()
        try:
            server.wait(timeout=3)
        except subprocess.TimeoutExpired:
            server.kill()
            server.wait()


def empty_session():
    return api("session", {"location": LOCATION, "agent": "single", "model": BUILTIN,
                           "permissions": DENY})


def rotate_once(console, previous, replacement):
    """Start a fresh CLI with no model listener. Kill it at a known point in renewal."""
    issued = threading.Event()
    configured = threading.Event()
    release = threading.Event()
    access = secrets.token_hex(24)

    class Rotate(http.server.BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_POST(self):
            assert self.path == "/console/auth/device/token"
            body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            assert body["refresh_token"] == previous and not issued.is_set()
            issued.set()
            if MODE == "interrupted":
                assert release.wait(12)
                return
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(json.dumps(dict(access_token=access, refresh_token=replacement,
                                             token_type="Bearer", expires_in=1)).encode())

        def do_GET(self):
            assert self.path == "/console/api/v2/config"
            assert self.headers.get_all("Authorization") == ["Bearer " + access]
            configured.set()
            assert release.wait(12)

    console.RequestHandlerClass = Rotate
    with cli_server() as server:
        try:
            wait_ready()
            sign_in_methods()
            empty_session()
            assert issued.wait(5), "No renewal for the empty session"
            if MODE != "interrupted":
                assert configured.wait(8), "New access token not used"
            server.kill()
            server.wait(timeout=3)
        finally:
            release.set()
    time.sleep(1.5)


def checkpoint(console, db, replacement):
    """Allow the CLI to recover SQLite, without letting status rotate the token."""
    attempts = []

    class Status(http.server.BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_POST(self):
            assert self.path == "/console/auth/device/token"
            body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            assert body["refresh_token"] == replacement
            attempts.append(True)
            # Close without a response. The private peer issues no credentials.
            self.close_connection = True

        def do_GET(self):
            raise AssertionError("Unexpected request during status")

    console.RequestHandlerClass = Status
    subprocess.run(["/bin/opencode", "auth", "list", "--format", "json", "--standalone"],
                   stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                   stderr=subprocess.DEVNULL, check=True, timeout=10)
    assert attempts
    assert not any(os.path.exists(db + ext) for ext in ("-wal", "-shm", "-journal"))


def oauth_session():
    device = runpy.run_path("/device.py")
    blocked = []
    renewals = []
    renewed = secrets.token_hex(24)
    replacement = secrets.token_hex(24)

    class SessionConsole(http.server.BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_GET(self):
            blocked.append((self.command, self.path))
            self.send_error(403)

        def do_POST(self):
            if not REFRESH or self.path != "/console/auth/device/token":
                return self.do_GET()
            body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            token = body["refresh_token"]
            assert token in (device["refresh"], replacement)
            renewals.append("replacement" if token == replacement else "retired")
            if MODE == "expired" or (RESTART and token != replacement):
                self.send_error(403)
                return
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(json.dumps(dict(access_token=renewed, refresh_token=secrets.token_hex(24),
                                             token_type="Bearer", expires_in=3600)).encode())

    if SNAPSHOT:
        # This namespace gets only the snapshot. No device or renewal endpoints.
        presented = threading.Event()

        class TaskConsole(SessionConsole):
            def do_GET(self):
                if TEAM and self.path == "/console/api/v2/config":
                    bearer, = self.headers.get_all("Authorization")
                    assert bearer.startswith("Bearer ") and not presented.is_set()
                    presented.token = bearer[7:]
                    presented.set()
                super().do_GET()

        with http.server.HTTPServer(("127.0.0.1", 8532), TaskConsole) as console:
            threading.Thread(target=console.serve_forever, daemon=True).start()
            report = main(presented if TEAM else runpy.run_path("/renewal.py")["ACCESS"])
            console.shutdown()
            expected = (("GET", "/console/api/v2/config") if MODE == "renew-task" or TEAM
                        else ("POST", "/console/auth/device/token"))
            assert set(blocked) == {expected} and not renewals
            return report

    with http.server.HTTPServer(("127.0.0.1", 8532), device["Console"]) as console:
        threading.Thread(target=console.serve_forever, daemon=True).start()
        if REFRESH:
            console.ttl = 1
        with tempfile.TemporaryDirectory() as home:
            device["login"](["/bin/opencode", "auth", "login", "opencode", "--method", "device",
                             "--answer", "server=" + device["origin"], "--standalone"], home)
            data = "/.local/share/opencode"
            os.makedirs("/tmp" + data)
            db = data + "/opencode.db"
            shutil.copyfile(home + db, "/tmp" + db)
            if REFRESH:
                time.sleep(1.5)
            if RESTART:
                rotate_once(console, device["refresh"], replacement)
                if MODE in ("stale", "checkpointed"):
                    source = home + db
                    if MODE == "checkpointed":
                        checkpoint(console, "/tmp" + db, replacement)
                        source = "/tmp/rotated/opencode.db"
                    os.rename("/tmp" + data, "/tmp/rotated")
                    os.makedirs("/tmp" + data)
                    shutil.copyfile(source, "/tmp" + db)
        console.RequestHandlerClass = SessionConsole
        report = main(renewed if REFRESH else device["access"])
        console.shutdown()
        if MODE == "interrupted":
            assert not renewals and not blocked
            return report
        if REFRESH:
            assert renewals and len(set(renewals)) == 1
        if RESTART:
            report["credential"] = renewals[0]
        if MODE == "refresh" or SAVED:
            assert len(renewals) == 1
        if MODE in ("expired", "stale"):
            assert not blocked
        else:
            assert set(blocked) == {("GET", "/console/api/v2/config")}
        return report


if MODE in ("renew-copies", "renew-locked", "renew-expiring", "issue", "refuse", "drop", "rotate-drop"):
    runpy.run_path("/renewal.py", run_name="__main__")
    sys.exit()

configure()
if MODE.startswith("events-"):
    probe = runpy.run_path("/events.py")
    print(json.dumps(probe["observe"](MODE.removeprefix("events-"))))
elif TEAM or REFRESH or SNAPSHOT or MODE == "oauth":
    print(json.dumps(oauth_session()))
else:
    print(json.dumps(main()))
