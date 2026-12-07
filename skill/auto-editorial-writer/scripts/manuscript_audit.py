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

MODE5_WATERMARKS = [
    (r"피식\s*웃", "피식 웃었다"),
    (r"씁쓸한\s*미소", "씁쓸한 미소"),
    (r"입꼬리가\s*(?:미세하게|살짝|삐딱하게)?\s*(?:올라갔|말려|비틀)", "입꼬리가 올라갔다/말렸다"),
    (r"눈빛이\s*(?:흔들렸|차갑게\s*식었|깊어졌)", "눈빛이 흔들렸다/식었다"),
    (r"서늘한\s*살기", "서늘한 살기"),
    (r"믿을\s*수\s*없다는\s*듯\s*눈을\s*크게", "믿을 수 없다는 듯 눈을 크게"),
    (r"순간,\s*정적이\s*흘렀", "순간, 정적이 흘렀다"),
    (r"차가운\s*공기가\s*감돌", "차가운 공기가 감돌았다"),
    (r"심장이\s*(?:쿵|격렬하게|미친\s*듯이)", "심장이 쿵/격렬하게"),
    (r"가느다란\s*한숨", "가느다란 한숨"),
    (r"전율이\s*등줄기", "전율이 등줄기를"),
    (r"상황은\s*걷잡을\s*수\s*없이", "상황은 걷잡을 수 없이"),
    (r"오존\s*냄새", "오존 냄새"),
    (r"시간이\s*멈춘\s*듯", "시간이 멈춘 듯"),
]

