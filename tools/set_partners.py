#!/usr/bin/env python3
"""Point the inn at a partner site's real address, and keep every file in step.

The site is built for three addresses on one machine: the inn on 127.0.0.1:8080, the
lane taxi on localhost:8081, the bath house on [::1]:8082. Hosting means three HTTPS
origins instead, and the inn names each partner in three places that must agree:

* `komichi_ryokan.hocon`, the source: the partner's network URL in the calling agent's
  `tools`, and its label in `link_labels`;
* `komichi_ryokan.network.json`, the file the browser loads, generated from the `.hocon`;
* `agent-manifest.json`, whose `allowed_peers` lists each partner's origin; the closed
  peer policy refuses every origin that is not there.

This script rewrites all three together, so a half-finished edit cannot leave the site
calling an origin its own manifest refuses. It reads the partner addresses it is
replacing from the files themselves, so it can be run more than once.

Usage
    python3 tools/set_partners.py --taxi https://taxi.example --bath https://bath.example
    python3 tools/set_partners.py --taxi https://taxi.example/komichi_taxi \\
                                  --bath https://bath.example/komichi_onsen --build

`--taxi` and `--bath` take either an origin or the partner's full network URL; a bare
origin gets that partner's network name appended. With `--build`, the script runs the
skill's `build_network.mjs` afterwards when Node 22 or newer is on PATH, which is the
only way to regenerate the discovery files exactly as the reference tooling would.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
from urllib.parse import urlsplit

#: Where the inn's files live, relative to this script.
INN = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "inn")

#: The network name each partner publishes, appended to a bare origin.
NETWORKS = {"taxi": "komichi_taxi", "bath": "komichi_onsen"}


def network_url(value: str, kind: str) -> str:
    """Return the partner's network URL, adding the network name to a bare origin."""
    parts = urlsplit(value)
    if not parts.scheme or not parts.netloc:
        raise SystemExit("Not an http(s) URL: %s" % value)
    if parts.scheme not in ("http", "https"):
        raise SystemExit("Only http and https are supported: %s" % value)
    path = parts.path.rstrip("/")
    if not path:
        path = "/" + NETWORKS[kind]
    return "%s://%s%s" % (parts.scheme, parts.netloc, path)


def origin_of(value: str) -> str:
    """The origin of a URL, without a trailing slash."""
    parts = urlsplit(value)
    return "%s://%s" % (parts.scheme, parts.netloc)


def current_partners(manifest: dict) -> list[str]:
    """The partner network URLs the manifest's peer policy already allows, by origin."""
    return list(manifest.get("allowed_peers") or [])


def replace_everywhere(text: str, pairs: list[tuple[str, str]]) -> str:
    """Replace each old string with its new one, longest first so origins do not eat URLs."""
    for old, new in sorted(pairs, key=lambda pair: len(pair[0]), reverse=True):
        text = text.replace(old, new)
    return text


def rewrite_json(path: str, pairs: list[tuple[str, str]]) -> bool:
    """Rewrite the strings inside a JSON file, keeping its two-space layout."""
    with open(path, encoding="utf-8") as handle:
        original = handle.read()
    updated = replace_everywhere(original, pairs)
    if updated == original:
        return False
    json.loads(updated)  # Fail loudly rather than leave a broken file behind.
    with open(path, "w", encoding="utf-8") as handle:
        handle.write(updated)
    return True


def rewrite_text(path: str, pairs: list[tuple[str, str]]) -> bool:
    """Rewrite the URLs inside a text file, such as the `.hocon` source."""
    with open(path, encoding="utf-8") as handle:
        original = handle.read()
    updated = replace_everywhere(original, pairs)
    if updated == original:
        return False
    with open(path, "w", encoding="utf-8") as handle:
        handle.write(updated)
    return True


