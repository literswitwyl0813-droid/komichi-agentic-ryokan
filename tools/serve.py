#!/usr/bin/env python3
"""Serve an agentic site for a local check, with the headers the Open Agentic Web needs.

The browser runtime, the site's own pages and the action bridge are ordinary static
files, so a static host is all any of this needs. What a static host must get right is
small and easy to miss:

* the public agent files (`agent-manifest.json`, `<network>.network.json`, `links.json`,
  `agent-mcp.json`, `.well-known/*`) must be readable from another origin, so other agent
  sites can fetch them: `Access-Control-Allow-Origin: *` on those files and only those;
* nothing may block framing, because a caller loads the site's `bridge/action-bridge.html`
  in a hidden frame;
* `runtime/sandbox-worker.js` is served with the Content-Security-Policy the runtime
  expects for its worker.

This script does exactly that and nothing else. It is the Python stand-in for the
skill's `serve_site.mjs`, for machines without Node.

Usage
    python3 tools/serve.py inn                       # one site on 127.0.0.1:8080
    python3 tools/serve.py inn --port 8080 --open-as localhost
    python3 tools/serve.py --lane                    # all three sites, ready for a demo

`--lane` starts the inn on 127.0.0.1:8080, the lane taxi on localhost:8081 and the bath
house on [::1]:8082. Three host names on purpose: the runtime keeps a visitor's key in a
cookie per host name on loopback, so two sites on one host name would share it.
"""

from __future__ import annotations

import argparse
import http.server
import os
import posixpath
import socket
import socketserver
import sys
import threading
import urllib.parse

#: The policy for the runtime's coded-tool worker.
WORKER_CSP = "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'"

#: The file suffixes a visitor's browser must know about.
CONTENT_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".mjs": "text/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".gif": "image/gif",
    ".webp": "image/webp",
    ".ico": "image/x-icon",
    ".txt": "text/plain; charset=utf-8",
    ".md": "text/markdown; charset=utf-8",
    ".woff2": "font/woff2",
    ".map": "application/json; charset=utf-8",
}

#: Names that other agent sites read, and that therefore need CORS.
PUBLIC_NAMES = {"agent-manifest.json", "links.json", "agent-mcp.json"}


def is_public(path: str) -> bool:
    """Say whether a request path is one of the site's public agent files."""
    name = posixpath.basename(path)
    if name in PUBLIC_NAMES or name.endswith(".network.json"):
        return True
    return path.startswith("/.well-known/")


