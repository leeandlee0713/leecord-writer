#!/usr/bin/env python3
"""Deterministic Korean anti-AI & Lee.cord style auditor for auto-editorial-writer."""

import argparse
import re
import sys
from pathlib import Path

MODE1_TRANSLATIONESE = [
    (r"을\s*통해|를\s*통해", "번역투 '~를 통해' 발견 -> '~로/에서' 또는 직접 동사 연결 권장"),
    (r"에\s*있어서", "번역투 '~에 있어서' 발견 -> '~에서' 또는 삭제 권장"),
    (r"로\s*기능하|역할을\s*수행", "Mode 1 번역투 '~로 기능하다/역할을 수행하다' 발견 -> '~구실을 하다/~이다' 권장"),
    (r"되어지|보여지|만들어지", "이중 피동 표현 발견 -> 간결한 단일 피동/능동 전환 권장"),
]

COMMON_CLICHES = [
    (r"단순한\s+.+?(?:이|가)\s*아니라", "AI 특유 부정 대구('단순한 A가 아니라 B') 발견"),
    (r"오늘날\s+현대\s*사회에서|급변하는\s+시대에", "교과서식 AI 서론 클리셰 발견"),
    (r"결론적으로|요약하자면|시사하는\s*바가\s*크다|앞으로의\s*행보가\s*기대된다", "AI 상투적 결론 클리셰 발견"),
]

POLITE_ENDINGS = re.compile(r"(?:해요|예요|이에요|습니다|ㅂ니다|군요|네요|까요)[.?!]?(?:\s|$)")
EMOJI_RE = re.compile(r"[\U0001F300-\U0001FAFF\u2600-\u27BF]")


def split_sentences(text: str) -> list[str]:
    clean = re.sub(r"\s+", " ", text).strip()
    parts = re.split(r"(?<=[.?!])\s+", clean)
    return [p for p in parts if len(p.strip()) >= 5]


def strip_quotes(text: str) -> str:
    return re.sub(r'"[^"]*"', "", text)


def audit_text(text: str, mode: int) -> list[tuple[str, str]]:
    findings: list[tuple[str, str]] = []
    sentences = split_sentences(text)
    unquoted = strip_quotes(text)

    stripped = text.strip()
    if len(stripped) > 20 and not re.search(r"[.?!。」』\"”')\]>…\d]$", stripped):
        findings.append(("FAIL", "원고가 문장 중간에서 끝났습니다(응답이 잘렸을 수 있음)."))

    if mode in (1, 2):
        if POLITE_ENDINGS.search(unquoted):
            findings.append(("FAIL", "Lee.cord 규칙 위반: 인용문 밖에 존댓말 종결어미가 포함되어 있습니다(한다체 전용)."))
        if EMOJI_RE.search(text):
            findings.append(("FAIL", "Lee.cord 규칙 위반: 본문에 이모지가 포함되어 있습니다."))
        if "!" in unquoted:
            findings.append(("WARN", "Lee.cord 규칙 위반: 인용문 밖에 느낌표(!)가 포함되어 있습니다."))

    for pattern, msg in COMMON_CLICHES:
        if re.search(pattern, text):
            findings.append(("FAIL", msg))

    if mode == 1:
        if sentences:
            comma_sentences = sum(1 for s in sentences if "," in s)
            ratio = comma_sentences / len(sentences)
            if ratio > 0.35:
                findings.append(("WARN", f"Mode 1 쉼표 포함 문장 비율이 높습니다 ({ratio:.0%}, 권장 35% 이하)."))
        for pattern, msg in MODE1_TRANSLATIONESE:
            if re.search(pattern, text):
                findings.append(("WARN", msg))
        if re.search(r"(^|\n)#{1,6}\s+", text):
            findings.append(("FAIL", "Mode 1(차병직xLee.cord) 본문에 마크다운 소제목(#)이 포함되어 있습니다."))
        if "**" in text:
            findings.append(("FAIL", "Mode 1(차병직xLee.cord) 본문에 볼드(**) 강조가 포함되어 있습니다."))
        if "—" in text:
            findings.append(("WARN", "Mode 1 본문에 줄표(—)가 포함되어 있습니다."))
        if re.search(r"(^|\n)\s*[-*]\s+", text):
            findings.append(("FAIL", "Mode 1 본문에 글머리표 목록이 포함되어 있습니다."))

    if mode == 2:
        if "평점" not in text:
            findings.append(("WARN", "Mode 2(이동진xLee.cord) 말미에 '평점 / x / 5' 블록이 누락되었습니다."))
        if "<" not in text or ">" not in text:
            findings.append(("WARN", "Mode 2 본문에 Lee.cord식 작품명 표기(<작품명>)가 감지되지 않았습니다."))
        if not re.search(r"'[^']{1,20}'", text):
            findings.append(("WARN", "Mode 2 본문에 Lee.cord식 핵심 개념 작은따옴표 강조가 감지되지 않았습니다."))
        if not ("물론" in text and ("그러나" in text or "하지만" in text)):
            findings.append(("WARN", "Lee.cord식 양보·전환 구조('물론 ~ 그러나/하지만')가 감지되지 않았습니다."))

    endings = []
    for s in sentences:
        m = re.search(r"([가-힣]{2,3})[.?!]$", s.strip())
        endings.append(m.group(1) if m else "")
    for i in range(len(endings) - 2):
        if endings[i] and endings[i] == endings[i + 1] == endings[i + 2]:
            findings.append(("WARN", f"동일 종결어미('{endings[i]}')가 3문장 이상 연속 반복되었습니다."))
            break

    return findings


def main() -> int:
    parser = argparse.ArgumentParser(description="Audit Korean manuscript for AI & Lee.cord rules.")
    parser.add_argument("--mode", type=int, choices=[1, 2, 3, 4], default=1)
    parser.add_argument("file", help="Path to draft text/markdown file")
    args = parser.parse_args()

    path = Path(args.file)
    if not path.exists():
        print(f"[ERROR] File not found: {path}")
        return 1

    text = path.read_text(encoding="utf-8", errors="ignore")
    findings = audit_text(text, args.mode)
    print(f"=== Manuscript Audit (Mode {args.mode}): {path.name} ({len(text)} chars) ===")
    if not findings:
        print("[PASS] No major AI-prose or Lee.cord style violations detected.")
        return 0

    exit_code = 0
    for level, msg in findings:
        print(f"[{level}] {msg}")
        if level == "FAIL":
            exit_code = 1
    return exit_code


if __name__ == "__main__":
    sys.exit(main())
