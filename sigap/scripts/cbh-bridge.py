#!/usr/bin/env python3
"""
cbh-bridge.py — thin bridge that lets LINMAS call Claude-BugHunter's deterministic
SPA recon (engine/recon.py) and receive machine-readable JSON.

Usage:
    python cbh-bridge.py <target-url> [out.json]

Environment:
    CBH_REPO   path to the Claude-BugHunter clone (defaults to the parent of the app directory)

The bridge imports recon.py from the clone, runs spa_recon() with logging silenced,
and writes {items, out_of_scope, count} to the output file (or stdout).
Exit codes: 0 ok, 2 bad usage, 3 import/dependency failure, 4 recon error.
"""
import json
import os
import sys
from urllib.parse import urlparse


def fail(code: int, message: str) -> int:
    payload = json.dumps({"error": message})
    if len(sys.argv) > 2:
        try:
            with open(sys.argv[2], "w", encoding="utf-8") as fh:
                fh.write(payload)
        except OSError:
            pass
    print(payload)
    return code


def main() -> int:
    if len(sys.argv) < 2 or not sys.argv[1].strip():
        return fail(2, "usage: cbh-bridge.py <target-url> [out.json]")

    url = sys.argv[1].strip()
    parsed = urlparse(url)
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        return fail(2, f"URL tidak valid: {url}")

    script_dir = os.path.dirname(os.path.abspath(__file__))
    app_root = os.path.dirname(script_dir)
    repo = os.environ.get("CBH_REPO") or os.path.dirname(app_root)
    engine_dir = os.path.join(repo, "engine")
    if not os.path.isfile(os.path.join(engine_dir, "recon.py")):
        return fail(3, f"engine/recon.py tidak ditemukan di {engine_dir}")

    sys.path.insert(0, engine_dir)
    try:
        import recon  # noqa: E402
        from scope import Scope  # noqa: E402
    except Exception as exc:  # pragma: no cover - environment dependent
        return fail(3, f"gagal mengimpor engine Claude-BugHunter: {exc}")

    host = parsed.hostname
    try:
        scope = Scope(in_scope=[host, "*." + host], seeds=[url], name="linmas-scan")
        items, out_of_scope = recon.spa_recon(scope, log=lambda *a, **k: None)
    except Exception as exc:  # pragma: no cover - network dependent
        return fail(4, f"recon gagal: {exc}")

    cleaned = []
    for item in items or []:
        if not isinstance(item, dict):
            continue
        try:
            vuln_class = item.get("vuln_class") or recon.classify(item)
        except Exception:
            vuln_class = item.get("vuln_class") or "unknown"
        cleaned.append(
            {
                "url": item.get("url"),
                "param": item.get("param") or "",
                "method": item.get("method") or "GET",
                "vuln_class": vuln_class,
                "source": item.get("source") or "",
                "note": item.get("note") or "",
                "evidence": item.get("evidence") or "",
            }
        )

    payload = json.dumps(
        {
            "items": cleaned,
            "out_of_scope": list(out_of_scope or [])[:50],
            "count": len(cleaned),
            "repo": repo,
        }
    )

    if len(sys.argv) > 2:
        with open(sys.argv[2], "w", encoding="utf-8") as fh:
            fh.write(payload)
        print(payload)
    else:
        print(payload)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())