MODE5_REPORTESE = [
    (r"중요한\s*것은", "소설 내 보고서식 구문('중요한 것은') → 장면·감각 묘사로 대체"),
    (r"문제는\s+.+?(?:다는\s*데|다는\s*점)", "소설 내 보고서식 구문('문제는 ~다는 점/데') → 행동·사건으로 대체"),
    (r"아무런\s*영향도\s*주지\s*못했다", "행동 대신 요약 해설('아무런 영향도 주지 못했다')"),
    (r"그것은\s*단순한", "AI식 요약 도입('그것은 단순한 ~')"),
    (r"되어지|보여지|만들어지|되어졌|보여졌|만들어졌", "이중 피동('~되어지다/보여지다/만들어지다') → 단일 피동이나 능동으로"),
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
    text = re.sub(r'"[^"]*"', "", text)
    text = re.sub(r"“[^”]*”", "", text)
    text = re.sub(r"「[^」]*」", "", text)
    return text


def audit_text(text: str, mode: int, style: str = "", kind: str = "") -> list[tuple[str, str]]:
    findings: list[tuple[str, str]] = []
    sentences = split_sentences(text)
    paragraphs = [p.strip() for p in re.split(r"\n\s*\n", text.strip()) if len(p.strip()) >= 10]
    unquoted = strip_quotes(text)
    unq_body = re.sub(r"^\s*[^\n.?!。」』\"”']{1,60}\n\s*\n", "", unquoted) if mode == 5 else unquoted
    unq_sentences = split_sentences(unq_body)

    # 웹사이트 검증 설정 유지: 응답이 잘려 문장 중간에서 끝난 원고는 FAIL (assets/audit.js 와 동일)
    # Mode 3: 본문만 본다 ('---' 뒤 헤드라인·부제, [대회 개요]/[모집 요강] 박스 제외)
    end_text = text
    if mode == 3:
        end_text = re.split(r"\n\s*-{3,}\s*(?:\n|$)", text)[0]
        end_text = re.split(r"\n\s*\[(?:대회 개요|모집 요강)\]", end_text)[0]
    stripped = end_text.strip()
    if len(stripped) > 20 and not re.search(r"[.?!。」』\"”')\]>…\d]$", stripped):
        findings.append(("FAIL", "원고가 문장 중간에서 끝났습니다(응답이 잘렸을 수 있음)."))

    if mode in (1, 2):
        if POLITE_ENDINGS.search(unquoted):
            findings.append(("FAIL", "Lee.cord 규칙 위반: 인용문 밖에 존댓말 종결어미가 포함되어 있습니다(한다체 전용)."))
        if EMOJI_RE.search(text):
            findings.append(("FAIL", "Lee.cord 규칙 위반: 본문에 이모지가 포함되어 있습니다."))
        if "!" in unquoted:
            findings.append(("WARN", "Lee.cord 규칙 위반: 인용문 밖에 느낌표(!)가 포함되어 있습니다."))

    cliche_target = unquoted if mode == 5 else text
    for pattern, msg in COMMON_CLICHES:
        if re.search(pattern, cliche_target):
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

    if mode == 3:
        slots = len(re.findall(r"\[(확인 필요|감독 코멘트 보완 필요|지도자 코멘트|직접 인용문|접수 링크)[^\]]*\]", text))
        if slots:
            findings.append(("INFO", f"채워야 할 확인 슬롯 {slots}곳이 있습니다."))
        kind_str = str(kind or "")
        if re.match(r"6\.", kind_str):
            need = [("모집 대상", r"모집\s*대상|대상\s*[:：]"), ("테스트 일정", r"일정|일시"), ("장소", r"장소"), ("접수·문의", r"접수|문의|신청")]
            miss = [n for n, pat in need if not re.search(pat, text)]
            if miss:
                findings.append(("WARN", f"모집 요강 박스에 빠진 항목: {', '.join(miss)}"))
        if re.match(r"5\.", kind_str) and not re.search(r"대회\s*개요", text):
            findings.append(("WARN", "대회 개요 정리 박스가 보이지 않습니다."))

    if mode == 5:
        style_str = str(style or "")
        # 1. 마크다운·이모지·메타 라벨 오염
        if re.search(r"(^|\n)#{1,6}\s+", text):
            findings.append(("FAIL", "마크다운 소제목(#)이 있습니다. 소설 원고는 순수 산문으로 작성합니다."))
        if "**" in text:
            findings.append(("FAIL", "볼드(**) 강조가 있습니다."))
        if re.search(r"(^|\n)\s*[-•]\s+|(^|\n)\s*\*\s+(?!\*)", text):
            findings.append(("FAIL", "글머리표 목록이 있습니다."))
        if EMOJI_RE.search(text):
            findings.append(("FAIL", "이모지가 들어 있습니다."))
        if re.search(r"(^|\n)\s*(?:작가의\s*말|등장인물|줄거리\s*요약|시놉시스)\s*[:：]", text):
            findings.append(("FAIL", "본문 외 AI 메타 라벨(작가의 말/등장인물/줄거리 요약/시놉시스)이 포함되어 있습니다."))

        # 2. AI 소설 S1 워터마크 상투어
        wm_kinds = 0
        wm_total = 0
        wm_found = []
        for pattern, label in MODE5_WATERMARKS:
            hits = re.findall(pattern, unquoted)
            if hits:
                wm_kinds += 1
                wm_total += len(hits)
                wm_found.append(f"{label}({len(hits)})")
        if wm_kinds >= 3 or wm_total >= 4:
            findings.append((
                "FAIL",
                f"AI 소설 워터마크 상투어가 다수 감지되었습니다 ({wm_kinds}종 · 총 {wm_total}회: {', '.join(wm_found[:5])}).",
            ))
        elif wm_total >= 1:
            findings.append((
                "WARN",
                f"AI 소설 워터마크 표현 감지 ({', '.join(wm_found)}) → 구체적 신체 반응·행동으로 교체 권장.",
            ))

        # 3. 소설 보고서체·번역투
        for pattern, msg in MODE5_REPORTESE:
            if re.search(pattern, unquoted):
                findings.append(("WARN", msg))
        helpless = len(re.findall(r"하지\s*않을\s*수\s*없었다|할\s*수밖에\s*없었다", unquoted))
        if helpless >= 2:
            findings.append(("WARN", f"번역투 당위 표현('~하지 않을 수 없었다/~할 수밖에 없었다')이 {helpless}회 쓰였습니다."))

        # 4. 영미식 대사-지문 붙임
        inline_tag = len(re.findall(
            r'["”」]\s+[가-힣]{1,12}(?:이|가|은|는)?\s*(?:말했다|물었다|소리쳤다|중얼거렸다|속삭였다|대답했다|웃었다)',
            text,
        ))
        if inline_tag >= 2:
            findings.append(("WARN", f"영미식 대사-지문 붙임이 {inline_tag}회 있습니다. 한국 소설 문법에 맞게 대사와 지문을 줄바꿈으로 분리하세요."))

        # 5. 연결어미 뒤 기계적 쉼표·과다 쉼표
        conn_comma = len(re.findall(r"[가-힣](?:고|며|지만|는데|면서),\s", unquoted))
        if conn_comma >= 3:
            findings.append(("WARN", f"연결어미 뒤 기계적 쉼표('-고,/-며,/-지만,')가 {conn_comma}회 쓰였습니다."))
        if unq_sentences:
            c_ratio = sum(1 for s in unq_sentences if "," in s) / len(unq_sentences)
            c_limit = 0.55 if "고전" in style_str else 0.45
            if c_ratio > c_limit:
                findings.append(("WARN", f"지문 쉼표 포함 문장 비율 {round(c_ratio * 100)}% (권장 {round(c_limit * 100)}% 이하)."))

        # 6. 지문 문두 접속사 과다
        if unq_sentences:
            conn_cnt = sum(1 for s in unq_sentences if CONNECTOR_START_RE.match(s))
            if conn_cnt >= 3:
                findings.append(("WARN", f"지문 문두 논리 접속사가 {conn_cnt}회 쓰였습니다 (2회 이하 권장)."))

        # 7. 지문 리듬 단조로움
        if unq_sentences:
            lens = [len(s) for s in unq_sentences]
            if len(lens) >= 8:
                sd = statistics.pstdev(lens)
                if sd < 12.0:
                    findings.append(("WARN", f"지문 문장 길이 표준편차가 낮습니다 ({sd:.1f}자, 권장 12자 이상)."))
            short_run = 4 if ("라이트노벨" in style_str or "하드보일드" in style_str) else 3
            for i in range(len(lens) - short_run + 1):
                if all(x <= 25 for x in lens[i:i + short_run]):
                    findings.append(("WARN", f"25자 이하 짧은 지문이 {short_run}회 이상 연속되었습니다 (단조로운 단문 리듬 주의)."))
                    break

        # 8. 에세이 성찰 부사 과밀 및 AI 예고편 결말
        adv_count = len(re.findall(r"(?:어쩌면|비로소|천천히|조용히|문득)", unquoted))
        if adv_count >= 3 and (adv_count * 1000 / max(len(unquoted), 1)) >= 4:
            findings.append(("WARN", f"에세이형 성찰·감정 부사(어쩌면/비로소/천천히/조용히/문득) 밀도가 높습니다 ({adv_count}회)."))
        if sentences:
            last_sent = sentences[-1]
            if re.search(r"(?:모든\s*것의\s*시작이었다|아직\s*알지\s*못했다|이제\s*막\s*시작되었을\s*뿐)", last_sent):
                findings.append(("WARN", "결말이 AI 예고편 상투어('모든 것의 시작이었다/아직 알지 못했다')로 끝납니다."))

        # 9. 스타일별 특화 점검
        if "라이트노벨" in style_str:
            brick = [p for p in paragraphs if not re.match(r'^["“「]', p) and len(p) > 260]
            if brick:
                findings.append(("WARN", f"라이트노벨·웹소설 스타일에 260자 넘는 장문 지문 블록이 {len(brick)}곳 있습니다 (1~3줄 호흡 권장)."))
            dlg_count = len(re.findall(r'["“「][^"”」\n]{1,300}["”」]', text))
            if dlg_count < 2:
                findings.append(("WARN", "라이트노벨·웹소설 스타일에 대화문이 2회 미만입니다."))
        if "순문학" in style_str or "하드보일드" in style_str:
            bang = unquoted.count("!")
            if bang >= 2:
                tag = "순문학" if "순문학" in style_str else "하드보일드"
                findings.append(("WARN", f"{tag} 지문(대사 밖)에 느낌표(!)가 {bang}회 쓰였습니다."))

    end_check_sents = unq_sentences if mode == 5 else sentences
    endings = []
    for s in end_check_sents:
        m = re.search(r"([가-힣]{2,3})[.?!]$", s.strip())
        endings.append(m.group(1) if m else "")
    for i in range(len(endings) - 2):
        if endings[i] and endings[i] == endings[i + 1] == endings[i + 2]:
            findings.append(("WARN", f"같은 종결어미('{endings[i]}')가 3문장 이상 연속 반복되었습니다."))
            break

    return findings


def main() -> int:
    parser = argparse.ArgumentParser(description="Audit Korean manuscript for v5 forensic anti-AI & Lee.cord rules.")
    parser.add_argument("--mode", type=int, choices=[1, 2, 3, 4, 5], default=1)
    parser.add_argument("--style", default="", help="Optional Mode 5 writing style label")
    parser.add_argument("--kind", default="", help="Optional Mode 3 article type label (e.g. '6. 선수모집 · 공개테스트')")
    parser.add_argument("file", help="Path to draft text/markdown file")
    args = parser.parse_args()

    path = Path(args.file)
    if not path.exists():
        print(f"[ERROR] File not found: {path}")
        return 1

    text = path.read_text(encoding="utf-8", errors="ignore")
    findings = audit_text(text, args.mode, style=args.style, kind=args.kind)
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
