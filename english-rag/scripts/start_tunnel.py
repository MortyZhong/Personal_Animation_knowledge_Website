#!/usr/bin/env python3
"""Start a Cloudflare tunnel and configure the local website API URL."""

from __future__ import annotations

import argparse
import os
import re
import subprocess
import sys
import time
from pathlib import Path
from urllib.error import URLError
from urllib.parse import urlsplit, urlunsplit
from urllib.request import Request, urlopen


ENGLISH_RAG_DIR = Path(__file__).resolve().parent.parent
REPO_ROOT = ENGLISH_RAG_DIR.parent
COMPOSE_FILE = ENGLISH_RAG_DIR / "compose.yaml"
DOTENV_FILE = ENGLISH_RAG_DIR / ".env"
ENV_LOCAL = REPO_ROOT / ".env.local"
TUNNEL_URL_RE = re.compile(r"https://[a-z0-9-]+\.trycloudflare\.com")
TUNNEL_MODES = {
    "named": ("tunnel", "cloudflared"),
    "quick": ("quick-tunnel", "cloudflared-quick"),
}


def setting(name: str) -> str:
    """Get one setting from the process or Compose .env without displaying it."""
    process_value = os.environ.get(name, "").strip()
    if process_value:
        return process_value
    if not DOTENV_FILE.exists():
        return ""
    for line in DOTENV_FILE.read_text(encoding="utf-8").splitlines():
        entry = line.strip()
        if entry.startswith("export "):
            entry = entry[7:].lstrip()
        key, separator, value = entry.partition("=")
        if separator and key.strip() == name:
            value = value.strip()
            if len(value) >= 2 and value[0] in ("'", '"') and value[-1] == value[0]:
                return value[1:-1].strip()
            return value.split(" #", 1)[0].strip()
    return ""


def run_compose(mode: str, *args: str, capture: bool = False) -> subprocess.CompletedProcess[str]:
    profile, _ = TUNNEL_MODES[mode]
    cmd = [
        "docker", "compose", "-f", str(COMPOSE_FILE),
        "--profile", "review", "--profile", profile, *args,
    ]
    return subprocess.run(cmd, check=True, text=True, capture_output=capture)


def find_tunnel_url(timeout_seconds: int) -> str:
    deadline = time.monotonic() + timeout_seconds
    while time.monotonic() < deadline:
        proc = run_compose("quick", "logs", "--no-color", "--tail", "200", "cloudflared-quick", capture=True)
        matches = TUNNEL_URL_RE.findall(proc.stdout + "\n" + proc.stderr)
        if matches:
            return matches[-1]
        time.sleep(1.5)
    raise RuntimeError("Timed out waiting for cloudflared-quick to publish a trycloudflare.com URL")


def normalize_public_url(public_url: str) -> str:
    parsed = urlsplit(public_url.strip())
    if parsed.scheme not in ("http", "https") or not parsed.hostname or parsed.username or parsed.password:
        raise ValueError("Public URL must be an HTTP(S) URL with a hostname")
    if parsed.query or parsed.fragment:
        raise ValueError("Public URL must not contain a query or fragment")
    path = parsed.path.rstrip("/")
    if path.lower().endswith("/api"):
        path = path[:-4]
    return urlunsplit((parsed.scheme, parsed.netloc, path, "", ""))


def wait_for_public_health(base_url: str, timeout_seconds: int) -> None:
    health_url = f"{base_url}/api/health"
    deadline = time.monotonic() + timeout_seconds
    last_error = "no response"
    while time.monotonic() < deadline:
        try:
            req = Request(
                health_url,
                headers={"Accept": "application/json", "User-Agent": "english-rag-healthcheck/1.0"},
            )
            with urlopen(req, timeout=8) as resp:
                if resp.status == 200:
                    return
                last_error = f"HTTP {resp.status}"
        except (URLError, OSError) as exc:
            last_error = str(exc)
        time.sleep(2)
    raise RuntimeError(f"Public tunnel health check failed at {health_url}: {last_error}")


def update_env_local(api_url: str) -> None:
    lines: list[str] = []
    if ENV_LOCAL.exists():
        lines = [
            line for line in ENV_LOCAL.read_text(encoding="utf-8").splitlines()
            if not line.startswith("VITE_REVIEW_API_URL=")
        ]
    lines.append(f"VITE_REVIEW_API_URL={api_url}")
    ENV_LOCAL.write_text("\n".join(lines) + "\n", encoding="utf-8")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--mode", choices=("auto", "named", "quick"), default="auto",
        help="Tunnel mode; auto uses named when a token is configured, otherwise quick",
    )
    parser.add_argument(
        "--public-url", help="Named Tunnel public URL (overrides CLOUDFLARE_TUNNEL_URL)",
    )
    parser.add_argument(
        "--timeout", type=int, default=45,
        help="Seconds to wait for the Quick Tunnel URL and public health check",
    )
    parser.add_argument(
        "--skip-up", action="store_true",
        help="Use an already-running tunnel container without starting services",
    )
    args = parser.parse_args()

    token_is_set = bool(setting("CLOUDFLARE_TUNNEL_TOKEN"))
    mode = ("named" if token_is_set else "quick") if args.mode == "auto" else args.mode
    if mode == "named" and not args.skip_up and not token_is_set:
        raise RuntimeError("Named Tunnel requires CLOUDFLARE_TUNNEL_TOKEN in english-rag/.env or the process environment")

    _, service = TUNNEL_MODES[mode]
    if not args.skip_up:
        run_compose(mode, "up", "-d", "postgres", "review-api", service)

    if mode == "named":
        public_url = args.public_url or setting("CLOUDFLARE_TUNNEL_URL")
        if not public_url:
            print("Named Tunnel started. Pass --public-url https://api.example.com or set CLOUDFLARE_TUNNEL_URL in english-rag/.env to configure the website and check health.")
            return 0
        tunnel_base = normalize_public_url(public_url)
    else:
        tunnel_base = find_tunnel_url(args.timeout)

    api_url = f"{tunnel_base}/api"
    update_env_local(api_url)
    wait_for_public_health(tunnel_base, args.timeout)
    print(f"Cloudflare {mode.title()} Tunnel ready: {api_url}")
    print(f"Updated {ENV_LOCAL} with VITE_REVIEW_API_URL={api_url}")
    print("Restart `npm run dev` so Vite loads the new remote API URL (local /api proxy is disabled when set).")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:
        print(f"Tunnel setup failed: {exc}", file=sys.stderr)
        raise SystemExit(1)
