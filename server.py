import http.server
import socketserver
import os
import sys

PORT = 8004
DIRECTORY = os.path.join(os.path.dirname(os.path.abspath(__file__)), "website")

class CustomHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=DIRECTORY, **kwargs)

    def do_GET(self):
        clean_path = self.path.split('?')[0].split('#')[0].rstrip('/')
        if clean_path:
            target_file = os.path.join(DIRECTORY, clean_path.lstrip('/') + ".html")
            if os.path.isfile(target_file):
                query = self.path[len(clean_path):]
                self.path = clean_path + ".html" + query
        return super().do_GET()

if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else PORT
    print("=" * 60, flush=True)
    print(f"Computer Science Practice Website Local Server", flush=True)
    print(f"Directory: {DIRECTORY}", flush=True)
    print(f"URL:       http://localhost:{port}", flush=True)
    print("=" * 60, flush=True)
    try:
        with socketserver.TCPServer(("0.0.0.0", port), CustomHandler) as httpd:
            httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nServer stopped.", flush=True)
    except Exception as e:
        print(f"Server error: {e}", file=sys.stderr, flush=True)