def main(argv: list[str]) -> int:
    """Parse the arguments and rewrite the inn's partner addresses."""
    parser = argparse.ArgumentParser(description="Point the inn at live partner sites.")
    parser.add_argument("--taxi", help="The lane taxi's origin or network URL.")
    parser.add_argument("--bath", help="The bath house's origin or network URL.")
    parser.add_argument("--inn", help="The inn's origin, written into the two partners' pages.")
    parser.add_argument("--build", action="store_true", help="Run the skill's build afterwards, when Node is on PATH.")
    args = parser.parse_args(argv)
    if not args.taxi and not args.bath and not args.inn:
        parser.print_usage()
        print("Give --taxi, --bath and/or --inn, for example --taxi https://taxi.example")
        return 2

    manifest_path = os.path.join(INN, "agent-manifest.json")
    hocon_path = os.path.join(INN, "komichi_ryokan.hocon")
    network_path = os.path.join(INN, "komichi_ryokan.network.json")
    with open(manifest_path, encoding="utf-8") as handle:
        manifest = json.load(handle)
    with open(hocon_path, encoding="utf-8") as handle:
        hocon = handle.read()

    # What the files currently say: the partner URLs in the hocon's tools list.
    current = {
        "taxi": sorted(set(re.findall(r"https?://[^\s\",]+/%s" % NETWORKS["taxi"], hocon))),
        "bath": sorted(set(re.findall(r"https?://[^\s\",]+/%s" % NETWORKS["bath"], hocon))),
    }
    pairs: list[tuple[str, str]] = []
    new_peers: list[str] = list(manifest.get("allowed_peers") or [])
    for kind, value in (("taxi", args.taxi), ("bath", args.bath)):
        if not value:
            continue
        target = network_url(value, kind)
        target_origin = origin_of(target)
        for old in current[kind]:
            pairs.append((old, target))
            old_origin = origin_of(old)
            if old_origin in new_peers:
                new_peers.remove(old_origin)
            # The page's own link to the neighbour is that neighbour's origin.
            pairs.append((old_origin, target_origin))
            print("  %-4s %s -> %s" % (kind, old, target))
        if target_origin not in new_peers:
            new_peers.append(target_origin)
        if not current[kind]:
            print("  %-4s (no existing %s URL in the hocon; added %s to allowed_peers)" % (kind, NETWORKS[kind], target_origin))

    if args.inn:
        parts = urlsplit(args.inn)
        if not parts.scheme or not parts.netloc:
            raise SystemExit("--inn needs an http(s) URL: %s" % args.inn)
        inn_origin = "%s://%s%s" % (parts.scheme, parts.netloc, parts.path.rstrip("/"))
        for site in (os.path.join("partners", "taxi", "index.html"), os.path.join("partners", "onsen", "index.html")):
            path = os.path.join(os.path.dirname(INN), site)
            if os.path.isfile(path):
                rewrite_text(path, [("http://127.0.0.1:8080", inn_origin)])
                print("  inn  %s -> %s in %s" % ("http://127.0.0.1:8080", inn_origin, site))

    changed = [name for name, path, writer in (
        ("komichi_ryokan.hocon", hocon_path, rewrite_text),
        ("komichi_ryokan.network.json", network_path, rewrite_json),
        ("index.html", os.path.join(INN, "index.html"), rewrite_text),
    ) if writer(path, pairs)]

    with open(manifest_path, encoding="utf-8") as handle:
        updated_manifest = json.load(handle)
    updated_manifest["allowed_peers"] = new_peers
    with open(manifest_path, "w", encoding="utf-8") as handle:
        json.dump(updated_manifest, handle, indent=2, ensure_ascii=False)
        handle.write("\n")
    changed.append("agent-manifest.json")

    print("Rewrote: %s" % ", ".join(changed))
    if "--build" in argv or args.build:
        node = shutil.which("node")
        if not node:
            print("Node is not on PATH, so the network file was edited in place. Rebuild with:")
            print("  node <agentic-web>/skills/agentify-website/scripts/build_network.mjs komichi_ryokan.hocon --manifest agent-manifest.json")
            return 0
        result = subprocess.run(
            [node, os.environ.get("BUILD_NETWORK", "build_network.mjs"), "komichi_ryokan.hocon", "--manifest", "agent-manifest.json"],
            cwd=INN,
            check=False,
        )
        return result.returncode
    print("Next: rebuild the network so the discovery files match (or rerun with --build):")
    print("  node <agentic-web>/skills/agentify-website/scripts/build_network.mjs komichi_ryokan.hocon --manifest agent-manifest.json")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
