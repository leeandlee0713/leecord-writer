#!/usr/bin/env python3
"""Lightweight public Instagram metadata/image fetcher for CLI environments.

Uses only Python standard library so it works in Codex and Claude Code without extra installs.
Gracefully reports login-wall blocks so the agent falls back to screenshots/caption input.
"""

import html
import json
import re
import sys
import urllib.error
import urllib.request

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
    ),
    "Accept-Language": "ko-KR,ko;q=0.9,en-US;q=0.8,en;q=0.7",
}


def extract_meta(page_html: str) -> dict:
    def find_og(prop: str) -> str:
        m = re.search(
            rf'<meta[^>]+property=["\']og:{prop}["\'][^>]+content=["\']([^"\']+)["\']',
            page_html,
            re.IGNORECASE,
        )
        if not m:
            m = re.search(
                rf'<meta[^>]+content=["\']([^"\']+)["\'][^>]+property=["\']og:{prop}["\']',
                page_html,
                re.IGNORECASE,
            )
        return html.unescape(m.group(1)) if m else ""

    return {
        "title": find_og("title"),
        "description": find_og("description"),
        "image_url": find_og("image"),
        "url": find_og("url"),
    }


def main() -> int:
    if len(sys.argv) < 2:
        print("Usage: python3 fetch_instagram.py <instagram_post_url>")
        return 1

    url = sys.argv[1].strip()
    if "instagram.com" not in url:
        print(json.dumps({"status": "error", "reason": "Not an Instagram URL"}, ensure_ascii=False))
        return 1

    req = urllib.request.Request(url, headers=HEADERS)
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            body = resp.read().decode("utf-8", errors="ignore")
    except urllib.error.URLError as exc:
        print(
            json.dumps(
                {
                    "status": "blocked_or_offline",
                    "reason": str(exc),
                    "next_step": "Ask the user for post screenshots and caption text, or inspect via browser tool.",
                },
                ensure_ascii=False,
                indent=2,
            )
        )
        return 0

    meta = extract_meta(body)
    if not meta["description"] and not meta["image_url"]:
        print(
            json.dumps(
                {
                    "status": "login_wall",
                    "reason": "Instagram returned a login wall without public OpenGraph metadata.",
                    "next_step": "Ask the user to paste screenshots (all carousel slides) and caption text.",
                },
                ensure_ascii=False,
                indent=2,
            )
        )
        return 0

    print(json.dumps({"status": "ok", "metadata": meta}, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
