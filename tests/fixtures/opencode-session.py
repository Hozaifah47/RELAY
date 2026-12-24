"""Exercise the installed v2 server and a simulated provider inside cliSandbox."""
import base64
import http.client
import http.server
import json
import os
import secrets
import subprocess
import threading
import time

FILE = "/tmp/work/fixture.txt"
MARKER = secrets.token_hex(16)
MODEL = {"providerID": "relay", "id": "reviewed", "variant": "default"}
BUILTIN = {"providerID": "opencode", "id": "big-pickle", "variant": "default"}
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
        assert self.path == "/v1/chat/completions"
        size = int(self.headers["Content-Length"])
        assert 0 < size <= 262144
        body = json.loads(self.rfile.read(size))
        assert "Authorization" not in self.headers
        self.server.calls.append(body)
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


class Boundary(http.server.BaseHTTPRequestHandler):
    """Test-only, single-threaded listener between OpenCode and the fake upstream."""
    def log_message(self, *args):
        pass

    def do_POST(self):
        gate = self.server
        assert self.path == "/v1/chat/completions"
        assert self.headers.get_all("Authorization") == ["Bearer " + gate.key]
        size = int(self.headers["Content-Length"])
        assert 0 < size <= 262144
        raw = self.rfile.read(size)
        assert MARKER.encode() not in raw and gate.key.encode() not in raw
        body = json.loads(raw)
        assert body["model"] == BUILTIN["id"] and body["stream"] is True
        assert body.get("tools", []) == []
        assert [m["role"] for m in body["messages"]] == ["system", "user", "assistant"]
        gate.attempts += 1
        if body["messages"][1] != gate.review["messages"][0]:
            self.send_error(403, "Review mismatch")
            return
        if gate.guarded and gate.spent:
            self.send_error(403, "Review already consumed")
            return
        # Consume before I/O. Never forward CLI headers or its additional messages.
        gate.spent = True
        conn = http.client.HTTPConnection("127.0.0.1", 9821, timeout=3)
        try:
            conn.request("POST", self.path, json.dumps(gate.review),
                         {"Content-Type": "application/json"})
            response = conn.getresponse()
            self.send_response(response.status)
            self.send_header("Content-Type", response.getheader("Content-Type"))
            self.end_headers()
            self.wfile.write(response.read())
        finally:
            conn.close()


def prepare(model, denied, agent, selected):
    options = {"location": LOCATION, "agent": agent, "model": selected}
    if denied:
        options["permissions"] = DENY
    session = api("session", options)
    path = "session/" + session["id"]
    # Empty sessions can precede agent registration. Only poll the read endpoint.
    for _ in range(80):
        agents = [a for a in api("agent") if a["id"] == agent]
        if agents:
            break
        time.sleep(0.05)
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


def submit(path, prompt):
    api(path + "/prompt", {"text": prompt})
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


def built_in(model):
    results = {"methods": sign_in_methods()}
    with http.server.HTTPServer(("127.0.0.1", 9822), Boundary) as gate:
        gate.key = secrets.token_hex(32)
        api("integration/opencode/connect/key", {"key": gate.key})
        threading.Thread(target=gate.serve_forever, daemon=True).start()
        try:
            for case in ("unguarded", "guarded", "changed", "tool", "text"):
                model.calls = []
                model.busy = case in ("unguarded", "guarded")
                model.tool = case == "tool"
                gate.guarded = case != "unguarded"
                gate.spent = False
                gate.attempts = 0
                prompt = "Synthetic review " + secrets.token_hex(8)
                gate.review = {
                    "model": BUILTIN["id"], "stream": True, "max_tokens": 1024,
                    "messages": [{"role": "user", "content": prompt}],
                }
                path = prepare(model, True, "single", BUILTIN)
                provider = api("provider/opencode")
                assert provider["integrationID"] == "opencode"
                assert provider["settings"]["baseURL"] == PRIVATE_URL
                assert gate.attempts == 0
                state = submit(path, prompt + " changed" if case == "changed" else prompt)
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
                results[case] = {
                    "attempts": gate.attempts, "forwarded": len(model.calls),
                    "outcome": state["outcome"],
                }
        finally:
            gate.shutdown()
    return results


def run(model):
    for _ in range(120):
        try:
            api("session")
            break
        except ConnectionRefusedError:
            pass
        time.sleep(0.1)
    else:
        raise TimeoutError("OpenCode server did not become ready")
    return {"control": exercise(model, False), "denied": exercise(model, True),
            "single": exercise(model, True, "single"),
            "busy": exercise(model, True, "single", busy=True),
            "builtIn": built_in(model)}


def main():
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
    with http.server.HTTPServer(("127.0.0.1", 9821), Model) as model:
        threading.Thread(target=model.serve_forever, daemon=True).start()
        server = subprocess.Popen(
            ["/bin/opencode", "serve", "--hostname", "127.0.0.1", "--port", "4199"],
            env={**os.environ, "OPENCODE_SERVER_PASSWORD": password},
            stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )
        try:
            print(json.dumps(run(model)))
        finally:
            server.terminate()
            try:
                server.wait(timeout=3)
            except subprocess.TimeoutExpired:
                server.kill()
                server.wait()


main()
