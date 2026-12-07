# AGENTS.md — Lee.cord Writer

Codex 등 코딩 에이전트가 이 저장소를 고칠 때 따르는 규칙입니다.

## 무엇인가
`auto-editorial-writer` 스킬(5개 모드: Lee.cord 비문학 1~4 + 문학/소설 Mode 5)로 한국어 원고를 쓰는 개인용 정적 웹페이지입니다. 빌드 도구·프레임워크·npm이 없습니다. HTML, CSS, 바닐라 JS 파일 세 개가 전부입니다.

## 구조
```
index.html                 화면 뼈대 (헤더, 모드 탭, 입력 칸, 원고 칸, 설정·시리즈 창)
assets/style.css           디자인. 흑백만 사용하고 색은 :root 변수로만 관리
assets/sync.js             기기 간 실시간 클라우드 동기화 (GitHub 비공개 Gist + AES-GCM 암호화 · JSON 백업 · 30초 자동 받아오기)
assets/qr.js               자체 QR 생성기 (다른 기기 연결 링크를 휴대폰 카메라로 찍게 함, 외부 라이브러리 없음)
assets/film-search.js      03 영화평론: 위키백과/Wikidata 영화 메타데이터 자동 검색
assets/series.js           02 문학: 시리즈·챕터(1장, 2장…) 관리 및 6개 항목 자동 위키(개요) 생성
assets/app.js              모드 정의(MODES), 프롬프트 조립, API 호출, 보관함, 시리즈·동기화 연결
assets/audit.js            원고 점검기 v5 (scripts/manuscript_audit.py 를 옮긴 것)
assets/aikiller.js         00 AI킬러: AI 작성 글 판별 (특징 추출 + 모델 계산, Node에서도 require 가능)
assets/aikiller-model.js   AI킬러 학습 모델 (자동 생성, 직접 수정 금지)
assets/killer-ui.js        AI킬러 탭 화면 (결과, 문장별 하이라이트, .docx 읽기)
assets/skill-data.js       자동 생성 파일, 직접 수정 금지
skill/auto-editorial-writer/  스킬 원문 (SKILL.md, references/, scripts/)
tools/build.py             skill-data.js 생성 + dist/ 단일 HTML 생성
tools/train_aikiller.py    AI킬러 모델 학습·평가 → assets/aikiller-model.js (data/ 에 KatFish·Ghostbuster 필요)
dist/leecord-writer.html   CSS·JS를 모두 넣은 단일 파일 (자동 생성)
```

## 작업 규칙
1. 스킬 문서(`skill/…/*.md`)를 고치면 `python3 tools/build.py` 를 실행해 `assets/skill-data.js` 와 `dist/` 를 갱신한다.
2. 화면이나 기능을 고친 뒤에도 `python3 tools/build.py` 로 `dist/` 를 다시 만든다.
3. 점검 규칙을 바꿀 때는 `assets/audit.js` 와 `skill/…/scripts/manuscript_audit.py` 를 함께 고쳐 두 쪽의 결과가 같게 유지한다.
4. 모델 제공사·모델 목록은 `app.js` 의 `MODEL_OPTIONS` 와 `callModel` 에서 관리한다. Gemini는 유료 전용 모델이 403/429 등으로 막히면 `FREE_FALLBACK` 으로 한 번 재시도한다.
5. 탭(카테고리)은 `app.js` 의 `MODES`(id별 no·tab·kind·skill) 와 `ORDER`(표시 순서)로 관리한다. 현재 순서: 00 AI킬러(killer) · 01 시사논평(news, 스킬 Mode 1) · 02 문학(lit, 스킬 Mode 5) · 03 영화평론(film, Mode 2) · 04 기사(youth, Mode 3 · youth-football-desk 6대 유형, refs: mode3-youth-football-news.md + mode3-youth-football-corpus-6types.md) · 05 축구칼럼(column, 준비중) · 06 인스타 원고(insta, Mode 4).
   - kind: `writer` 원고 작성, `killer` AI 판별, `soon` 준비중(작성 버튼 비활성).
   - 준비중 탭에 기능을 붙일 때는 kind를 `writer`로 바꾸고 skill 번호·refs·range·fields를 채운 뒤, 스킬 references 파일과 SKILL.md 라우팅 표도 함께 추가한다.
   - `lit`(Mode 5)의 `refs`는 폼 입력값(`style`, `genre`)을 받아 선택된 레퍼런스 카드만 동적으로 조합하는 함수다(`buildSystem(v)`가 이를 지원). `leecord-voice.md`는 비문학 전용이므로 Mode 5에 넣지 않는다.
   - 화면 번호(no)와 스킬 Mode 번호(skill)는 다르다. 프롬프트·점검에는 skill 번호를 쓴다(`sm()`).
6. AI킬러의 특징 계산(`aikiller.js` 의 extract)을 바꾸면 반드시 `python3 tools/train_aikiller.py` 로 모델을 다시 만든다. 이 스크립트는 JS 특징을 Node로 계산해 학습하고, JS·Python 예측이 같은지 확인한다.

