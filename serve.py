"""Peregrine's own little web server: python serve.py [port]     then open http://localhost:8123

Python alone, nothing to install. Better than python -m http.server for this game in three ways: a connection stays open for the next file (the game
is about 150 small files at once), a burst of connections waits its turn instead of being refused, and .js is always sent as JavaScript, whatever this
Windows says. python -m http.server goes on working too.

It is also the room for driving together (friends.js) on this computer and its network: /room is a WebSocket that passes each player's news on to the
others in the same room, gives them all the same clock, and does nothing else. Nothing is written down. On Cloudflare tools/rooms/room.js does the same."""
import base64
import hashlib
import json
import os
import queue
import re
import socket
import struct
import sys
import threading
import time
import urllib.parse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer


MOST, BIG, FULL = 8, 400, 4003  # players in a room; bytes in one message; what a line is closed with when the room is full
RATE, BURST = 60, 180  # messages a second that a player may send, and how many at once
START = time.time() - time.perf_counter()  # (the clock of the room: Windows' own one moves in steps of 16 ms)
ROOMS, LOCK = {}, threading.Lock()


def frame(data):
    """one message to a browser (RFC 6455): text for a str, else bytes"""
    body = data.encode() if isinstance(data, str) else bytes(data)
    head = bytes([0x81 if isinstance(data, str) else 0x82])
    return head + (bytes([len(body)]) if len(body) < 126 else b"\x7e" + struct.pack("!H", len(body))) + body


class Player:
    """one player's line. What goes out waits in a queue of its own, so that a slow line holds nobody else up"""

    def __init__(self, sock):
        self.sock, self.n, self.out = sock, -1, queue.Queue()

    def send(self, data):
        if self.out.qsize() < 200:  # (a line that has stood still that long gets the rest when it is back: old news is worth nothing)
            self.out.put(frame(data))

    def write(self):
        try:
            while True:
                try:
                    data = self.out.get(timeout=10)
                except queue.Empty:
                    data = b"\x89\x00"  # are you there?
                if data is None:
                    return
                self.sock.sendall(data)
        except OSError:
            pass


class Files(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"  # the connection stays open
    timeout = 30  # s a quiet connection is kept
    wbufsize = 65536  # the head and the file leave together (apart, each file on an open connection waits 40 ms)
    disable_nagle_algorithm = True
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json",
                      ".css": "text/css", ".wasm": "application/wasm", ".glb": "model/gltf-binary", ".webp": "image/webp", ".mp3": "audio/mpeg", ".mp4": "video/mp4"}

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")  # after a git pull the new files are taken, the unchanged ones are not sent again
        super().end_headers()

    def do_GET(self):
        if self.path.split("?")[0] == "/room":
            return self.room()
        return super().do_GET()

    def room(self):
        code = urllib.parse.parse_qs(urllib.parse.urlsplit(self.path).query).get("code", [""])[0]
        key, origin = self.headers.get("Sec-WebSocket-Key"), self.headers.get("Origin", "")
        if not re.fullmatch(r"[a-hjkmnp-z2-9]{8}", code) or not key or self.headers.get("Upgrade", "").lower() != "websocket":
            return self.send_error(400)
        if origin.split("://")[-1] != self.headers.get("Host"):  # (only the game itself, no other page that is open in this browser)
            return self.send_error(403)
        self.send_response(101)
        for k, v in (("Upgrade", "websocket"), ("Connection", "Upgrade"),
                     ("Sec-WebSocket-Accept", base64.b64encode(hashlib.sha1((key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").encode()).digest()).decode())):
            self.send_header(k, v)
        SimpleHTTPRequestHandler.end_headers(self)
        self.wfile.flush()
        self.close_connection = True
        sock, me = self.connection, Player(self.connection)
        with LOCK:
            here = ROOMS.setdefault(code, {})
            if len(here) >= MOST:
                sock.sendall(b"\x88\x02" + struct.pack("!H", FULL))
                return
            me.n = next(i for i in range(MOST) if i not in here)
            me.send(json.dumps({"you": me.n, "here": list(here)}))
            for p in here.values():
                p.send(json.dumps({"came": me.n}))
            here[me.n] = me
        writer = threading.Thread(target=me.write, daemon=True)
        writer.start()
        sock.settimeout(35)
        left, last = BURST, time.perf_counter()
        try:
            while True:
                op, data = self.message()
                if op == 8:
                    break
                now = time.perf_counter()
                left, last = min(BURST, left + (now - last) * RATE), now
                if op not in (1, 2):
                    continue
                left -= 1
                if left < 0:
                    if left < -BURST:
                        break  # (somebody floods the room)
                    continue
                if op == 1:
                    text = data.decode("utf-8", "replace")
                    if text[:1] == "t":
                        me.send(f"{text}|{(START + time.perf_counter()) * 1000:.2f}")
                        continue
                    data = f"{me.n}|{text}"
                else:
                    data = bytes([me.n]) + data
                for p in list(here.values()):
                    if p is not me:
                        p.send(data)
        except (OSError, ValueError):
            pass
        with LOCK:
            here.pop(me.n, None)
            for p in here.values():
                p.send(json.dumps({"left": me.n}))
            if not here and ROOMS.get(code) is here:
                del ROOMS[code]
        me.out.put(None)

    def message(self):
        """the next whole message from the browser: what kind, and what is in it"""
        a, b = self.exactly(2)
        size = b & 127
        if size == 126:
            size = struct.unpack("!H", self.exactly(2))[0]
        if size > BIG or not b & 128 or not a & 128:  # (the game's own messages are short and in one piece)
            raise ValueError
        mask, body = self.exactly(4), self.exactly(size)
        return a & 15, bytes(c ^ mask[i & 3] for i, c in enumerate(body))

    def exactly(self, n):
        data = self.rfile.read(n)
        if len(data) < n:
            raise ConnectionError
        return data

    def log_request(self, code="-", size="-"):
        if str(getattr(code, "value", code))[0] in "45":  # only what went wrong
            super().log_request(code, size)


class Server(ThreadingHTTPServer):
    request_queue_size = 128
    daemon_threads = True
    allow_reuse_address = os.name != "nt"  # (on Windows it would let two programs share one port, and either might answer)
    address_family = socket.AF_INET6 if socket.has_dualstack_ipv6() else socket.AF_INET

    def server_bind(self):
        if self.address_family == socket.AF_INET6:
            self.socket.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_V6ONLY, 0)  # localhost may mean either
        super().server_bind()

    def handle_error(self, request, client_address):
        if not isinstance(sys.exc_info()[1], (ConnectionError, TimeoutError)):  # (a tab that was closed or reloaded is no fault)
            super().handle_error(request, client_address)


if __name__ == "__main__":
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8123
    try:
        server = Server(("", port), Files)
    except OSError as why:
        sys.exit(f"Port {port} can't be used ({why.strerror}). Another program has it. Try another one: python serve.py {port + 1}")
    print(f"Peregrine: open http://localhost:{port}     Ctrl+C stops it", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