class Handler(http.server.BaseHTTPRequestHandler):
    """Serves one folder, with the headers an agentic site needs."""

    #: The folder this handler serves.
    root: str = "."

    #: Set by the server factory.
    server_version = "KomichiStatic/1.0"

    def log_message(self, fmt: str, *args) -> None:  # noqa: D401 - quiet by default
        """Print one line per request, without headers or cookies."""
        sys.stderr.write("%s - %s\n" % (self.address_string(), fmt % args))

    def translate(self, path: str) -> str | None:
        """Turn a request path into a file path inside the root, or None.

        `..` never escapes the folder, and a directory serves its index.html.
        """
        clean = urllib.parse.unquote(urllib.parse.urlsplit(path).path)
        clean = posixpath.normpath(clean).lstrip("/")
        if clean.startswith(".."):
            return None
        full = os.path.join(self.root, clean)
        if os.path.isdir(full):
            full = os.path.join(full, "index.html")
        return full

    def do_OPTIONS(self) -> None:  # noqa: N802 - the http.server API
        """Answer a CORS preflight, which a partner's browser may send."""
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_HEAD(self) -> None:  # noqa: N802 - the http.server API
        """Answer a HEAD request as a GET without the body."""
        self.send_file(head_only=True)

    def do_GET(self) -> None:  # noqa: N802 - the http.server API
        """Serve one file."""
        self.send_file(head_only=False)

    def send_file(self, head_only: bool) -> None:
        """Send the requested file with the headers this site needs."""
        path = self.translate(self.path)
        if path is None or not os.path.isfile(path):
            body = b"Not found\n"
            self.send_response(404)
            self.send_header("Content-Type", "text/plain; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            if not head_only:
                self.wfile.write(body)
            return
        try:
            with open(path, "rb") as handle:
                content = handle.read()
        except OSError:
            self.send_response(500)
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        extension = os.path.splitext(path)[1].lower()
        self.send_response(200)
        self.send_header("Content-Type", CONTENT_TYPES.get(extension, "application/octet-stream"))
        self.send_header("Content-Length", str(len(content)))
        self.send_header("Cache-Control", "no-store")
        request_path = urllib.parse.urlsplit(self.path).path
        if is_public(request_path):
            self.send_header("Access-Control-Allow-Origin", "*")
        if request_path.endswith("runtime/sandbox-worker.js"):
            self.send_header("Content-Security-Policy", WORKER_CSP)
        # No X-Frame-Options and no frame-ancestors: bridge/action-bridge.html is loaded in
        # a hidden frame by every site that calls this one.
        self.end_headers()
        if not head_only:
            self.wfile.write(content)


class DuplexServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
    """A threaded HTTP server that can bind either IP family."""

    daemon_threads = True
    allow_reuse_address = True


class Duplex6Server(DuplexServer):
    """The same, on IPv6, for [::1]."""

    address_family = socket.AF_INET6


def serve(folder: str, host: str, port: int, open_as: str | None) -> DuplexServer:
    """Start one server in a thread and return it."""
    root = os.path.abspath(folder)
    if not os.path.isdir(root):
        raise SystemExit("No such folder: %s" % folder)

    class Bound(Handler):
        pass

    Bound.root = root
    server_class = Duplex6Server if ":" in host else DuplexServer
    server = server_class((host, port), Bound)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    shown = open_as or host
    if ":" in shown and not shown.startswith("["):
        shown = "[%s]" % shown
    print("  %-14s http://%s:%d/   (%s)" % (os.path.basename(root) or root, shown, port, root), flush=True)
    return server


def serve_lane(project: str) -> list[DuplexServer]:
    """Serve the three sites on three host names, as the manifest expects them.

    The bath house is published at `[::1]:8082`. A machine without an IPv6 loopback gets
    it on `127.0.0.2:8082` instead, which is a different origin too; the inn's manifest
    still names `[::1]:8082`, so the note printed here says how to try that call.
    """
    servers = [
        serve(os.path.join(project, "inn"), "127.0.0.1", 8080, "127.0.0.1"),
        serve(os.path.join(project, "partners", "taxi"), "127.0.0.1", 8081, "localhost"),
    ]
    fallback = False
    try:
        servers.append(serve(os.path.join(project, "partners", "onsen"), "::1", 8082, "::1"))
    except OSError:
        servers.append(serve(os.path.join(project, "partners", "onsen"), "127.0.0.2", 8082, "127.0.0.2"))
        fallback = True
    print("\nOpen the inn at http://127.0.0.1:8080/ and its front desk at http://127.0.0.1:8080/frontdesk.html", flush=True)
    print("The lane taxi is at http://localhost:8081/ and the bath house at http://%s:8082/" % ("127.0.0.2" if fallback else "[::1]"), flush=True)
    if fallback:
        print(
            "\nThis machine has no IPv6 loopback, so the bath house runs on 127.0.0.2 instead of [::1].\n"
            "The inn's published network names [::1]:8082 for it. To try that call here, run\n"
            "  python3 tools/set_partners.py --bath http://127.0.0.2:8082/komichi_onsen --build\n"
            "with BUILD_NETWORK set to the skill's build_network.mjs, then serve this again.",
            flush=True,
        )
    return servers


def main(argv: list[str]) -> int:
    """Parse the arguments and serve."""
    parser = argparse.ArgumentParser(description="Serve an agentic site locally, with CORS on its public files.")
    parser.add_argument("folder", nargs="?", help="The site folder to serve.")
    parser.add_argument("--host", default="127.0.0.1", help="The address to bind. Default 127.0.0.1.")
    parser.add_argument("--port", type=int, default=8080, help="The port. Default 8080.")
    parser.add_argument("--open-as", default=None, help="The host name to print, such as localhost.")
    parser.add_argument("--lane", action="store_true", help="Serve the inn, the taxi and the bath house together.")
    args = parser.parse_args(argv)

    here = os.path.dirname(os.path.abspath(__file__))
    project = os.path.dirname(here)
    if args.lane:
        print("Komichi lane, three agentic sites:", flush=True)
        servers = serve_lane(project)
        print("Stop with Ctrl+C.\n", flush=True)
    else:
        if not args.folder:
            parser.print_usage()
            print("Give a folder to serve, or --lane for all three sites.")
            return 2
        servers = [serve(args.folder, args.host, args.port, args.open_as)]
    try:
        threading.Event().wait()
    except KeyboardInterrupt:
        print("\nStopped.", flush=True)
    finally:
        for server in servers:
            server.shutdown()
            server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
