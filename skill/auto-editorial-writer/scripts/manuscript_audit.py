#!/usr/bin/env python3
"""Deterministic Korean anti-AI v5 forensic auditor (GPT Killer + Opus 5.5 calibrated)."""

import argparse
import re
import statistics
import sys
from pathlib import Path

MODE1_TRANSLATIONESE = [
    (r"을\s*통해|를\s*통해", "번역투 '~를 통해' 발견 -> '~로/에서' 또는 직접 동사 연결 권장"),
    (r"에\s*있어서", "번역투 '~에 있어서' 발견 -> '~에서' 또는 삭제 권장"),
    (r"로\s*기능하|역할을\s*수행", "Mode 1 번역투 '~로 기능하다/역할을 수행하다' 발견 -> '~구실을 하다/~이다' 권장"),
    (r"되어지|보여지|만들어지", "이중 피동 표현 발견 -> 간결한 단일 피동/능동 전환 권장"),
]

HIGH_RISK_EDITORIAL_COLLOCATIONS = [
    r"근간을\s*흔들",
    r"취지를\s*무색",
    r"신뢰의\s*훼손|신뢰를\s*저해",
    r"훼손을\s*초래",
    r"갈등을\s*심화",
    r"심각한\s*우려를\s*자아",
    r"면밀히\s*살펴볼\s*필요",
    r"새로운\s*지평을\s*열",
    r"중대한\s*기로에\s*서",
    r"실제\s*사건들을\s*돌아보면",
    r"바다\s*건너\s*사정도\s*다르지\s*않다",
]

SOFTENING_HEDGES = [
    (r"에\s*가깝다", "미세 완충어('~에 가깝다') 감지 -> 직접 단정 권장"),
    (r"일\s*뿐이다|을\s*뿐이다|ㄹ\s*뿐이다", "미세 완충어('~뿐이다') 감지 -> 직설적 서술 권장"),
    (r"점은\s*분명하다|것은\s*분명하다", "미세 완충어('~분명하다') 감지 -> 삭제 또는 직접 주장 권장"),
    (r"동시에\s+.+?도\s*함께", "교과서식 양쪽 균형구('동시에 ~도 함께') 감지"),
]

RULE_OF_THREES_PATTERNS = [
    (r"[가-힣]+도\s+[가-힣]+도\s+[가-힣]+도", "3단 나열('A도 B도 C도') 감지 -> 1~2개로 축소 권장"),
    (r"[가-힣]+(?:과|와)\s+[가-힣\s]{1,12},\s*[가-힣\s]{2,15}(?:이|가|을|를|의|에|로)", "3항목 명사 나열('A와 B, C') 의심 -> 1~2개로 축소 권장"),
]

DEFENSIVE_HEDGING_PATTERNS = [
    (r"하자는\s*이야기가\s*아니다|하자는\s*뜻이\s*아니다|하자는\s*말이\s*아니다", "방어적 선제 해명 감지 -> 삭제 권장"),
    (r"까지\s*나무랄\s*수는\s*없다|을\s*부정하는\s*것은\s*아니다|를\s*부정하는\s*것은\s*아니다", "방어적 선제 해명 감지 -> 삭제 권장"),
    (r"그렇다고\s+.+?끝낼\s*일도\s*아니다|문제는\s*그다음이다", "교과서식 모범 토론 전환구 감지"),
]

APHORISM_PATTERNS = [
    (r"일\s*수는\s*있어도\s+.+?(?:은|는)\s*못\s*된다", "대구형 경구 감지"),
    (r"출발선과\s+.+?도착점은\s*다르다", "대구형 경구 감지"),
    (r"(?:은|는)\s*쉽다\.\s*.+?어려울\s*뿐이다", "대구형 경구 결말 감지"),
]

COMMON_CLICHES = [
    (r"단순한\s+.+?(?:이|가)\s*아니라", "AI 특유 부정 대구('단순한 A가 아니라 B') 발견"),
    (r"오늘날\s+현대\s*사회에서|급변하는\s+시대에|디지털\s*전환의\s*물결", "교과서식 AI 서론 클리셰 발견"),
    (r"결론적으로|요약하자면|시사하는\s*바가\s*크다|앞으로의\s*행보가\s*기대된다|귀추가\s*주목된다", "AI 상투적 결론 클리셰 발견"),
]

CONNECTOR_START_RE = re.compile(
    r"^(?:그러나|하지만|한편|반면|이처럼|결국|즉|또한|따라서|더불어|나아가)(?:\s|,)"
)
POLITE_ENDINGS = re.compile(r"(?:해요|예요|이에요|습니다|ㅂ니다|군요|네요|까요)[.?!]?(?:\s|$)")
EMOJI_RE = re.compile(r"[\U0001F300-\U0001FAFF\u2600-\u27BF]")


def split_sentences(text: str) -> list[str]:
    clean = re.sub(r"\s+", " ", text).strip()
    parts = re.split(r"(?<=[.?!])\s+", clean)
    return [p.strip() for p in parts if len(p.strip()) >= 3]


def strip_quotes(text: str) -> str:
    return re.sub(r'"[^"]*"', "", text)


