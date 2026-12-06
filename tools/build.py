#!/usr/bin/env python3
"""Lee.cord Writer 빌드 스크립트 (표준 라이브러리만 사용).

1. skill/auto-editorial-writer/ 의 SKILL.md 와 references/*.md 를 assets/skill-data.js 로 묶는다.
   → 스킬 문서를 고친 뒤에는 반드시 이 스크립트를 다시 실행한다.
2. index.html 에 CSS·JS 를 모두 넣은 단일 파일 dist/leecord-writer.html 을 만든다.
   → 파일 하나만 옮겨서 쓰거나 공유할 때 사용한다.

사용법:  python3 tools/build.py
"""

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SKILL_DIR = ROOT / "skill" / "auto-editorial-writer"


def build_skill_data() -> Path:
    data = {"SKILL.md": (SKILL_DIR / "SKILL.md").read_text(encoding="utf-8")}
    for md in sorted((SKILL_DIR / "references").glob("*.md")):
        data[f"references/{md.name}"] = md.read_text(encoding="utf-8")
    out = ROOT / "assets" / "skill-data.js"
    body = json.dumps(data, ensure_ascii=False, indent=1)
    out.write_text(
        "/* 자동 생성 파일 — 직접 고치지 말고 skill/ 폴더를 고친 뒤 tools/build.py 를 실행하세요. */\n"
        f"window.SKILL = {body};\n",
        encoding="utf-8",
    )
    return out


def build_single_file() -> Path:
    html = (ROOT / "index.html").read_text(encoding="utf-8")

    def inline_css(m: re.Match) -> str:
        css = (ROOT / m.group(1)).read_text(encoding="utf-8")
        return f"<style>\n{css}</style>"

    def inline_js(m: re.Match) -> str:
        js = (ROOT / m.group(1)).read_text(encoding="utf-8").replace("</script", "<\\/script")
        return f"<script>\n{js}</script>"

    html = re.sub(r'<link rel="stylesheet" href="(assets/[^"]+)">', inline_css, html)
    html = re.sub(r'<script src="(assets/[^"]+)"></script>', inline_js, html)
    out = ROOT / "dist" / "leecord-writer.html"
    out.parent.mkdir(exist_ok=True)
    out.write_text(html, encoding="utf-8")
    return out


if __name__ == "__main__":
    a = build_skill_data()
    b = build_single_file()
    print(f"[ok] {a.relative_to(ROOT)}  ({a.stat().st_size:,} bytes)")
    print(f"[ok] {b.relative_to(ROOT)}  ({b.stat().st_size:,} bytes)")
