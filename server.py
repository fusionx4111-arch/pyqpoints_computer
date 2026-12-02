import os
import sys
import subprocess
from pathlib import Path

PORT = 8004
LOGIN_APP = Path(__file__).resolve().parent / "login-system"

if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else PORT
    print("=" * 60, flush=True)
    print("FusionX Computer Science authenticated development server", flush=True)
    print(f"App: {LOGIN_APP}", flush=True)
    print(f"URL: http://localhost:{port}", flush=True)
    print("=" * 60, flush=True)
    try:
        command = ["npm", "run", "dev", "--", "--hostname", "127.0.0.1", "--port", str(port)]
        if os.name == "nt":
            command = [os.environ.get("COMSPEC", "cmd.exe"), "/c", "npm.cmd"] + command[1:]
        result = subprocess.run(command, cwd=LOGIN_APP, check=False)
        sys.exit(result.returncode)
    except KeyboardInterrupt:
        print("\nServer stopped.", flush=True)
    except FileNotFoundError:
        print("Node.js and npm are required. Install dependencies in 'login-system' first.", file=sys.stderr)
        sys.exit(1)
