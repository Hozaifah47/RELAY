"""One loopback model request inside a disposable Bubblewrap namespace."""
import json
import os
import socket
import sys

cli = sys.argv[1]
path = "/v1/responses" if cli == "codex" else "/v1/chat/completions"
if cli == "opencode":
    os.makedirs("/tmp/.config/opencode")
    with open("/tmp/.config/opencode/opencode.json", "x") as config:
        config.write(sys.argv[2])

listener = socket.socket()
listener.bind(("127.0.0.1", 9821))
listener.listen(1)
if os.fork():
    os.close(3)
    os.execv("/bin/" + cli, [cli, *sys.argv[3:]])

os.close(0)
os.close(1)
with listener, socket.socket(fileno=3) as channel:
    client, _ = listener.accept()
    listener.close()
    with client, client.makefile("rb") as source:
        client.settimeout(95)
        if source.readline(256) != f"POST {path} HTTP/1.1\r\n".encode():
            sys.exit(1)
        length = None
        for _ in range(80):
            header = source.readline(8192)
            if header == b"\r\n":
                break
            key, value = header.split(b":", 1)
            if key.lower() == b"transfer-encoding":
                sys.exit(1)
            if key.lower() == b"content-length":
                if length is not None:
                    sys.exit(1)
                length = int(value)
        else:
            sys.exit(1)
        if length is None or not 1 <= length <= 262144:
            sys.exit(1)
        body = source.read(length)
        if len(body) != length:
            sys.exit(1)
        channel.sendall(json.dumps(json.loads(body), ensure_ascii=False).encode() + b"\n")
        client.sendall(b"HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nConnection: close\r\n\r\n")
        while data := channel.recv(16384):
            client.sendall(data)
