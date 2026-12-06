# AGENTS.md — Lee.cord Writer

Codex 등 코딩 에이전트가 이 저장소를 고칠 때 따르는 규칙입니다.

## 무엇인가
`auto-editorial-writer` 스킬(Lee.cord 문체, 4개 모드)로 한국어 원고를 쓰는 개인용 정적 웹페이지입니다. 빌드 도구·프레임워크·npm이 없습니다. HTML, CSS, 바닐라 JS 파일 세 개가 전부입니다.

## 구조
```
index.html                 화면 뼈대 (헤더, 모드 탭, 입력 칸, 원고 칸, 설정 창)
assets/style.css           디자인. 흑백만 사용하고 색은 :root 변수로만 관리
assets/app.js              모드 정의(MODES), 프롬프트 조립, API 호출, 보관함
assets/audit.js            원고 점검기 (scripts/manuscript_audit.py 를 옮긴 것)
assets/skill-data.js       자동 생성 파일, 직접 수정 금지
skill/auto-editorial-writer/  스킬 원문 (SKILL.md, references/, scripts/)
tools/build.py             skill-data.js 생성 + dist/ 단일 HTML 생성
dist/leecord-writer.html   CSS·JS를 모두 넣은 단일 파일 (자동 생성)
```

## 작업 규칙
1. 스킬 문서(`skill/…/*.md`)를 고치면 `python3 tools/build.py` 를 실행해 `assets/skill-data.js` 와 `dist/` 를 갱신한다.
2. 화면이나 기능을 고친 뒤에도 `python3 tools/build.py` 로 `dist/` 를 다시 만든다.
3. 점검 규칙을 바꿀 때는 `assets/audit.js` 와 `skill/…/scripts/manuscript_audit.py` 를 함께 고쳐 두 쪽의 결과가 같게 유지한다.
4. 모델 제공사·모델 목록은 `app.js` 의 `MODEL_OPTIONS` 와 `callModel` 에서 관리한다. Gemini는 유료 전용 모델이 403/429 등으로 막히면 `FREE_FALLBACK` 으로 한 번 재시도한다.
5. 새 모드를 추가할 때는 `app.js` 의 `MODES` 에 항목을 넣고(tab, desc, refs, range, fields), 스킬 쪽 references 파일과 SKILL.md 라우팅 표도 함께 추가한다.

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

## 하지 말 것
- API 키를 코드나 저장소에 넣지 않는다. 키는 설정 창에서 입력하고 브라우저 localStorage에만 저장된다.
- 번들러나 프레임워크를 도입하지 않는다(사용자가 요청한 경우는 예외).
