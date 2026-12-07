/* Lee.cord Writer — auto-editorial-writer 스킬로 원고를 만드는 개인용 페이지.
   - 스킬 원문: skill/auto-editorial-writer/  (tools/build.py 가 assets/skill-data.js 로 묶음)
   - 모드·입력 칸 정의: 아래 MODES
   - 모델 호출: callAnthropic / callOpenAI */
(function () {
  "use strict";

  const $ = (s) => document.querySelector(s);
  const SKILL = window.SKILL || {};
  const Sync = window.CloudSync;
  const Film = window.FilmSearch;
  const Series = window.LitSeries;

  let applyingSync = false;
  const rawStore = {
    get(k, d) { try { const v = localStorage.getItem("lcw." + k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem("lcw." + k, JSON.stringify(v)); } catch {} },
  };
  function touchMeta(k, ts) {
    const m = rawStore.get("meta", { forms: {}, deleted: { vault: {}, series: {}, chapters: {} } });
    m.forms = m.forms || {};
    m.deleted = m.deleted || { vault: {}, series: {}, chapters: {} };
    ts = ts || Date.now();
    if (k.startsWith("form.")) m.forms[k.slice(5)] = ts;
    else if (k === "mode" || k === "draft" || k === "settings") m[k] = ts;
    rawStore.set("meta", m);
    return m;
  }
  const store = {
    get: rawStore.get,
    set(k, v, opts) {
      rawStore.set(k, v);
      if (!applyingSync && !(opts && opts.localOnly)) {
        touchMeta(k);
        if (Sync) Sync.schedulePush();
      }
    },
  };

  /* ── 문학 스타일·소재 카탈로그 (Mode 5) ──────────────────── */
  const LIT_STYLES = {
    "순문학 (현대·순수문학)": {
      ref: "references/mode5-lit-style-pure.md",
      lineage: "김훈(물성·직결) · 한강(감각·여백) · 김애란·편혜영(생활 사물·건조한 불안)",
      fingerprint: "감정 명명 대신 사물·신체·온도로 정서 암시, 관찰 장문과 툭 떨어지는 단문 비대칭, 여운 결말",
      ban: "보라빛 서정 수식어, '어쩌면/비로소' 성찰 결산, 지문 느낌표(!)",
    },
    "라이트노벨 · 웹소설": {
      ref: "references/mode5-lit-style-lightnovel.md",
      lineage: "1인칭 내면 태클·티키타카 + 모바일 Z자 스캔 가독성 작법",
      fingerprint: "1~3줄 짧은 호흡, 대화 비중 45~65%, 속마음 독백과 여백 연출, 장면 끝 훅",
      ban: "4줄 이상 벽돌 문단, '피식/씁쓸한 미소/서늘한 살기', 일본어 번역투",
    },
    "고전소설 · 야담": {
      ref: "references/mode5-lit-style-classic.md",
      lineage: "연암 박지원(『열하일기』·「허생전」) · 김시습 · 조선 야담 및 판소리계 운율",
      fingerprint: "4음보 구술 리듬, 조선 풍속·물가·생계 어휘, 신분별 대우법과 촌철살인 해학·풍자",
      ban: "TV 사극식 과잉 경어('~하옵소서'), 현대 심리 용어, 교과서 해설투",
    },
    "하드보일드 · 느와르": {
      ref: "references/mode5-lit-style-hardboiled.md",
      lineage: "대실 해밋 · 레이먼드 챈들러 · 헤밍웨이(빙산 이론) · 김영하·김언수",
      fingerprint: "도덕 평가 없는 건조한 단문·중문, 값싼 도시 사물 비유, 폭력의 물리적 건조함",
      ban: "위스키·트렌치코트 폼 잡기, '어둠이 삼켰다', 15자 단문 기계적 3연타",
    },
    "정통 장편서사": {
      ref: "references/mode5-lit-style-epic.md",
      lineage: "정유정(심리 밀착·단문 전환) · 박경리·이영도·히가시노 게이고",
      fingerprint: "3인칭 제한 밀착, 장면마다 걸린 판돈, 전사(Backstory)의 현재 행동화, 클라이맥스 박자 전환",
      ban: "프롤로그 설정 덤프, '한편/그러나/결국' 문두 기계 접속, 조급한 화해",
    },
    "우화 · 몽환 산문": {
      ref: "references/mode5-lit-style-fable.md",
      lineage: "카프카 · 보르헤스 · 칼비노 · 윤이형·구병모·정지돈",
      fingerprint: "비현실적 규칙을 공문·일지처럼 무심하고 명료하게 기록하는 역설적 낯설게 하기",
      ban: "'꿈결처럼/마법 같은' 수식어, '어쩌면 은유였을지 모른다'식 자기해석",
    },
  };

  const LIT_GENRES = {
    "로맨스": {
      ref: "references/mode5-lit-genre-romance.md",
      focus: "두 사람 사이 관계 고리·물리적 거리감·대사 서브텍스트(Show, Don't Tell)",
      ban: "'심장이 쿵', '볼이 붉어지며', 성급한 포옹·신파 독백",
    },
    "공포 · 괴담": {
      ref: "references/mode5-lit-genre-horror.md",
      focus: "정보 결핍으로 상상력 무기화, 익숙한 일상 규칙의 체계적 고장과 감각 오염",
      ban: "'전율이 등줄기를', 점프스케어 효과음, 결말 저주 해설",
    },
    "범죄스릴러 · 추리": {
      ref: "references/mode5-lit-genre-thriller.md",
      focus: "물증·타임라인 정합성, 수사 절차 디테일, 대사 공방과 인간 심연(이야 미스터리)",
      ban: "'형사의 직감', '퍼즐 조각이 맞춰졌다', 범행 트릭 강의식 대사",
    },
    "무협": {
      ref: "references/mode5-lit-genre-wuxia.md",
      focus: "무·협·중원·과장 4대 축, 발바닥 무게중심·병기 질감·강호의 생계와 의리 대가",
      ban: "'서늘한 검기', '고수들이 경악', 가짜 사자성어 초식 남발",
    },
    "SF · 디스토피아": {
      ref: "references/mode5-lit-genre-sf.md",
      focus: "일상 사물·수당·오류 코드에 내재화된 기술과 통제의 균열(낯설게 하기)",
      ban: "교과서식 연대기 설정 덤프, '오존 냄새', '인간성이란 무엇인가' 설교",
    },
    "판타지": {
      ref: "references/mode5-lit-genre-fantasy.md",
      focus: "마법·이능의 신체적·사회적 대가와 길드·여관·세금 등 생활사적 디테일",
      ban: "태초 신화 프롤로그 덤프, 상태창 남발, '엄청난 마력이 소용돌이'",
    },
    "일상 · 성장 · 드라마": {
      ref: "references/mode5-lit-genre-drama.md",
      focus: "직업·나이·계급에서 배어 나오는 시선과 사소한 편견, 미세한 행동 변화",
      ban: "'진정한 행복을 깨달았다', '따뜻한 햇살이 쏟아지며' 억지 치유",
    },
    "역사 · 시대극": {
      ref: "references/mode5-lit-genre-history.md",
      focus: "화폐·의복·음식·신분 대우법의 감각 고증, 거대 역사 속 무명인의 선택",
      ban: "'격동의 시대 속에서', 현대 인권 용어 설교, 천편일률적 사극 경어",
    },
    "자유 · 복합": {
      ref: "references/mode5-lit-references-catalog.md",
      focus: "주제의 핵심 갈등과 현장 감각 팔레트 5종을 즉석 도출해 스타일 카드에 융합",
      ban: "장르 평균 흉내내기, 교훈·요약 결말, AI 상용 감정 묘사",
    },
  };

  const LIT_SIGNATURES = {
    "자동 (스타일×소재 최적)": "선택한 작문 스타일과 소재의 정석 지문을 온전히 결합합니다.",
    "건조·냉소적 관찰": "감정 형용사를 절반으로 깎고 인물의 이해타산과 냉소적 시선을 툭 던집니다.",
    "감각·물질 밀착": "관념어 대신 쇠·습기·땀·낡은 사물 등 구체적 물성 감각으로 압력을 전달합니다.",
    "속도·입말 중심": "지문을 짧게 압축하고 대사와 생활 구어, 즉각적인 행동 반응 위주로 밉니다.",
    "서늘한 이면·풍자": "무덤덤한 겉모습 뒤의 허위와 계급·모순을 한 박자 늦춰 서늘하게 찌릅니다.",
    "서정·잔향 중심": "문장 호흡을 늘이고 빛·소리·사라진 사물의 여운을 남겨 장면 끝을 열어 둡니다.",
  };

  /* ── 모드 정의 ─────────────────────────────────────────── */
  const VOICE = "references/leecord-voice.md";
  const DEAI = "references/de-ai-patterns.md";

  /* ── 04 기사 (youth-football-desk 6대 유형, 스킬 Mode 3) ──── */
  const YOUTH_TYPES = [
    "1. 감독 인터뷰", "2. 선수 인터뷰", "3. 팀 대회소식",
    "4. 팀 소식 일반 (스토브리그·동계훈련·진학)", "5. 대회 전반 (프리뷰·대진)", "6. 선수모집 · 공개테스트",
  ];
  // 예전 4유형(A~D) 값 → 새 유형 번호
  const YOUTH_LEGACY = { A: 4, B: 3, C: 4, D: 1 };
  const youthType = (k) => {
    const s = String(k || "");
    const n = s.match(/^([1-6])\./);
    if (n) return +n[1];
    const a = s.match(/^([A-D])\./);
    return a ? YOUTH_LEGACY[a[1]] : 1;
  };
  // 코퍼스 문서의 유형별 표준 분량
  const YOUTH_RANGE = { 1: [1100, 1500], 2: [900, 1300], 3: [1000, 1300], 4: [1000, 1250], 5: [1100, 1400], 6: [950, 1300] };

  // 탭 순서는 ORDER, 화면 번호는 no, 스킬 Mode 번호는 skill.
  // kind: "writer"(원고 작성) | "killer"(AI 판별) | "soon"(준비중)
  const MODES = {
    killer: {
      no: "00", tab: "AI킬러", kind: "killer",
      desc: "붙여 넣은 글이 AI로 쓰였는지 판별합니다. 문체 통계(문장 길이의 들쭉날쭉함, 한국어 띄어쓰기·쉼표·어미 패턴, AI 상투 표현)와 글자 패턴 분류기, 두 모델의 판단을 합칩니다. 계산은 이 브라우저 안에서만 하며 글은 어디에도 전송되지 않습니다.",
      fields: [],
    },
    news: {
      no: "01", skill: 1, kind: "writer",
      tab: "시사논평",
      desc: "차병직의 절제된 산문 위에 Lee.cord의 구조적 시선을 얹은 정치·시사 칼럼. 소제목 없는 순수 산문.",
      refs: ["references/mode1-cha-byung-jik-leecord.md", VOICE, DEAI],
      range: () => [1200, 1800],
      fields: [
        { id: "topic", label: "1. 사안", type: "text", required: true, ph: "예) 지방선거 공천 갈등" },
        { id: "draft", label: "2. 초안", type: "textarea", rows: 8, ph: "직접 써 둔 초안이나 메모. 논지와 표현을 살려 Lee.cord 문체로 다듬습니다." },
        { id: "facts", label: "3. 추가자료", type: "textarea", rows: 6, ph: "기사 발췌, 날짜, 이름, 발언 등. 여기에 없는 사실은 [확인 필요]로 표시됩니다." },
        { id: "title", label: "4. 제목 (비우면 자동)", type: "text", ph: "예) 이름표의 무게" },
      ],
    },
    lit: {
      no: "02", skill: 5, kind: "writer",
      tab: "문학",
      desc: "수집된 문학·작법 레퍼런스를 바탕으로 스타일×소재별 독자적 문체를 구현합니다. 시리즈(1장·2장…) 저장과 자동 위키 연속 집필 지원.",
      refs: (v) => {
        const s = LIT_STYLES[v.style] || LIT_STYLES["순문학 (현대·순수문학)"];
        const g = LIT_GENRES[v.genre] || LIT_GENRES["일상 · 성장 · 드라마"];
        return [
          "references/mode5-literature-core.md",
          "references/mode5-lit-de-ai-fiction.md",
          DEAI,
          s.ref,
          g.ref,
        ];
      },
      range: (v) => {
        const l = String(v.length || "");
        if (/장면|엽편/.test(l)) return [1500, 2500];
        if (/중단편/.test(l)) return [4500, 6500];
        if (/이어쓰기/.test(l)) return [2000, 3500];
        return [2800, 4500];
      },
      fields: [
        { row: [
          { id: "style", label: "작문 스타일", type: "select", options: Object.keys(LIT_STYLES) },
          { id: "genre", label: "소재 · 장르", type: "select", options: Object.keys(LIT_GENRES) },
        ] },
        { row: [
          { id: "pov", label: "시점", type: "select", options: [
            "자동 (스타일 최적)", "1인칭 주인공", "1인칭 관찰자", "3인칭 제한 (밀착)", "3인칭 전지",
          ] },
          { id: "length", label: "분량 · 형태", type: "select", options: [
            "단편 (2,800~4,500자)", "엽편 (1,500~2,500자)", "중단편 (4,500~6,500자)", "이어쓰기 (2,000~3,500자)",
          ] },
        ] },
        { id: "signature", label: "문체 개성 결", type: "select", options: Object.keys(LIT_SIGNATURES) },
        { id: "topic", label: "주제 · 로그라인 · 핵심 갈등", type: "textarea", rows: 4, required: true, ph: "예) 폐업을 앞둔 낡은 세탁소, 마지막 손님이 맡긴 코트 주머니에서 오래된 열쇠가 나온다" },
        { id: "characters", label: "인물 · 배경 · 세계관 (선택)", type: "textarea", rows: 3, ph: "주인공 이름·직업·성격 결함, 상대역, 시대·공간, 핵심 규칙 등" },
        { id: "draft", label: "앞선 원고 · 이어쓰기 · 메모 (선택)", type: "textarea", rows: 4, ph: "이어 쓰고 싶은 앞부분 원고나 장면 메모. 마지막 문장의 시점·시제·호칭을 그대로 계승합니다." },
        { id: "styleSample", label: "참고 문체 샘플 · 금기어 (선택)", type: "textarea", rows: 3, ph: "따라가고 싶은 문장 2~3문단 또는 절대 쓰지 말아야 할 금기어" },
        { id: "title", label: "제목 (비우면 자동)", type: "text", ph: "예) 다림질되지 않는 밤" },
      ],
    },
    film: {
      no: "03", skill: 2, kind: "writer",
      tab: "영화평론",
      desc: "작품명과 초안·메모만 입력하면 감독·각본·개봉일·러닝타임·출연진 정보를 인터넷에서 자동 검색해 이동진×Lee.cord 문체 리뷰로 완성합니다.",
      refs: ["references/mode2-film-criticism-leecord.md", VOICE, DEAI],
      range: () => [2500, 4500],
      fields: [
        { id: "title", label: "작품명", type: "text", required: true, ph: "예) 어쩔 수가 없다" },
        { id: "notes", label: "초안 · 메모", type: "textarea", rows: 10, ph: "직접 써 둔 초안, 인상 깊은 장면, 불편했던 점, 평점 메모 등 자유롭게 적어 주세요. 영화 기본 정보는 인터넷에서 자동으로 검색해 기록합니다." },
      ],
    },
    youth: {
      no: "04", skill: 3, kind: "writer",
      tab: "기사",
      desc: "유·청소년 축구 기사 데스크. 6개 유형(감독·선수 인터뷰, 대회소식, 팀 소식, 대회 전반, 선수모집) 중 하나를 골라 메모·초안만으로 출고용 기사를 씁니다. 확인되지 않은 스코어·진학처·연락처·인용은 지어내지 않고 슬롯으로 남깁니다.",
      refs: ["references/mode3-youth-football-news.md", "references/mode3-youth-football-corpus-6types.md", DEAI],
      range: (v) => YOUTH_RANGE[youthType(v.kind)] || [900, 1400],
      fields: [
        { id: "kind", label: "기사 유형", type: "select", options: YOUTH_TYPES },
        { id: "team", label: "팀명 · 연령대", type: "text", required: true, ph: "예) 노원RFC U-15" },
        { id: "event", label: "대회 · 주제", type: "text", ph: "예) 2026 전국중등축구리그 왕중왕전 / 2027 신입 선수 공개테스트" },
        { id: "person", label: "인터뷰 대상 (이름 · 직책/포지션)", type: "text", ph: "유형 1·2: 예) 홍길동 감독 / 3학년 미드필더 김OO" },
        { id: "facts", label: "확인된 사실 · 메모", type: "textarea", rows: 6, ph: "일시, 장소, 스코어, 상대팀, 진학처, 수상, 모집 대상·일정·장소·접수 방법 등. 여기에 없는 사실은 [확인 필요]로 남습니다." },
        { id: "quote", label: "감독 · 선수 코멘트 (원문)", type: "textarea", rows: 3, ph: "받은 말 그대로. 비우면 [감독 코멘트 보완 필요] 슬롯으로 남깁니다." },
        { id: "draft", label: "초안 (선택)", type: "textarea", rows: 5, ph: "직접 써 둔 초안이 있으면 붙여 넣으세요. 사실과 표현을 살려 기사 형식으로 다듬습니다." },
      ],
    },
    column: {
      no: "05", tab: "축구칼럼", kind: "soon",
      desc: "축구 칼럼 작성 기능을 준비하고 있습니다.",
      fields: [],
    },
    insta: {
      no: "06", skill: 4, kind: "writer",
      tab: "인스타 원고",
      desc: "인스타그램 게시물의 사진·이미지 속 글자·캡션을 읽어 분량을 맞춘 블로그·웹 원고로 옮깁니다.",
      refs: ["references/mode4-instagram-to-draft.md", VOICE, "references/mode3-youth-football-news.md", DEAI],
      range: (v) => (String(v.shape || "").startsWith("캐러셀") ? [1000, 1600] : [450, 750]),
      fields: [
        { id: "url", label: "게시물 URL", type: "url", ph: "https://www.instagram.com/p/…" },
        { id: "images", label: "사진 · 스크린샷 (여러 장 가능)", type: "file" },
        { id: "caption", label: "캡션 · 해시태그", type: "textarea", rows: 4 },
        { id: "ocr", label: "이미지 속 글자 (선택)", type: "textarea", rows: 3, ph: "모델이 사진을 읽지만, 정확히 아는 내용은 적어 두세요." },
        { row: [
          { id: "shape", label: "게시물 형태", type: "select", options: ["단일 사진", "캐러셀 · 카드뉴스"] },
          { id: "voice", label: "문체", type: "select", options: ["자동", "보도·웹진체", "Lee.cord 한다체"] },
        ] },
      ],
    },
  };

  const ORDER = ["killer", "news", "lit", "film", "youth", "column", "insta"];
  // 예전 버전(모드 번호 1~4)으로 저장된 값 옮기기
  const LEGACY = { 1: "news", 2: "film", 3: "youth", 4: "insta" };
  for (const [n, id] of Object.entries(LEGACY)) {
    const old = store.get("form." + n, null);
    if (old && !store.get("form." + id, null)) store.set("form." + id, old, { localOnly: true });
  }
  {
    const f = store.get("form.youth", null);
    if (f && f.kind && !YOUTH_TYPES.includes(f.kind)) {
      f.kind = YOUTH_TYPES[youthType(f.kind) - 1];
      store.set("form.youth", f, { localOnly: true });
    }
  }
  const fixMode = (m) => (MODES[m] ? m : LEGACY[m] || "news");

  /* ── 상태 ──────────────────────────────────────────────── */
  let mode = fixMode(store.get("mode", "news"));
  const sm = () => MODES[mode].skill || 0; // 스킬 Mode 번호
  let images = []; // {name, mediaType, data(base64), url}
  let activeSeriesId = store.get("seriesActive", "");
  let activeChapterId = store.get("chapterActive", "");
  let lastLocalDraftAt = 0;
  // 제공사별 모델 목록. 첫 항목이 기본값. Gemini는 유료 전용 모델이 막히면 FREE_FALLBACK 으로 자동 재시도한다.
  const MODEL_OPTIONS = {
    gemini: [
      ["gemini-4-hydrogen", "Gemini 4 Hydrogen (기본 · 유료일 수 있음)"],
      ["gemini-3.5-flash", "Gemini 3.5 Flash (무료 등급)"],
      ["gemini-3.1-flash-lite", "Gemini 3.1 Flash-Lite (무료 등급 · 가장 가벼움)"],
    ],
    anthropic: [
      ["claude-sonnet-5-5", "Claude Sonnet 5.5"],
      ["claude-haiku-5-5", "Claude Haiku 5.5 (저렴)"],
    ],
    openai: [
      ["gpt-5", "GPT-5"],
      ["gpt-5-nano", "GPT-5 Nano (저렴)"],
    ],
  };
  const FREE_FALLBACK = "gemini-3.5-flash";
  const settingsDefault = { provider: "gemini", model: "gemini-4-hydrogen", apiKey: "", webSearch: false, fallback: true };
  let settings = Object.assign({}, settingsDefault, store.get("settings", {}));

  /* ── 문학 시리즈·위키 & 영화 검색 헬퍼 ─────────────────── */
  function getSeriesList() { return store.get("series", []); }
  function getActiveSeries() {
    if (!activeSeriesId) return null;
    return getSeriesList().find(s => String(s.id) === String(activeSeriesId)) || null;
  }

  function seriesBarHTML() {
    const list = getSeriesList();
    const s = getActiveSeries();
    const opts = [`<option value="">단편 · 시리즈 선택 안 함</option>`]
      .concat(list.map(x => `<option value="${x.id}"${String(x.id) === String(activeSeriesId) ? " selected" : ""}>${escapeHTML(x.title)} (${(x.chapters || []).length}장)</option>`));
    let chaptersHTML = "";
    if (s) {
      const nextNo = Series ? Series.nextChapterNo(s) : ((s.chapters || []).length + 1);
      const chips = (s.chapters || []).map(c => {
        const cur = String(c.id) === String(activeChapterId);
        return `<span class="chapter-item"><button type="button" class="chapter-chip" data-ch-id="${c.id}" aria-current="${cur}">${c.no}장${c.title ? " · " + escapeHTML(c.title.slice(0, 12)) : ""}</button><button type="button" class="chapter-chip-del" data-del-ch="${c.id}" aria-label="${c.no}장 삭제">×</button></span>`;
      }).join("");
      const isNew = activeChapterId === "new" || !s.chapters.length;
      chaptersHTML = `<div class="chapter-bar">${chips}<button type="button" class="chapter-chip" id="newChapterBtn" aria-current="${isNew}">+ ${nextNo}장 쓰기</button></div>`;
    }
    return `<div class="series-bar" id="seriesBar">
      <div class="series-row">
        <label class="field"><span>소설 시리즈 (불러오기 · 이어쓰기)</span><select id="seriesSelect">${opts.join("")}</select></label>
        <div class="series-actions">
          <button type="button" class="link" id="newSeriesBtn">+ 새 시리즈</button>
          ${s ? `<button type="button" class="link" id="deleteSeriesBtn">삭제</button>` : ""}
        </div>
      </div>
      ${chaptersHTML}
    </div>`;
  }

  function seriesWikiHTML(s) {
    if (!s || !Series) return "";
    const w = s.wiki || Series.emptyWiki();
    const rels = Series.parseRelations(w.relations);
    const relHTML = rels.length
      ? `<ul class="rel-list" id="relList">${rels.map(r => r.raw
        ? `<li><span>${escapeHTML(r.raw)}</span></li>`
        : `<li><strong>${escapeHTML(r.from)}</strong><em>${escapeHTML(r.arrow)} (${escapeHTML(r.label)})</em><strong>${escapeHTML(r.to)}</strong></li>`
      ).join("")}</ul>`
      : `<ul class="rel-list" id="relList"></ul>`;

    const fieldsHTML = Series.WIKI_FIELDS.map(([key, label, ph]) => {
      const val = w[key] || "";
      const rows = key === "premise" || key === "progress" ? 2 : 3;
      return `<label class="wiki-field"><span>${label}</span><textarea data-wiki-key="${key}" rows="${rows}" placeholder="${escapeHTML(ph)}">${escapeHTML(val)}</textarea>${key === "relations" ? relHTML : ""}</label>`;
    }).join("");

    return `<details class="series-wiki" id="seriesWiki"${s.chapters.length ? " open" : ""}>
      <summary>시리즈 개요 · 자동 위키 (${escapeHTML(s.title)} · ${(s.chapters || []).length}장)</summary>
      <div class="wiki-tools">
        <button type="button" class="link" id="refreshWikiBtn">AI로 위키 자동 갱신</button>
        <button type="button" class="link" id="copyWikiPromptBtn">위키 갱신 프롬프트 복사</button>
        <span class="status" id="wikiStatus"></span>
      </div>
      <div class="wiki-grid">${fieldsHTML}</div>
    </details>`;
  }

  function renderFilmInfoBox(title) {
    const box = $("#filmInfoBox");
    const st = $("#filmSearchStatus");
    if (!box || mode !== "film") return;
    const key = String(title || "").trim();
    const cache = store.get("filmCache", {});
    const info = key ? cache[key] : null;
    if (!info) {
      box.innerHTML = `<summary>자동 검색된 영화 정보 (아직 검색 전)</summary><p class="hint">‘영화 정보 검색’ 또는 ‘원고 작성’을 누르면 위키백과에서 감독·각본·개봉일·러닝타임·출연진을 자동 조회해 기록합니다.</p>`;
      return;
    }
    const items = [
      ["작품", info.matchedTitle || info.query],
      ["감독", info.director],
      ["각본", info.writer],
      ["원작", info.origin],
      ["개봉/방영", info.release],
      ["러닝타임", info.runtime],
      ["출연", info.cast],
      ["장르", info.genre],
    ].filter(([, val]) => val);
    const dl = items.map(([k, val]) => `<dt>${escapeHTML(k)}</dt><dd>${escapeHTML(val)}</dd>`).join("")
      + (info.sourceUrl ? `<dt>출처</dt><dd><a href="${escapeHTML(info.sourceUrl)}" target="_blank" rel="noopener noreferrer">${escapeHTML(info.matchedTitle || "위키백과")} ↗</a></dd>` : "");
    box.innerHTML = `<summary>자동 검색된 영화 정보 · ${escapeHTML(info.matchedTitle || key)}</summary><dl class="film-info-dl">${dl}</dl>`;
    box.open = true;
    if (st) st.textContent = `확인됨: ${[info.director, info.release, info.runtime].filter(Boolean).join(" · ") || info.matchedTitle}`;
  }

  async function ensureFilmInfo(title, opts) {
    title = String(title || "").trim();
    if (!title || !Film) return null;
    const cache = store.get("filmCache", {});
    if (!(opts && opts.force) && cache[title]) {
      renderFilmInfoBox(title);
      return cache[title];
    }
    const st = $("#filmSearchStatus");
    if (st) st.textContent = "인터넷에서 영화 정보 검색 중…";
    try {
      const info = await Film.search(title);
      if (info) {
        cache[title] = info;
        store.set("filmCache", cache);
        renderFilmInfoBox(title);
        return info;
      }
      if (st) st.textContent = "위키백과에서 찾지 못했습니다 (작성 시 검색 보완 시도).";
      return null;
    } catch (e) {
      if (st) st.textContent = "영화 검색 오류: " + e.message;
      return null;
    }
  }

  /* ── 렌더링 ────────────────────────────────────────────── */
  function renderTabs() {
    $("#modes").innerHTML = ORDER.map(k => {
      const m = MODES[k];
      return `<button type="button" role="tab" data-mode="${k}" aria-selected="${k === mode}"><b>${m.no}</b>${m.tab}${m.kind === "soon" ? "<i>준비중</i>" : ""}</button>`;
    }).join("");
  }

  function fieldHTML(f, values) {
    const v = values[f.id] ?? "";
    const label = `<span>${f.label}${f.required ? " <em>*</em>" : ""}</span>`;
    const ph = f.ph ? ` placeholder="${f.ph}"` : "";
    if (f.type === "textarea")
      return `<label class="field">${label}<textarea name="${f.id}" rows="${f.rows || 4}"${ph}>${escapeHTML(v)}</textarea></label>`;
    if (f.type === "select")
      return `<label class="field">${label}<select name="${f.id}">${f.options.map(o => `<option${o === v ? " selected" : ""}>${o}</option>`).join("")}</select></label>`;
    if (f.type === "file")
      return `<label class="field">${label}<input name="${f.id}" type="file" accept="image/*" multiple><div class="thumbs" id="thumbs"></div></label>`;
    return `<label class="field">${label}<input name="${f.id}" type="${f.type}" value="${escapeHTML(v)}"${ph}></label>`;
  }

  function renderStyleCard(v) {
    const el = $("#styleCard");
    if (!el || mode !== "lit") return;
    const sName = v.style || Object.keys(LIT_STYLES)[0];
    const gName = v.genre || Object.keys(LIT_GENRES)[0];
    const sigName = v.signature || Object.keys(LIT_SIGNATURES)[0];
    const s = LIT_STYLES[sName] || LIT_STYLES[Object.keys(LIT_STYLES)[0]];
    const g = LIT_GENRES[gName] || LIT_GENRES[Object.keys(LIT_GENRES)[0]];
    const sig = LIT_SIGNATURES[sigName] || "";
    el.innerHTML = `<summary>문체 프로필 · ${escapeHTML(sName.split(" ")[0])} × ${escapeHTML(gName.split(" ")[0])}</summary>`
      + `<dl class="style-card-body">`
      + `<dt>레퍼런스 계보</dt><dd>${escapeHTML(s.lineage)}</dd>`
      + `<dt>문체 지문</dt><dd>${escapeHTML(s.fingerprint)} / ${escapeHTML(g.focus)}</dd>`
      + `<dt>개성 결</dt><dd>${escapeHTML(sig)}</dd>`
      + `<dt>차단 AI 클리셰</dt><dd>${escapeHTML(s.ban)} · ${escapeHTML(g.ban)}</dd>`
      + `</dl>`;
  }

  function renderForm() {
    const m = MODES[mode];
    const values = store.get("form." + mode, {});
    $("#modeDesc").textContent = m.desc;
    document.body.dataset.mode = mode;
    document.body.dataset.kind = m.kind;

    if (m.kind === "killer") {
      $("#form").innerHTML = window.KillerUI.formHTML();
    } else if (m.kind === "soon") {
      $("#form").innerHTML = `<p class="soon">준비중</p>`;
    } else {
      const s = mode === "lit" ? getActiveSeries() : null;
      let html = (mode === "lit" ? seriesBarHTML() : "") + m.fields.map(f => {
        const block = f.row ? `<div class="row">${f.row.map(x => fieldHTML(x, values)).join("")}</div>` : fieldHTML(f, values);
        if (mode === "lit" && f.id === "signature") {
          return block + `<details class="style-card" id="styleCard"></details>` + (s ? seriesWikiHTML(s) : "");
        }
        if (mode === "film" && f.id === "title") {
          return block + `<div class="film-info-head"><span id="filmSearchStatus">작성 시 인터넷에서 영화 정보를 자동 검색합니다.</span><button class="link" id="filmSearchBtn" type="button">영화 정보 검색</button></div><details class="film-info" id="filmInfoBox"></details>`;
        }
        return block;
      }).join("");
      $("#form").innerHTML = html;
      if (mode === "lit") renderStyleCard(readForm());
      if (mode === "film") renderFilmInfoBox(values.title);
    }
    $("#generate").textContent = m.kind === "killer" ? "AI 판별" : "원고 작성";
    $("#generate").disabled = m.kind === "soon";
    $("#copyPrompt").hidden = m.kind !== "writer";
    $("#runAudit").textContent = m.kind === "killer" ? "판별" : "점검";
    window.KillerUI.reset();
    images = [];
    renderThumbs();
  }

  function renderThumbs() {
    const box = $("#thumbs");
    if (box) box.innerHTML = images.map(i => `<img src="${i.url}" alt="${escapeHTML(i.name)}">`).join("");
  }

  function readForm() {
    const fd = new FormData($("#form"));
    const v = {};
    for (const [k, val] of fd.entries()) if (typeof val === "string") v[k] = val.trim();
    return v;
  }

  function allFields(m) { return m.fields.flatMap(f => f.row || [f]); }

  /* ── 프롬프트 조립 ─────────────────────────────────────── */
  function stripFrontmatter(md) { return md.replace(/^---[\s\S]*?---\s*/, ""); }

  function buildSystem(v) {
    const m = MODES[mode];
    const values = v || readForm();
    const refList = typeof m.refs === "function" ? m.refs(values) : (m.refs || []);
    const parts = [
      "너는 아래 auto-editorial-writer 스킬을 그대로 따르는 원고 작성자다. 이번 요청의 모드는 Mode " + sm() + "이다.",
      "=== SKILL.md ===\n" + stripFrontmatter(SKILL["SKILL.md"] || ""),
      ...refList.map(r => `=== ${r} ===\n` + (SKILL[r] || "")),
      [
        "=== 출력 규칙 (웹사이트 전용) ===",
        "- 완성된 원고만 출력한다. 인사말, 작업 설명, 코드블록(```)을 쓰지 않는다.",
        "- 셸이 없으므로 스크립트를 실행하지 말고, 스킬의 점검표를 스스로 적용한 뒤 출력한다.",
        "- 자료에 링크(URL)만 있으면 그 페이지를 읽은 것처럼 쓰지 말고, 확인되지 않은 구체적 사실은 [확인 필요]로 남긴다.",
        "- 사용자가 준 자료나 검색으로 확인되지 않은 사실(날짜, 스코어, 인용, 수치)은 지어내지 말고 [확인 필요: 항목]으로 남긴다.",
        sm() === 1 ? "- 첫 줄에 제목 한 줄, 빈 줄, 이어서 소제목 없는 산문 본문을 쓴다." : "",
        sm() === 1 ? "- '초안'이 있으면 그 논지·사실·핵심 표현을 살려 스킬 규칙대로 다시 쓴다. 초안에 없는 사실을 새로 지어내지 않는다." : "",
        sm() === 2 ? "- mode2 템플릿의 블로그 서식을 그대로 쓰되, 마크다운 기호(#, **)는 쓰지 않는다. 소제목은 그냥 한 줄로 쓴다." : "",
        sm() === 3 ? "- 선택된 기사 유형(" + (values.kind || YOUTH_TYPES[0]) + ")의 구성 공식을 mode3-youth-football-corpus-6types.md 에서 그대로 따른다." : "",
        sm() === 3 ? "- 첫 줄부터 기사 본문만 쓴다. 마크다운 기호(#, **)는 쓰지 않는다." : "",
        sm() === 3 && youthType(values.kind) === 5 ? "- 본문 바로 아래에 '[대회 개요]' 정리 박스(대회명·기간·장소·참가 팀·경기 방식·중계)를 '- 항목: 내용' 줄로 붙인다." : "",
        sm() === 3 && youthType(values.kind) === 6 ? "- 본문 바로 아래에 '[모집 요강]' 정리 박스(모집 대상(학년·출생연도), 테스트 일정·방식, 장소·준비물, 접수·문의)를 '- 항목: 내용' 줄로 붙인다. 주어지지 않은 연락처·링크는 [접수 링크/연락처 입력]으로 남긴다." : "",
        sm() === 3 ? "- 그 뒤에 '---' 한 줄을 두고 '추천 헤드라인' 2안, '부제' 1안을 붙인다." : "",
        sm() === 4 ? "- 첨부 이미지를 직접 읽어 이미지 속 글자와 장면을 반영한다. 이미지가 없으면 캡션과 입력 글자만 근거로 쓴다." : "",
        sm() === 5 ? "- 첫 줄에 작품 제목 한 줄, 빈 줄, 이어서 본문만 출력한다. 마크다운(#, **, * 목록), 작가의 말, 인물 소개, 줄거리 요약을 절대 붙이지 않는다." : "",
        sm() === 5 ? "- 한국 소설 문법에 맞게 대사와 지문은 반드시 줄바꿈으로 분리하고, AI 상용구(피식 웃었다, 씁쓸한 미소, 눈빛이 흔들렸다, 입꼬리가 올라갔다 등)를 절대 쓰지 않는다." : "",
        sm() === 5 ? "- 시리즈 위키 또는 '앞선 원고'가 있으면 인물·관계·배경·시간선·시점·시제를 끊김 없이 이어 쓴다." : "",
      ].filter(Boolean).join("\n"),
    ];
    return parts.join("\n\n");
  }

  function buildUser(v) {
    const m = MODES[mode];
    const [lo, hi] = m.range(v);
    const lines = [`[Mode ${sm()} · ${m.tab}] 원고를 작성해 줘.`, ""];
    allFields(m).forEach(f => {
      if (f.type === "file") return;
      if (v[f.id]) lines.push(`${f.label.replace(/\s*\(.*?\)\s*/g, "").replace(/^\d+\.\s*/, "")}: ${v[f.id]}`);
    });
    if (sm() === 2) {
      const cache = store.get("filmCache", {});
      const info = v.title ? cache[v.title] : null;
      if (info && Film) {
        lines.push("", "=== [자동 검색된 영화 정보] ===", Film.formatBlock(info));
      }
      if (!/평점/.test(v.notes || "")) lines.push("평점: 원고 내용에 맞게 제안");
    }
    if (sm() === 4 && images.length) lines.push(`첨부 이미지: ${images.length}장`);
    if (sm() === 5 && Series) {
      const s = getActiveSeries();
      if (s) {
        const ch = (s.chapters || []).find(c => String(c.id) === String(activeChapterId));
        const targetNo = activeChapterId === "new" ? Series.nextChapterNo(s) : (ch ? ch.no : Series.nextChapterNo(s));
        lines.push("", Series.buildSeriesContext(s, targetNo));
      }
    }
    lines.push("", `목표 분량: ${lo.toLocaleString()}~${hi.toLocaleString()}자 (공백 포함)`);
    return lines.join("\n");
  }

  /* ── 모델 호출 ─────────────────────────────────────────── */
  // 휴대폰에서 자주 나던 오류 대응:
  //  - "사용자가 너무 많음"(503 overloaded, 429, Anthropic 529): 잠시 기다렸다 자동 재시도, 계속 막히면 다음 모델로 전환
  //  - "Failed to fetch"(화면 꺼짐·앱 전환·망 전환): 화면이 다시 보일 때까지 기다렸다 재시도, 받은 부분은 살려서 이어쓰기
  //  - Gemini는 스트리밍으로 받아 원고 칸에 실시간 표시(긴 요청이 한 번에 끊기지 않게)
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const RETRY_WAIT = [3000, 8000, 15000]; // 같은 모델 재시도 간격
  const GEMINI_CHAIN = ["gemini-3.5-flash", "gemini-3.1-flash-lite"]; // 혼잡·한도 초과 시 차례로 전환

  function isNetworkError(e) {
    return !!e && !e.status && (e.name === "TypeError" || e.name === "AbortError" || e.network ||
      /Failed to fetch|Load failed|NetworkError|network connection|네트워크/i.test(e.message || ""));
  }
  // 하루/월 사용량을 다 쓴 경우(기다려도 안 풀림) → 바로 다른 모델로
  function isQuotaError(e) {
    return /quota|billing|free tier|limit: 0|per day|PerDay|insufficient_quota|credit balance/i.test(e.message || "");
  }
  // 서버 혼잡 등 잠시 뒤 다시 하면 풀리는 오류
  function isBusyError(e) {
    return [408, 500, 502, 503, 504, 529].includes(e.status) ||
      (e.status === 429 && !isQuotaError(e)) ||
      /overloaded|UNAVAILABLE|high demand|try again later|rate limit|Too Many Requests/i.test(e.message || "");
  }
  function friendlyError(e) {
    if (isNetworkError(e)) return "네트워크 연결이 끊겼습니다. 화면이 꺼지거나 다른 앱으로 넘어가면 휴대폰이 요청을 멈춥니다. 와이파이·데이터를 확인하고 다시 눌러 주세요.";
    if (e.status === 401 || /API key not valid|invalid x-api-key|Incorrect API key/i.test(e.message || "")) return "API 키가 올바르지 않습니다. 설정에서 키를 다시 확인해 주세요.";
    if (isQuotaError(e)) return "이 API 키의 사용 한도를 다 썼습니다. 내일 다시 시도하거나 설정에서 다른 모델·키로 바꿔 주세요. (" + e.message + ")";
    if (isBusyError(e)) return "AI 서버에 사용자가 몰려 여러 번 다시 시도했지만 실패했습니다. 1~2분 뒤 다시 눌러 주세요.";
    return e.message || String(e);
  }
  // Gemini 429 응답의 "retry in 31s" / RetryInfo 를 읽어 대기 시간 결정
  function retryDelayOf(e, attempt) {
    const m = String(e.retryDelay || e.message || "").match(/retry in ([\d.]+)\s*s|"?(\d+(?:\.\d+)?)s"?$/i);
    const s = m ? parseFloat(m[1] || m[2]) : 0;
    if (s > 0 && s <= 45) return Math.ceil(s * 1000) + 500;
    return RETRY_WAIT[Math.min(attempt, RETRY_WAIT.length - 1)] + Math.floor(Math.random() * 1000);
  }
  function waitVisible() {
    if (typeof document === "undefined" || document.visibilityState === "visible") return Promise.resolve();
    return new Promise(res => {
      const on = () => { if (document.visibilityState === "visible") { document.removeEventListener("visibilitychange", on); res(); } };
      document.addEventListener("visibilitychange", on);
    });
  }
  function waitOnline() {
    if (typeof navigator === "undefined" || navigator.onLine !== false) return Promise.resolve();
    return new Promise(res => window.addEventListener("online", () => res(), { once: true }));
  }
  async function readError(res) {
    let data = null;
    try { data = await res.json(); } catch {}
    const err = new Error(data?.error?.message || `${res.status} ${res.statusText || ""}`.trim());
    err.status = res.status;
    const ri = (data?.error?.details || []).find(d => d && d.retryDelay);
    if (ri) err.retryDelay = ri.retryDelay;
    return err;
  }

  async function callAnthropic(system, user, opts) {
    const imgs = opts && opts.noImages ? [] : images;
    const content = imgs.map(i => ({ type: "image", source: { type: "base64", media_type: i.mediaType, data: i.data } }));
    content.push({ type: "text", text: user });
    const body = { model: settings.model || "claude-sonnet-5-5", max_tokens: 16000, system, messages: [{ role: "user", content }] };
    if (!(opts && opts.noImages) && settings.webSearch && (sm() === 1 || sm() === 2 || sm() === 3))
      body.tools = [{ type: "web_search_20250305", name: "web_search", max_uses: 5 }];
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": settings.apiKey,
        "anthropic-version": "2023-06-01",
        "anthropic-dangerous-direct-browser-access": "true",
      },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw await readError(res);
    const data = await res.json();
    return {
      text: (data.content || []).filter(b => b.type === "text").map(b => b.text).join(""),
      truncated: data.stop_reason === "max_tokens",
    };
  }

  async function callOpenAI(system, user, opts) {
    const imgs = opts && opts.noImages ? [] : images;
    const content = [{ type: "text", text: user }, ...imgs.map(i => ({ type: "image_url", image_url: { url: `data:${i.mediaType};base64,${i.data}` } }))];
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer " + settings.apiKey },
      body: JSON.stringify({ model: settings.model || "gpt-5", messages: [{ role: "system", content: system }, { role: "user", content }] }),
    });
    if (!res.ok) throw await readError(res);
    const data = await res.json();
    return { text: data.choices?.[0]?.message?.content || "", truncated: data.choices?.[0]?.finish_reason === "length" };
  }

  // Gemini 스트리밍 호출. opts.prefix 가 있으면 끊긴 원고 뒤를 이어 쓰게 한다.
  async function callGemini(system, user, model, opts) {
    opts = opts || {};
    const imgs = opts.noImages ? [] : images;
    const parts = imgs.map(i => ({ inline_data: { mime_type: i.mediaType, data: i.data } }));
    parts.push({ text: user });
    const contents = [{ role: "user", parts }];
    const prefix = opts.prefix || "";
    if (prefix) {
      contents.push({ role: "model", parts: [{ text: prefix }] });
      contents.push({ role: "user", parts: [{ text: "연결이 끊겨 원고가 위에서 멈췄다. 마지막 글자 바로 다음부터 이어서 쓴다. 앞 내용을 되풀이하지 말고, 설명 없이 이어질 본문만 출력한다." }] });
    }
    const body = {
      systemInstruction: { parts: [{ text: system }] },
      contents,
      generationConfig: { maxOutputTokens: 32768 }, // 생각(thinking) 토큰도 이 한도에 포함되므로 넉넉히
    };
    if (opts.tryGoogleSearch) body.tools = [{ google_search: {} }];

    // 응답이 너무 오래 멈추면 끊고 재시도 (생각 단계는 길 수 있어 첫 글자 전에는 넉넉히)
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    let idle;
    const arm = (ms) => { if (!ctrl) return; clearTimeout(idle); idle = setTimeout(() => ctrl.abort(), ms); };
    arm(240000);
    let text = "", reason = "UNKNOWN";
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": settings.apiKey },
        body: JSON.stringify(body),
        signal: ctrl ? ctrl.signal : undefined,
      });
      if (!res.ok) {
        const err = await readError(res);
        if (opts.tryGoogleSearch && [400, 403, 429].includes(res.status)) {
          clearTimeout(idle);
          return callGemini(system, user, model, Object.assign({}, opts, { tryGoogleSearch: false }));
        }
        throw err;
      }
      const handle = (line) => {
        if (!line.startsWith("data:")) return;
        const json = line.slice(5).trim();
        if (!json || json === "[DONE]") return;
        let d;
        try { d = JSON.parse(json); } catch { return; }
        if (d.error) { const e = new Error(d.error.message || "stream error"); e.status = d.error.code; throw e; }
        const cand = d.candidates?.[0] || {};
        const t = (cand.content?.parts || []).filter(p => p.text && !p.thought).map(p => p.text).join("");
        if (t) { text += t; if (opts.onText) opts.onText(prefix + text); }
        if (cand.finishReason) reason = cand.finishReason;
      };
      if (res.body && res.body.getReader) {
        const reader = res.body.getReader();
        const dec = new TextDecoder();
        let buf = "";
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          arm(text ? 90000 : 240000);
          buf += dec.decode(value, { stream: true });
          let i;
          while ((i = buf.indexOf("\n")) >= 0) { handle(buf.slice(0, i).replace(/\r$/, "")); buf = buf.slice(i + 1); }
        }
        if (buf.trim()) handle(buf.trim());
      } else {
        (await res.text()).split(/\r?\n/).forEach(handle);
      }
    } catch (e) {
      // 받던 도중 끊겼으면 받은 부분을 들고 나가 이어쓰기에 쓴다
      if (!e.status) { e.network = true; if (prefix + text) e.partial = prefix + text; }
      throw e;
    } finally {
      clearTimeout(idle);
    }
    if (!text && reason !== "MAX_TOKENS") {
      const err = new Error(reason === "SAFETY" || reason === "PROHIBITED_CONTENT" ? "안전 필터에 걸려 응답이 비었습니다. 표현을 조금 바꿔 다시 시도해 주세요." : `빈 응답입니다 (${reason}).`);
      if (reason === "UNKNOWN" || reason === "OTHER") err.status = 503; // 서버 쪽 일시 문제로 보고 재시도
      throw err;
    }
    return { text: prefix + text, truncated: reason !== "STOP" };
  }

  // 유료 전용 모델이 무료 키로 막혔을 때 나는 오류인지 판별
  function isPaidOnlyError(e) {
    return [403, 404].includes(e.status) || isQuotaError(e) || /PERMISSION_DENIED|not (found|supported)/i.test(e.message || "");
  }

  // 한 모델로 재시도(혼잡·끊김)까지 처리
  async function callWithRetry(system, user, model, opts) {
    let partial = "";
    for (let attempt = 0; ; attempt++) {
      try {
        const o = partial ? Object.assign({}, opts, { prefix: partial, tryGoogleSearch: false }) : opts;
        if (settings.provider === "openai") return await callOpenAI(system, user, o);
        if (settings.provider === "anthropic") return await callAnthropic(system, user, o);
        return await callGemini(system, user, model, o);
      } catch (e) {
        if (e.partial && e.partial.length > partial.length) partial = e.partial;
        const retryable = isNetworkError(e) || isBusyError(e);
        if (!retryable || attempt >= RETRY_WAIT.length) { if (partial) e.partial = partial; throw e; }
        if (isNetworkError(e)) {
          status(partial ? `연결이 끊겨 받은 ${partial.length.toLocaleString()}자 뒤부터 이어서 씁니다…` : "연결이 끊겨 다시 시도합니다…", true);
          await waitVisible(); await waitOnline();
          await sleep(1500);
        } else {
          const ms = retryDelayOf(e, attempt);
          status(`AI 서버 혼잡 · ${Math.round(ms / 1000)}초 뒤 다시 시도 (${attempt + 1}/${RETRY_WAIT.length})`, true);
          await sleep(ms);
          await waitVisible();
        }
      }
    }
  }

  async function callOnce(system, user, model, opts) {
    if (settings.provider !== "gemini") return callWithRetry(system, user, model, opts);
    // Gemini: 고른 모델 → (자동 전환이 켜져 있으면) 무료 모델들 순서로
    const chain = [model].concat(settings.fallback ? GEMINI_CHAIN.filter(m => m !== model) : []);
    let lastErr;
    for (let i = 0; i < chain.length; i++) {
      try {
        const r = await callWithRetry(system, user, chain[i], opts);
        if (i > 0) r.note = `${model} 사용 불가(${lastErr && (isBusyError(lastErr) ? "서버 혼잡" : "한도·권한")}) → ${chain[i]}로 작성`;
        return r;
      } catch (e) {
        lastErr = e;
        const canSwitch = isBusyError(e) || isPaidOnlyError(e);
        if (!canSwitch || i === chain.length - 1) throw e;
        status(`${chain[i]} 사용 불가 → ${chain[i + 1]}로 전환해 작성합니다…`, true);
      }
    }
    throw lastErr;
  }

  // 응답이 한도 초과 등으로 잘리면 한 번 자동으로 다시 요청한다
  async function callModel(system, user, opts) {
    const model = settings.model || (MODEL_OPTIONS[settings.provider] || [])[0]?.[0];
    let r = await callOnce(system, user, model, opts);
    if (r.truncated) {
      status("응답이 중간에 잘려 다시 요청합니다…", true);
      const again = await callOnce(system, user, model, opts);
      if (!again.truncated || again.text.length > r.text.length) r = again;
    }
    if (r.truncated) r.note = "응답이 중간에 잘렸습니다. ‘원고 작성’을 다시 눌러 주세요.";
    return r;
  }

  // 작성 중 휴대폰 화면이 꺼지지 않게 (지원 브라우저만)
  let wakeLock = null;
  async function keepAwake(on) {
    try {
      if (on && "wakeLock" in navigator && document.visibilityState === "visible") {
        wakeLock = await navigator.wakeLock.request("screen");
      } else if (!on && wakeLock) {
        await wakeLock.release(); wakeLock = null;
      }
    } catch {}
  }
  let generating = false;
  document.addEventListener("visibilitychange", () => {
    if (generating && document.visibilityState === "visible" && !wakeLock) keepAwake(true);
  });

  function clean(text) {
    return text.replace(/^```[a-z]*\n?|```$/gim, "").replace(/\n{3,}/g, "\n\n").trim();
  }

  /* ── 동작 ──────────────────────────────────────────────── */
  function validate(v) {
    const activeLitSeries = mode === "lit" ? getActiveSeries() : null;
    const hasSeriesCtx = !!(activeLitSeries && ((activeLitSeries.chapters && activeLitSeries.chapters.length) || (activeLitSeries.wiki && activeLitSeries.wiki.premise)));
    const miss = allFields(MODES[mode]).filter(f => f.required && !v[f.id] && !(hasSeriesCtx && f.id === "topic"));
    if (miss.length) { status(`'${miss[0].label}'을(를) 입력하세요.`); return false; }
    if (sm() === 4 && !images.length && !v.caption && !v.ocr) { status("사진이나 캡션 중 하나는 있어야 합니다."); return false; }
    if (linkOnly(v.facts || v.notes || v.draft || "")) linkWarning = true; else linkWarning = false;
    return true;
  }

  // 자료 칸에 링크만 있는지 (모델은 링크를 열어 읽지 못함)
  let linkWarning = false;
  function linkOnly(t) { return /https?:\/\//.test(t) && t.replace(/https?:\/\/\S+/g, "").trim().length < 20; }

  async function generate() {
    if (MODES[mode].kind === "killer") return window.KillerUI.run();
    if (MODES[mode].kind !== "writer") return;
    const v = readForm();
    if (!validate(v)) return;
    if (!settings.apiKey) { status("API 키를 먼저 저장하세요."); openSettings(); return; }
    const btn = $("#generate");
    btn.disabled = true; status("");
    const t0 = Date.now();
    const timer = setInterval(() => { btn.textContent = `작성 중… ${Math.round((Date.now() - t0) / 1000)}초`; }, 500);
    btn.textContent = "작성 중…";
    generating = true; keepAwake(true);
    const before = $("#output").value;
    let streamed = false;
    const onText = (t) => {
      streamed = true;
      $("#output").value = clean(t);
      updateCount();
      const out = $("#output");
      if (out.scrollHeight - out.scrollTop - out.clientHeight < 120) out.scrollTop = out.scrollHeight;
    };
    try {
      const filmInfo = sm() === 2 ? await ensureFilmInfo(v.title) : null;
      const system = buildSystem(v), user = buildUser(v);
      const { text, note } = await callModel(system, user, { tryGoogleSearch: sm() === 2 && !filmInfo, onText });
      $("#output").value = clean(text);
      lastLocalDraftAt = Date.now();
      store.set("draft", $("#output").value);
      updateCount(); runAudit();
      if (linkWarning) $("#audit").insertAdjacentHTML("afterbegin", `<li class="WARN"><b>WARN</b><span>자료 칸에 링크만 있습니다. 모델은 링크를 열어 읽지 못하니, 필요한 본문을 붙여 넣어야 사실관계가 정확해집니다.</span></li>`);
      status(note || "작성 완료", !!note);
    } catch (e) {
      if (e.partial) {
        // 끊기기 전까지 받은 원고는 지우지 않고 남긴다
        $("#output").value = clean(e.partial);
        lastLocalDraftAt = Date.now();
        store.set("draft", $("#output").value);
        updateCount(); runAudit();
        status(`오류: ${friendlyError(e)} 받은 ${e.partial.length.toLocaleString()}자는 원고 칸에 남겨 두었습니다.`, true);
      } else {
        if (streamed) { $("#output").value = before; updateCount(); }
        status("오류: " + friendlyError(e), true);
      }
    } finally {
      clearInterval(timer);
      generating = false; keepAwake(false);
      btn.disabled = false; btn.textContent = "원고 작성";
    }
  }

  async function copyPrompt() {
    if (MODES[mode].kind !== "writer") return;
    const v = readForm();
    if (!validate(v)) return;
    if (sm() === 2) await ensureFilmInfo(v.title);
    const text = buildSystem(v) + "\n\n=== 요청 ===\n" + buildUser(v);
    await copy(text);
    status(images.length ? "프롬프트 복사됨 · 이미지는 채팅창에 따로 첨부하세요" : "프롬프트 복사됨");
  }

  function runAudit() {
    if (MODES[mode].kind === "killer") return window.KillerUI.run();
    if (MODES[mode].kind !== "writer") return;
    const text = $("#output").value;
    const v = readForm();
    const range = MODES[mode].range(v);
    const res = window.auditManuscript(text, sm(), { range, style: v.style, genre: v.genre, kind: v.kind });
    $("#audit").innerHTML = res.map(r => `<li class="${r.level}"><b>${r.level}</b><span>${escapeHTML(r.msg)}</span></li>`).join("");
  }

  function updateCount() {
    const t = $("#output").value;
    $("#count").textContent = `${t.length.toLocaleString()}자 · 공백 제외 ${t.replace(/\s/g, "").length.toLocaleString()}자`;
  }

  function firstLine() {
    const v = readForm();
    return (v.title || v.topic || v.team || $("#output").value.split("\n").find(l => l.trim()) || "원고").slice(0, 40);
  }

  function download() {
    const text = $("#output").value;
    if (!text.trim()) return status("저장할 원고가 없습니다.");
    const d = new Date().toISOString().slice(0, 10);
    const name = `${d}_${MODES[mode].no}${MODES[mode].tab}_${firstLine().replace(/[\\/:*?"<>|]/g, "").trim()}.txt`;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  function recordTombstone(type, id) {
    const m = rawStore.get("meta", { forms: {}, deleted: { vault: {}, series: {}, chapters: {} } });
    m.deleted = m.deleted || { vault: {}, series: {}, chapters: {} };
    m.deleted[type] = m.deleted[type] || {};
    m.deleted[type][String(id)] = Date.now();
    rawStore.set("meta", m);
  }

  function archive() {
    const text = $("#output").value;
    if (!text.trim()) return status("보관할 원고가 없습니다.");
    const list = store.get("vault", []);
    const now = Date.now();
    list.unshift({ id: now, updatedAt: now, mode, title: firstLine(), text });
    store.set("vault", list.slice(0, 50));
    renderVault(); status("보관함에 저장");
  }

  function renderVault() {
    const list = store.get("vault", []);
    $("#vaultCount").textContent = list.length;
    $("#vaultList").innerHTML = list.map(it => {
      const d = new Date(it.id);
      const ds = `${d.getMonth() + 1}.${String(d.getDate()).padStart(2, "0")}`;
      const im = MODES[fixMode(it.mode)];
      return `<li><button type="button" data-open="${it.id}"><time>${ds}</time>${im.no} · ${escapeHTML(it.title)}</button><button type="button" data-del="${it.id}" aria-label="삭제">×</button></li>`;
    }).join("");
  }

  /* ── 문학 시리즈 저장 · 챕터 전환 · 위키 자동 갱신 ───── */
  async function refreshSeriesWiki(seriesId, targetChapter) {
    if (!Series) return;
    const list = getSeriesList();
    const s = list.find(x => String(x.id) === String(seriesId));
    if (!s) return;
    const chs = s.chapters || [];
    const target = targetChapter || chs.find(c => String(c.id) === String(activeChapterId)) || chs[chs.length - 1] || null;
    if (!target && !chs.length) {
      const ws = $("#wikiStatus");
      if (ws) ws.textContent = "먼저 1장 이상의 원고를 저장하세요.";
      return;
    }
    const btn = $("#refreshWikiBtn");
    const ws = $("#wikiStatus");
    if (btn) btn.disabled = true;
    if (ws) ws.textContent = "위키(개요) 자동 정리 중…";
    if (!settings.apiKey) {
      const nextList = Series.updateWiki(list, s.id, Series.fallbackLocalWiki(s));
      store.set("series", nextList);
      if (mode === "lit" && String(activeSeriesId) === String(s.id)) renderForm();
      const ws2 = $("#wikiStatus");
      if (ws2) ws2.textContent = "API 키 없음 → 기본 줄거리만 반영 (‘위키 갱신 프롬프트 복사’ 활용 가능)";
      if (btn) btn.disabled = false;
      return;
    }
    try {
      const { text } = await callModel(Series.buildWikiSystem(), Series.buildWikiUser(s, target), { noImages: true });
      const parsed = Series.parseWikiResponse(text);
      let nextList = getSeriesList().map(item => {
        if (String(item.id) !== String(s.id)) return item;
        const nextChapters = (item.chapters || []).map(c =>
          target && String(c.id) === String(target.id) && parsed.chapterSummary
            ? Object.assign({}, c, { summary: parsed.chapterSummary, updatedAt: Date.now() })
            : c
        );
        return Object.assign({}, item, { chapters: nextChapters });
      });
      nextList = Series.updateWiki(nextList, s.id, {
        premise: parsed.premise,
        chapterSummaries: parsed.chapterSummaries,
        progress: parsed.progress,
        characters: parsed.characters,
        setting: parsed.setting,
        relations: parsed.relations,
      });
      store.set("series", nextList);
      if (mode === "lit" && String(activeSeriesId) === String(s.id)) renderForm();
      const ws2 = $("#wikiStatus");
      if (ws2) ws2.textContent = "위키(개요) 자동 갱신 완료";
      status("시리즈 위키 갱신 완료");
    } catch (e) {
      const nextList = Series.updateWiki(getSeriesList(), s.id, Series.fallbackLocalWiki(s));
      store.set("series", nextList);
      if (mode === "lit" && String(activeSeriesId) === String(s.id)) renderForm();
      const ws2 = $("#wikiStatus");
      if (ws2) ws2.textContent = "위키 갱신 오류: " + friendlyError(e);
      status("위키 갱신 오류: " + friendlyError(e), true);
    } finally {
      const btn2 = $("#refreshWikiBtn");
      if (btn2) btn2.disabled = false;
    }
  }

  function openSeriesDialog(opts) {
    if (!Series) return;
    const newOnly = opts && opts.newOnly;
    const text = $("#output").value;
    const hasText = !!(text && text.trim());
    if (!newOnly && !hasText) return status("시리즈로 저장할 원고가 없습니다.");

    const list = getSeriesList();
    const selEl = $("#sdSeries");
    selEl.innerHTML = [`<option value="">+ 새 시리즈 만들기</option>`]
      .concat(list.map(s => `<option value="${s.id}">${escapeHTML(s.title)} (${(s.chapters || []).length}장)</option>`))
      .join("");

    const v = mode === "lit" ? readForm() : store.get("form.lit", {});
    const targetSid = newOnly ? "" : (activeSeriesId || "");
    selEl.value = list.some(s => String(s.id) === String(targetSid)) ? String(targetSid) : "";

    const curS = selEl.value ? list.find(s => String(s.id) === selEl.value) : null;
    $("#sdNewTitleRow").hidden = !!curS;
    $("#sdNewTitle").value = curS ? "" : (v.title || firstLine() || "");

    const showChapter = !newOnly && hasText;
    $("#seriesDialog h2").textContent = showChapter ? "시리즈로 저장" : "새 시리즈 만들기";
    $("#sdChapterNo").closest(".row").hidden = !showChapter;
    $("#sdAutoWiki").closest("label").hidden = !showChapter;

    if (showChapter) {
      if (curS) {
        const curCh = (curS.chapters || []).find(c => String(c.id) === String(activeChapterId));
        if (curCh && activeChapterId !== "new") {
          $("#sdChapterNo").value = curCh.no;
          $("#sdChapterTitle").value = curCh.title || "";
        } else {
          const nextNo = Series.nextChapterNo(curS);
          $("#sdChapterNo").value = nextNo;
          $("#sdChapterTitle").value = `${nextNo}장`;
        }
      } else {
        $("#sdChapterNo").value = 1;
        $("#sdChapterTitle").value = (text.split("\n").find(l => l.trim()) || "").trim().slice(0, 40) || "1장";
      }
      $("#sdAutoWiki").checked = true;
    }
    $("#seriesDialog").showModal();
  }

  async function commitSeriesDialog() {
    if (!Series) return;
    const sel = $("#sdSeries").value;
    const v = mode === "lit" ? readForm() : store.get("form.lit", {});
    let seriesList = getSeriesList().slice();
    let seriesObj = sel ? seriesList.find(s => String(s.id) === String(sel)) : null;

    if (!seriesObj) {
      const sTitle = $("#sdNewTitle").value.trim() || v.title || firstLine() || "새 시리즈";
      seriesObj = Series.createSeries({
        title: sTitle,
        style: v.style,
        genre: v.genre,
        pov: v.pov,
        signature: v.signature,
        styleSample: v.styleSample,
      });
      seriesList.unshift(seriesObj);
    }

    const text = $("#output").value;
    const hasChapterFields = !$("#sdChapterNo").closest(".row").hidden && text.trim();
    if (!hasChapterFields) {
      store.set("series", seriesList);
      activeSeriesId = String(seriesObj.id);
      activeChapterId = "new";
      store.set("seriesActive", activeSeriesId, { localOnly: true });
      store.set("chapterActive", activeChapterId, { localOnly: true });
      if (mode === "lit") renderForm();
      status(`시리즈 '${seriesObj.title}' 생성됨`);
      return;
    }

    const no = Math.max(1, Number($("#sdChapterNo").value) || 1);
    const chTitle = $("#sdChapterTitle").value.trim();
    const existingCh = String(seriesObj.id) === String(activeSeriesId) && activeChapterId && activeChapterId !== "new"
      ? (seriesObj.chapters || []).find(c => String(c.id) === String(activeChapterId))
      : null;
    const targetChId = existingCh && Number(existingCh.no) === no ? existingCh.id : undefined;

    const res = Series.saveChapter(seriesList, seriesObj.id, {
      no,
      title: chTitle,
      text,
      chapterId: targetChId,
      meta: {
        style: v.style,
        genre: v.genre,
        pov: v.pov,
        signature: v.signature,
        styleSample: v.styleSample,
      },
    });
    const nextList = Series.updateWiki(res.list, res.series.id, Series.fallbackLocalWiki(res.series));
    store.set("series", nextList);
    activeSeriesId = String(res.series.id);
    activeChapterId = String(res.chapter.id);
    store.set("seriesActive", activeSeriesId, { localOnly: true });
    store.set("chapterActive", activeChapterId, { localOnly: true });
    if (mode === "lit") renderForm();
    status(`${res.series.title} ${res.chapter.no}장 저장됨`);

    if ($("#sdAutoWiki").checked) {
      await refreshSeriesWiki(res.series.id, res.chapter);
    }
  }

  function syncSeriesMetaToForm(s) {
    if (!s) return;
    const cur = store.get("form.lit", {});
    const merged = Object.assign({}, cur, {
      style: s.style || cur.style || Object.keys(LIT_STYLES)[0],
      genre: s.genre || cur.genre || Object.keys(LIT_GENRES)[0],
      pov: s.pov || cur.pov || "자동",
      signature: s.signature || cur.signature || Object.keys(LIT_SIGNATURES)[0],
      styleSample: s.styleSample !== undefined ? s.styleSample : (cur.styleSample || ""),
    });
    store.set("form.lit", merged);
  }

  /* ── 클라우드 동기화 스냅샷 연동 ───────────────────────── */
  function updateSyncStatusUI(text, state) {
    const btn = $("#syncBtn");
    const target = $("#syncStatusLabel") || btn;
    if (btn) btn.dataset.state = state || "idle";
    if (target) target.textContent = text || "기기 동기화";
    const hint = $("#syncStatusHint");
    if (hint && state) {
      const cfg = Sync ? Sync.getConfig() : {};
      const timeStr = cfg.lastSyncAt ? ` · 마지막 동기화 ${new Date(cfg.lastSyncAt).toLocaleTimeString()}` : "";
      hint.textContent = `${text}${timeStr}`;
    }
  }

  function getLocalSnapshot() {
    const meta = rawStore.get("meta", { forms: {}, deleted: { vault: {}, series: {}, chapters: {} } });
    const forms = {};
    for (const k of ORDER) {
      if (MODES[k].kind !== "writer") continue;
      const val = rawStore.get("form." + k, null);
      if (val) forms[k] = { value: val, updatedAt: Number((meta.forms && meta.forms[k]) || 0) };
    }
    const sObj = Object.assign({}, settings, { updatedAt: Number(meta.settings || 0) });
    return {
      version: 1,
      updatedAt: Date.now(),
      mode: { value: mode, updatedAt: Number(meta.mode || 0) },
      draft: { value: $("#output").value, updatedAt: Number(meta.draft || lastLocalDraftAt || 0) },
      settings: sObj,
      plainApiKey: settings.apiKey || "",
      forms,
      filmCache: rawStore.get("filmCache", {}),
      vault: rawStore.get("vault", []),
      series: rawStore.get("series", []),
      deleted: meta.deleted || { vault: {}, series: {}, chapters: {} },
    };
  }

  function applyMergedSnapshot(merged, decryptedApiKey) {
    if (!merged || typeof merged !== "object") return;
    applyingSync = true;
    try {
      const prevFormSig = JSON.stringify([mode, rawStore.get("form." + mode, {}), rawStore.get("series", []), rawStore.get("filmCache", {})]);
      const meta = rawStore.get("meta", { forms: {}, deleted: { vault: {}, series: {}, chapters: {} } });
      meta.forms = meta.forms || {};

      if (merged.deleted) meta.deleted = merged.deleted;
      if (merged.vault) rawStore.set("vault", merged.vault);
      if (merged.series) rawStore.set("series", merged.series);
      if (merged.filmCache) rawStore.set("filmCache", merged.filmCache);

      if (merged.forms) {
        for (const [k, entry] of Object.entries(merged.forms)) {
          if (!entry) continue;
          const val = entry.value !== undefined ? entry.value : entry;
          rawStore.set("form." + k, val);
          if (entry.updatedAt) meta.forms[k] = entry.updatedAt;
        }
      }

      if (merged.settings) {
        const nextKey = decryptedApiKey || settings.apiKey || "";
        settings = Object.assign({}, settingsDefault, merged.settings, { apiKey: nextKey });
        rawStore.set("settings", settings);
        if (merged.settings.updatedAt) meta.settings = merged.settings.updatedAt;
      } else if (decryptedApiKey) {
        settings = Object.assign({}, settings, { apiKey: decryptedApiKey });
        rawStore.set("settings", settings);
      }

      if (merged.mode && merged.mode.value && MODES[fixMode(merged.mode.value)]) {
        const remT = Number(merged.mode.updatedAt || 0);
        const locT = Number(meta.mode || 0);
        if (remT >= locT) {
          mode = fixMode(merged.mode.value);
          rawStore.set("mode", mode);
          meta.mode = remT;
        }
      }

      const curSeries = getActiveSeries();
      if (!curSeries) {
        if (activeSeriesId) { activeSeriesId = ""; activeChapterId = ""; rawStore.set("seriesActive", ""); rawStore.set("chapterActive", ""); }
      } else if (activeChapterId && activeChapterId !== "new") {
        const hasCh = (curSeries.chapters || []).some(c => String(c.id) === String(activeChapterId));
        if (!hasCh) {
          activeChapterId = curSeries.chapters.length ? String(curSeries.chapters[curSeries.chapters.length - 1].id) : "new";
          rawStore.set("chapterActive", activeChapterId);
        }
      }

      if (merged.draft && merged.draft.value !== undefined) {
        const remT = Number(merged.draft.updatedAt || 0);
        const locT = Number(meta.draft || lastLocalDraftAt || 0);
        if (remT > locT || (!locT && !$("#output").value && merged.draft.value)) {
          $("#output").value = merged.draft.value;
          rawStore.set("draft", merged.draft.value);
          meta.draft = remT;
          lastLocalDraftAt = remT;
        }
      }

      rawStore.set("meta", meta);
      renderTabs();
      renderVault();
      updateCount();
      const nextFormSig = JSON.stringify([mode, rawStore.get("form." + mode, {}), rawStore.get("series", []), rawStore.get("filmCache", {})]);
      const activeEl = document.activeElement;
      const typingInsideForm = activeEl && $("#form").contains(activeEl) && /^(INPUT|TEXTAREA|SELECT)$/.test(activeEl.tagName);
      if (prevFormSig !== nextFormSig && !typingInsideForm) renderForm();
      else if (mode === "film") renderFilmInfoBox(readForm().title);
    } finally {
      applyingSync = false;
    }
  }

  /* ── 이미지: 긴 변 1568px로 줄여 base64 보관 ───────────── */
  async function loadImages(files) {
    for (const file of files) {
      const url = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(file); });
      const img = await new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = url; });
      const s = Math.min(1, 1568 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      const out = c.toDataURL("image/jpeg", 0.85);
      images.push({ name: file.name, mediaType: "image/jpeg", data: out.split(",")[1], url: out });
    }
    renderThumbs();
  }

  /* ── 설정 ──────────────────────────────────────────────── */
  function openSettings() {
    $("#provider").value = settings.provider;
    $("#model").value = settings.model;
    $("#apiKey").value = settings.apiKey;
    $("#webSearch").checked = settings.webSearch;
    $("#fallback").checked = settings.fallback !== false;
    if (Sync) {
      const cfg = Sync.getConfig();
      $("#syncToken").value = cfg.token || "";
      $("#syncApiKey").checked = cfg.syncApiKey !== false;
      $("#syncStatusHint").textContent = cfg.token
        ? `연결됨${cfg.lastSyncAt ? " · 마지막 동기화 " + new Date(cfg.lastSyncAt).toLocaleTimeString() : ""}`
        : "GitHub 토큰을 입력하면 모든 기기에서 동일한 원고·시리즈·설정을 이어쓸 수 있습니다.";
    }
    fillModels(settings.provider, settings.model);
    $("#settings").showModal();
  }
  function readSettingsForm() {
    return {
      provider: $("#provider").value,
      model: $("#model").value.trim(),
      apiKey: $("#apiKey").value.trim(),
      webSearch: $("#webSearch").checked,
      fallback: $("#fallback").checked,
    };
  }
  function settingsChanged(nextSettings) {
    return ["provider", "model", "apiKey", "webSearch", "fallback"].some(
      k => nextSettings[k] !== (k === "fallback" ? settings.fallback !== false : settings[k])
    );
  }
  function saveSettings() {
    const nextSettings = readSettingsForm();
    if (settingsChanged(nextSettings)) {
      settings = nextSettings;
      store.set("settings", settings);
    }
    if (Sync) {
      const t = $("#syncToken").value.trim();
      const sa = $("#syncApiKey").checked;
      const prev = Sync.getConfig();
      Sync.setConfig({ token: t, syncApiKey: sa });
      if (t && t !== prev.token) Sync.connect(t, sa);
      else if (t) Sync.pushNow();
    }
    status("설정 저장");
  }

  /* ── 유틸 ──────────────────────────────────────────────── */
  function escapeHTML(s) { return String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
  let tId;
  function status(msg, sticky) { const el = $("#status"); el.textContent = msg; clearTimeout(tId); if (msg && !sticky) tId = setTimeout(() => (el.textContent = ""), 5000); }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); }
    catch { const t = document.createElement("textarea"); t.value = text; document.body.appendChild(t); t.select(); document.execCommand("copy"); t.remove(); }
  }

  /* ── 이벤트 ────────────────────────────────────────────── */
  $("#modes").addEventListener("click", e => {
    const b = e.target.closest("[data-mode]"); if (!b) return;
    mode = b.dataset.mode; store.set("mode", mode);
    renderTabs(); renderForm(); $("#audit").innerHTML = "";
  });
  $("#form").addEventListener("input", e => {
    if (e.target.matches("[data-wiki-key]") && activeSeriesId && Series) {
      const key = e.target.dataset.wikiKey;
      const val = e.target.value;
      const nextList = Series.updateWiki(getSeriesList(), activeSeriesId, { [key]: val });
      store.set("series", nextList);
      if (key === "relations" && $("#relList")) {
        const rels = Series.parseRelations(val);
        $("#relList").innerHTML = rels.map(r => r.raw
          ? `<li><span>${escapeHTML(r.raw)}</span></li>`
          : `<li><strong>${escapeHTML(r.from)}</strong><em>${escapeHTML(r.arrow)} (${escapeHTML(r.label)})</em><strong>${escapeHTML(r.to)}</strong></li>`
        ).join("");
      }
      return;
    }
    if (e.target.id === "seriesSelect") return;
    if (e.target.type === "file" || MODES[mode].kind !== "writer") return;
    const v = readForm();
    store.set("form." + mode, v);
    if (mode === "lit") renderStyleCard(v);
    if (mode === "film" && e.target.name === "title") renderFilmInfoBox(v.title);
  });
  $("#form").addEventListener("change", e => {
    if (e.target.id === "seriesSelect") {
      activeSeriesId = e.target.value;
      store.set("seriesActive", activeSeriesId, { localOnly: true });
      const s = getActiveSeries();
      if (s) {
        syncSeriesMetaToForm(s);
        const chs = s.chapters || [];
        if (chs.length) {
          const last = chs[chs.length - 1];
          activeChapterId = String(last.id);
          $("#output").value = last.text || "";
          lastLocalDraftAt = Date.now();
          store.set("draft", $("#output").value);
        } else {
          activeChapterId = "new";
        }
        store.set("chapterActive", activeChapterId, { localOnly: true });
        renderForm(); updateCount(); $("#audit").innerHTML = "";
        status(`${s.title} 불러옴`);
      } else {
        activeChapterId = "";
        store.set("chapterActive", "", { localOnly: true });
        renderForm();
      }
      return;
    }
    if (e.target.matches("[data-wiki-key]")) return;
    if (e.target.name === "images") return loadImages(e.target.files);
    if (MODES[mode].kind !== "writer") return;
    const v = readForm();
    store.set("form." + mode, v);
    if (mode === "lit") renderStyleCard(v);
    if (mode === "film" && e.target.name === "title" && v.title) ensureFilmInfo(v.title);
  });
  $("#form").addEventListener("click", async e => {
    const newSB = e.target.closest("#newSeriesBtn");
    if (newSB) { openSeriesDialog({ newOnly: true }); return; }

    const delSB = e.target.closest("#deleteSeriesBtn");
    if (delSB) {
      const s = getActiveSeries();
      if (!s) return;
      recordTombstone("series", s.id);
      store.set("series", getSeriesList().filter(x => String(x.id) !== String(s.id)));
      activeSeriesId = ""; activeChapterId = "";
      store.set("seriesActive", "", { localOnly: true });
      store.set("chapterActive", "", { localOnly: true });
      renderForm(); status(`시리즈 '${s.title}' 삭제됨`);
      return;
    }

    const delCh = e.target.closest("[data-del-ch]");
    if (delCh && Series && activeSeriesId) {
      const chId = delCh.dataset.delCh;
      recordTombstone("chapters", `${activeSeriesId}:${chId}`);
      const nextList = Series.deleteChapter(getSeriesList(), activeSeriesId, chId);
      store.set("series", nextList);
      if (String(activeChapterId) === String(chId)) {
        const s = getActiveSeries();
        const chs = s ? s.chapters || [] : [];
        activeChapterId = chs.length ? String(chs[chs.length - 1].id) : "new";
        store.set("chapterActive", activeChapterId, { localOnly: true });
      }
      renderForm(); status("장 삭제됨");
      return;
    }

    const chBtn = e.target.closest("[data-ch-id]");
    if (chBtn) {
      const s = getActiveSeries();
      const ch = s && (s.chapters || []).find(c => String(c.id) === String(chBtn.dataset.chId));
      if (ch) {
        activeChapterId = String(ch.id);
        store.set("chapterActive", activeChapterId, { localOnly: true });
        syncSeriesMetaToForm(s);
        $("#output").value = ch.text || "";
        lastLocalDraftAt = Date.now();
        store.set("draft", $("#output").value);
        renderForm(); updateCount(); runAudit();
        status(`${s.title} ${ch.no}장 불러옴`);
      }
      return;
    }

    const newCh = e.target.closest("#newChapterBtn");
    if (newCh) {
      const s = getActiveSeries();
      if (!s || !Series) return;
      activeChapterId = "new";
      store.set("chapterActive", "new", { localOnly: true });
      const cur = store.get("form.lit", {});
      cur.title = "";
      cur.draft = "";
      store.set("form.lit", cur);
      syncSeriesMetaToForm(s);
      $("#output").value = "";
      lastLocalDraftAt = Date.now();
      store.set("draft", "");
      renderForm(); updateCount(); $("#audit").innerHTML = "";
      status(`${s.title} ${Series.nextChapterNo(s)}장 작성 준비됨`);
      return;
    }

    const refWiki = e.target.closest("#refreshWikiBtn");
    if (refWiki && activeSeriesId) { await refreshSeriesWiki(activeSeriesId); return; }

    const copyWiki = e.target.closest("#copyWikiPromptBtn");
    if (copyWiki && Series) {
      const s = getActiveSeries();
      if (!s) return;
      const ch = (s.chapters || [])[s.chapters.length - 1] || null;
      await copy(Series.buildWikiSystem() + "\n\n=== 요청 ===\n" + Series.buildWikiUser(s, ch));
      const ws = $("#wikiStatus");
      if (ws) ws.textContent = "위키 갱신 프롬프트 복사됨";
      status("위키 갱신 프롬프트 복사됨");
      return;
    }

    const filmBtn = e.target.closest("#filmSearchBtn");
    if (filmBtn) {
      const v = readForm();
      if (!v.title) return status("작품명을 먼저 입력하세요.");
      await ensureFilmInfo(v.title, { force: true });
    }
  });
  $("#generate").addEventListener("click", generate);
  $("#copyPrompt").addEventListener("click", copyPrompt);
  $("#runAudit").addEventListener("click", runAudit);
  $("#copyOut").addEventListener("click", async () => { await copy($("#output").value); status("원고 복사됨"); });
  $("#download").addEventListener("click", download);
  $("#archive").addEventListener("click", archive);
  $("#saveSeries").addEventListener("click", () => openSeriesDialog());
  $("#sdSeries").addEventListener("change", () => {
    const sid = $("#sdSeries").value;
    const s = getSeriesList().find(x => String(x.id) === String(sid));
    $("#sdNewTitleRow").hidden = !!s;
    if (s && Series) {
      const nextNo = Series.nextChapterNo(s);
      $("#sdChapterNo").value = nextNo;
      $("#sdChapterTitle").value = `${nextNo}장`;
    } else {
      $("#sdChapterNo").value = 1;
    }
  });
  $("#saveSeriesConfirm").addEventListener("click", () => { commitSeriesDialog(); });
  $("#output").addEventListener("input", () => {
    lastLocalDraftAt = Date.now();
    updateCount();
    store.set("draft", $("#output").value);
  });
  $("#vaultList").addEventListener("click", e => {
    const o = e.target.closest("[data-open]"), d = e.target.closest("[data-del]");
    const list = store.get("vault", []);
    if (o) {
      const it = list.find(x => x.id === +o.dataset.open);
      if (it) {
        mode = fixMode(it.mode); store.set("mode", mode);
        renderTabs(); renderForm();
        $("#output").value = it.text;
        lastLocalDraftAt = Date.now();
        store.set("draft", it.text);
        updateCount(); runAudit();
      }
    }
    if (d) {
      recordTombstone("vault", d.dataset.del);
      store.set("vault", list.filter(x => x.id !== +d.dataset.del));
      renderVault();
    }
  });
  $("#openSettings").addEventListener("click", openSettings);
  $("#saveSettings").addEventListener("click", saveSettings);
  $("#syncBtn").addEventListener("click", () => {
    if (Sync && Sync.getConfig().token) Sync.syncNow({ quiet: false });
    else openSettings();
  });
  $("#connectSync").addEventListener("click", async () => {
    if (!Sync) return;
    const t = $("#syncToken").value.trim();
    if (!t) { $("#syncStatusHint").textContent = "GitHub 토큰(gist 권한)을 먼저 입력하세요."; return; }
    const nextSettings = readSettingsForm();
    if (settingsChanged(nextSettings)) {
      settings = nextSettings;
      store.set("settings", settings, { localOnly: true });
      touchMeta("settings");
    }
    $("#syncStatusHint").textContent = "GitHub 비공개 Gist 연결 및 동기화 중…";
    try {
      const r = await Sync.connect(t, $("#syncApiKey").checked);
      if (r.ok) {
        $("#provider").value = settings.provider;
        $("#model").value = settings.model;
        $("#apiKey").value = settings.apiKey;
        $("#webSearch").checked = settings.webSearch;
        $("#fallback").checked = settings.fallback !== false;
        fillModels(settings.provider, settings.model);
        $("#syncStatusHint").textContent = "동기화 완료 · 비공개 Gist가 모든 기기와 연동됩니다.";
      } else {
        $("#syncStatusHint").textContent = "동기화 실패: " + (r.error ? r.error.message : "토큰을 확인하세요.");
      }
    } catch (e) {
      $("#syncStatusHint").textContent = "동기화 실패: " + e.message;
    }
  });
  $("#copySyncLink").addEventListener("click", async () => {
    if (!Sync) return;
    const t = ($("#syncToken").value || "").trim().replace(/^["']|["']$/g, "");
    if (!t && !Sync.getConfig().token) {
      $("#syncStatusHint").textContent = "먼저 GitHub 토큰을 연결하세요.";
      return;
    }
    if (t && t !== Sync.getConfig().token) {
      Sync.setConfig({ token: t, syncApiKey: $("#syncApiKey").checked });
    }
    const url = Sync.buildSyncLink();
    if (!url) { $("#syncStatusHint").textContent = "먼저 GitHub 토큰을 연결하세요."; return; }
    await copy(url);
    $("#syncStatusHint").textContent = "연결 링크 복사됨 · 본인 기기(나와의 채팅 등)로 보내 열면 토큰 입력 없이 자동 동기화됩니다.";
    status("동기화 연결 링크 복사됨");
  });
  $("#showSyncQR").addEventListener("click", () => {
    const box = $("#syncQR");
    if (!Sync || !window.QR) return;
    if (!box.hidden) { box.hidden = true; box.innerHTML = ""; return; }
    const t = ($("#syncToken").value || "").trim().replace(/^["']|["']$/g, "");
    if (t && t !== Sync.getConfig().token) Sync.setConfig({ token: t, syncApiKey: $("#syncApiKey").checked });
    const url = Sync.buildSyncLink();
    if (!url) { $("#syncStatusHint").textContent = "먼저 GitHub 토큰을 연결하세요."; return; }
    try {
      box.innerHTML = window.QR.toSVG(url, { size: 220 }) + `<p class="hint">휴대폰 카메라로 찍어 열면 토큰 입력 없이 바로 동기화됩니다.</p>`;
      box.hidden = false;
    } catch (e) {
      $("#syncStatusHint").textContent = "QR 생성 실패: " + e.message;
    }
  });
  $("#settings").addEventListener("close", () => { const b = $("#syncQR"); if (b) { b.hidden = true; b.innerHTML = ""; } });
  $("#disconnectSync").addEventListener("click", () => {
    if (!Sync) return;
    Sync.disconnect();
    $("#syncToken").value = "";
    $("#syncStatusHint").textContent = "동기화 연결 해제됨 (로컬 데이터는 유지됩니다).";
  });
  $("#exportBackup").addEventListener("click", () => {
    if (!Sync) return;
    const json = Sync.exportBackup(getLocalSnapshot());
    const d = new Date().toISOString().slice(0, 10);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([json], { type: "application/json;charset=utf-8" }));
    a.download = `leecord-writer-backup-${d}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    $("#syncStatusHint").textContent = "백업 파일 저장됨 (API 키는 보안상 제외됨).";
  });
  $("#importBackup").addEventListener("click", () => $("#importFile").click());
  $("#importFile").addEventListener("change", async e => {
    const file = e.target.files && e.target.files[0];
    if (!file || !Sync) return;
    try {
      const text = await file.text();
      Sync.importBackup(text);
      $("#syncStatusHint").textContent = "백업 불러오기 · 병합 완료";
      status("백업 불러오기 완료");
    } catch (err) {
      $("#syncStatusHint").textContent = "불러오기 실패: " + err.message;
    } finally {
      e.target.value = "";
    }
  });

  // 모델 칸: 목록에서 고르거나 직접 입력 (datalist)
  function fillModels(provider, current) {
    const list = MODEL_OPTIONS[provider] || [];
    $("#modelList").innerHTML = list.map(([id, label]) => `<option value="${id}">${label}</option>`).join("");
    $("#model").placeholder = list[0]?.[0] || "";
    if (current !== undefined) $("#model").value = current || list[0]?.[0] || "";
    $("#fallbackRow").hidden = provider !== "gemini";
    $("#searchRow").hidden = provider !== "anthropic";
  }
  $("#provider").addEventListener("change", e => {
    const p = e.target.value;
    fillModels(p, (MODEL_OPTIONS[p] || [])[0]?.[0] || "");
  });

  // AI킬러 모듈과 공유: 다른 탭에서 쓴 원고를 바로 판별
  $("#toKiller").addEventListener("click", () => {
    mode = "killer"; store.set("mode", mode);
    renderTabs(); renderForm(); $("#audit").innerHTML = ""; updateCount();
    window.KillerUI.run();
  });
  window.LCW = {
    status,
    escapeHTML,
    updateCount,
    saveDraft: () => { lastLocalDraftAt = Date.now(); store.set("draft", $("#output").value); },
  };

  /* ── 시작 ──────────────────────────────────────────────── */
  renderTabs(); renderForm(); renderVault();
  $("#output").value = store.get("draft", "");
  updateCount();
  if (Sync) Sync.init({ getLocalSnapshot, applyMergedSnapshot, onStatus: updateSyncStatusUI });
  if (!SKILL["SKILL.md"]) status("assets/skill-data.js가 비어 있습니다. tools/build.py를 실행하세요.");
})();