## 검증된 기준 설정 (2026-12-07 실사용 확인, 임의로 바꾸지 말 것)
Mode 1 원고 1,419자가 끝까지 생성되고 점검 PASS를 받은 설정이다. 사용자가 요청하지 않는 한 아래 값을 유지한다.
- 기본 제공사·모델: Google Gemini `gemini-4-hydrogen` (`settingsDefault`)
- 무료 대체: `fallback: true`, `FREE_FALLBACK = "gemini-3.5-flash"` (유료 전용으로 403/429 등이 나면 한 번 재시도)
- 출력 한도: Gemini `maxOutputTokens: 32768`, Anthropic `max_tokens: 16000`. 생각(thinking) 토큰이 한도에 포함되므로 낮추지 않는다. 8192일 때 본문이 문장 중간에서 잘렸다.
- 잘림 처리: finishReason·stop_reason·finish_reason으로 감지해 한 번 자동 재요청, 그래도 잘리면 고정 안내
- 점검: 문장 중간에서 끝난 원고는 FAIL (`audit.js` 와 `manuscript_audit.py` 양쪽)
- 오류 메시지는 사라지지 않게 고정 표시 (`status(msg, true)`)
- 웹 검색 기본 꺼짐 (Gemini 무료 등급에서는 사용 불가)
- Hydrogen 1편 작성에 40초~2분 걸린다. 타임아웃을 짧게 두지 않는다.
- Gemini는 `streamGenerateContent?alt=sse` 스트리밍으로 받아 원고 칸에 실시간 표시한다. 첫 글자 전 240초, 이후 90초 동안 아무것도 안 오면 끊고 재시도.
- 오류 대응 (2026-12-08, 휴대폰 "Failed to fetch"·"사용자 과다" 해결):
  - 혼잡(503·500·504·429 일시 제한·Anthropic 529): 같은 모델로 3·8·15초 뒤 최대 3번 재시도. 429의 "retry in Ns"가 45초 이하면 그만큼 기다림.
  - 연결 끊김: 화면이 다시 켜지고 온라인이 될 때까지 기다렸다 재시도. Gemini는 받은 부분을 model 턴으로 넣어 끊긴 곳부터 이어쓰기.
  - 그래도 안 되거나 한도 소진·권한 없음이면 (fallback 켜짐 시) `GEMINI_CHAIN` = gemini-3.5-flash → gemini-3.1-flash-lite 순서로 전환.
  - 끝내 실패해도 받은 원고는 원고 칸에 남기고, 오류는 `friendlyError`로 한국어 안내.
  - 작성 중에는 Wake Lock으로 휴대폰 화면 꺼짐을 막는다(지원 브라우저만).

## 디자인 원칙 (onestop-web-studio 기준)
- 흑백만 쓴다: `--bg`, `--ink`, `--muted`, `--line`, `--soft`. 다른 색, 그라데이션, 그림자, 둥근 카드는 쓰지 않는다.
- 폰트는 Pretendard(본문·UI), Gowun Batang(원고·제목), JetBrains Mono(숫자) 세 가지로 끝낸다. Inter·Roboto·Poppins 금지.
- 칸은 박스 대신 1px 밑줄로 나누고, 화면의 초점은 원고 칸 하나만 둔다. 카드 안에 카드를 넣지 않는다.
- 한국어에는 `word-break: keep-all`, 숫자에는 `tabular-nums` 를 적용한다.
- 애니메이션은 상태 변화에만 160ms 정도로 쓰고 `prefers-reduced-motion` 을 지킨다.

## 배포
- GitHub Pages가 `main` 브랜치 루트(`/`)를 그대로 서비스한다. 주소: https://leeandlee0713.github.io/leecord-writer/
- 커밋 전에 반드시 `python3 tools/build.py` 를 실행해 `assets/skill-data.js` 와 `dist/` 를 최신으로 맞춘다.
- `.nojekyll` 파일을 지우지 않는다.

## 확인 방법
```bash
python3 tools/build.py
python3 -m http.server 8000   # http://localhost:8000 열기
```
`index.html` 을 더블클릭해 `file://` 로 열어도 동작한다(모든 스크립트가 일반 script 태그로 들어가 있음).

## AI킬러 검증 수치 (2026-12-07, tools/train_aikiller.py)
구성: 문체 특징 모델(로지스틱+부스팅) + 글자 n-gram 해시 분류기(한국어 1~3자, 영어 2~4자, 2^18 버킷, 가중치 |w|<0.2 가지치기) → 로지스틱 스태킹.
- 한국어(KatFish 2,094편): 교차검증 AUROC 0.971 (문체만 0.932), 사람 글 오판 7.2%, 처음 보는 AI 모델 0.91~0.99, 시·논문초록 장르 0.75·0.83
- 영어(Ghostbuster 3,000편): AUROC 0.999, 사람 글 오판 1.8%, 처음 보는 모델 Claude 0.89·ChatGPT 0.99
- 판별은 브라우저 안에서만 계산하며 글을 외부로 보내지 않는다. 이 원칙을 유지한다.
- 언어모델 기반 제로샷(Binoculars, Fast-DetectGPT)은 수백 MB 모델이 필요해 사이트에 넣지 않았다. Python 버전(aidetect)에 구현되어 있다.

## 하지 말 것
- API 키를 코드나 저장소에 넣지 않는다. 키는 설정 창에서 입력하고 브라우저 localStorage에만 저장된다.
- 번들러나 프레임워크를 도입하지 않는다(사용자가 요청한 경우는 예외).
