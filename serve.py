"""Peregrine's own little web server: python serve.py [port]     then open http://localhost:8123

Python alone, nothing to install. Better than python -m http.server for this game in three ways: a connection stays open for the next file (the game
is about 150 small files at once), a burst of connections waits its turn instead of being refused, and .js is always sent as JavaScript, whatever this
Windows says. python -m http.server goes on working too."""
import os
import socket
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer


class Files(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"  # the connection stays open
    timeout = 30  # s a quiet connection is kept
    wbufsize = 65536  # the head and the file leave together (apart, each file on an open connection waits 40 ms)
    disable_nagle_algorithm = True
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json",
                      ".css": "text/css", ".wasm": "application/wasm", ".glb": "model/gltf-binary", ".webp": "image/webp"}

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")  # after a git pull the new files are taken, the unchanged ones are not sent again
        super().end_headers()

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