def audit_text(text: str, mode: int) -> list[tuple[str, str]]:
    findings: list[tuple[str, str]] = []
    sentences = split_sentences(text)
    paragraphs = [p.strip() for p in re.split(r"\n\s*\n", text.strip()) if len(p.strip()) >= 10]
    unquoted = strip_quotes(text)

    # 웹사이트 검증 설정 유지: 응답이 잘려 문장 중간에서 끝난 원고는 FAIL (assets/audit.js 와 동일)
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
            if ratio > 0.30:
                findings.append(("WARN", f"Mode 1 v5 쉼표 포함 문장 비율이 높습니다 ({ratio:.0%}, 권장 30% 이하)."))

            lengths = [len(s) for s in sentences]
            if len(lengths) >= 6:
                stdev = statistics.pstdev(lengths)
                if stdev < 18.0:
                    findings.append(
                        ("WARN", f"문장 길이 표준편차가 낮습니다 ({stdev:.1f}자, 권장 18자 이상).")
                    )

            # Ban 3 consecutive short sentences (<= 25 chars)
            for i in range(len(lengths) - 2):
                if lengths[i] <= 25 and lengths[i + 1] <= 25 and lengths[i + 2] <= 25:
                    findings.append(
                        ("WARN", "25자 이하 짧은 문장이 3회 연속 이어졌습니다 (AI 리듬 조작 패턴).")
                    )
                    break

            conn_cnt = sum(1 for s in sentences if CONNECTOR_START_RE.match(s))
            if conn_cnt > 1:
                findings.append(("WARN", f"문두 논리 접속사가 {conn_cnt}회 사용되었습니다 (v5 기준 0~1회 이하 권장)."))

            last_sent = sentences[-1]
            if last_sent.endswith("?") or re.search(r"아닐까[.?!]?$", last_sent):
                findings.append(("WARN", "결말이 수사 의문문('~아닐까?')으로 끝납니다. 관찰형 평서문 마무리를 권장합니다."))

        # Check polished aphorisms inside parentheses
        for paren in re.findall(r"\(([^)]{20,})\)", text):
            if paren.strip().endswith("다"):
                findings.append(("WARN", f"괄호 안에 20자 이상 완성형 격언/일반론 감지: '({paren[:24]}...)' -> 짧은 혼잣말·보충으로 축소 권장"))

        if len(paragraphs) >= 3:
            p_lens = [len(p) for p in paragraphs]
            if min(p_lens) > 0 and (max(p_lens) / min(p_lens)) < 2.2:
                findings.append(
                    ("WARN", f"문단 비대칭 비율이 낮습니다 (최장 {max(p_lens)}자 / 최단 {min(p_lens)}자).")
                )

        if "물론" in text:
            findings.append(("WARN", "Mode 1 v5에서는 방어적 '물론 ~' 양보 구문 삭제를 권장합니다."))

        for pattern, msg in RULE_OF_THREES_PATTERNS:
            if re.search(pattern, text):
                findings.append(("WARN", msg))

        for pattern, msg in SOFTENING_HEDGES:
            if re.search(pattern, text):
                findings.append(("WARN", msg))

        for pattern, msg in DEFENSIVE_HEDGING_PATTERNS:
            if re.search(pattern, text):
                findings.append(("WARN", msg))

        for pattern, msg in APHORISM_PATTERNS:
            if re.search(pattern, text):
                findings.append(("WARN", msg))

        for pattern in HIGH_RISK_EDITORIAL_COLLOCATIONS:
            if re.search(pattern, text):
                findings.append(("WARN", f"고위험 AI 사설 연어/나열 전환구 감지('{pattern}')"))

        for pattern, msg in MODE1_TRANSLATIONESE:
            if re.search(pattern, text):
                findings.append(("WARN", msg))

        if re.search(r"(^|\n)#{1,6}\s+", text):
            findings.append(("FAIL", "Mode 1 본문에 마크다운 소제목(#)이 포함되어 있습니다."))
        if "**" in text:
            findings.append(("FAIL", "Mode 1 본문에 볼드(**) 강조가 포함되어 있습니다."))
        if "—" in text:
            findings.append(("WARN", "Mode 1 본문에 줄표(—)가 포함되어 있습니다."))
        if re.search(r"(^|\n)\s*[-*•]\s+", text):
            findings.append(("FAIL", "Mode 1 본문에 글머리표 목록이 포함되어 있습니다."))

    if mode == 2:
        if "평점" not in text:
            findings.append(("WARN", "Mode 2 말미에 '평점 / x / 5' 블록이 누락되었습니다."))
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
    parser = argparse.ArgumentParser(description="Audit Korean manuscript for v5 forensic anti-AI & Lee.cord rules.")
    parser.add_argument("--mode", type=int, choices=[1, 2, 3, 4], default=1)
    parser.add_argument("file", help="Path to draft text/markdown file")
    args = parser.parse_args()

    path = Path(args.file)
    if not path.exists():
        print(f"[ERROR] File not found: {path}")
        return 1

    text = path.read_text(encoding="utf-8", errors="ignore")
    findings = audit_text(text, args.mode)
    print(f"=== Manuscript Audit v5 (Mode {args.mode}): {path.name} ({len(text)} chars) ===")
    if not findings:
        print("[PASS] Passed v5 forensic anti-AI and Lee.cord rules.")
        return 0

    exit_code = 0
    for level, msg in findings:
        print(f"[{level}] {msg}")
        if level == "FAIL":
            exit_code = 1
    return exit_code


if __name__ == "__main__":
    sys.exit(main())
