"""Yerel geliştirme sunucusu.

    python tools/serve.py            -> http://127.0.0.1:5173  (sadece bu bilgisayar)
    python tools/serve.py --lan      -> aynı Wi-Fi'daki telefondan da açılır
    python tools/serve.py 8080       -> farklı port
"""
import os
import socket
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Handler(SimpleHTTPRequestHandler):
    # Windows kayıt defteri .js için yanlış MIME verebiliyor; ES modülleri bozulmasın.
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript",
        ".mjs": "text/javascript",
        ".css": "text/css",
        ".svg": "image/svg+xml",
        ".json": "application/json",
        ".webmanifest": "application/manifest+json",
    }

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


def lan_ip():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("10.255.255.255", 1))
        return s.getsockname()[0]
    except OSError:
        return "127.0.0.1"
    finally:
        s.close()


def main():
    args = [a for a in sys.argv[1:] if a != "--lan"]
    lan = "--lan" in sys.argv[1:]
    port = int(args[0]) if args else 5173
    host = "0.0.0.0" if lan else "127.0.0.1"
    server = ThreadingHTTPServer((host, port), partial(Handler, directory=ROOT))
    print(f"Bilgisayar: http://127.0.0.1:{port}")
    if lan:
        print(f"Telefon (aynı Wi-Fi): http://{lan_ip()}:{port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
