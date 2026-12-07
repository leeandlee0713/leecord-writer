/* Lee.cord Writer — auto-editorial-writer 스킬로 원고를 만드는 개인용 페이지.
   - 스킬 원문: skill/auto-editorial-writer/  (tools/build.py 가 assets/skill-data.js 로 묶음)
   - 모드·입력 칸 정의: 아래 MODES
   - 모델 호출: callAnthropic / callOpenAI */
(function () {
  "use strict";

  const $ = (s) => document.querySelector(s);
  const SKILL = window.SKILL || {};
  const store = {
    get(k, d) { try { const v = localStorage.getItem("lcw." + k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem("lcw." + k, JSON.stringify(v)); } catch {} },
  };

  /* ── 모드 정의 ─────────────────────────────────────────── */
  const VOICE = "references/leecord-voice.md";
  const DEAI = "references/de-ai-patterns.md";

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
      no: "02", tab: "문학", kind: "soon",
      desc: "시·소설·수필 등 문학 원고 작성 기능을 준비하고 있습니다.",
      fields: [],
    },
    film: {
      no: "03", skill: 2, kind: "writer",
      tab: "영화평론",
      desc: "이동진식 분석의 뼈대와 비유에 Lee.cord 블로그 문체·형식을 입힌 영화 리뷰.",
      refs: ["references/mode2-film-criticism-leecord.md", VOICE, DEAI],
      range: () => [2500, 4500],
      fields: [
        { id: "title", label: "작품명", type: "text", required: true, ph: "예) 어쩔 수가 없다" },
        { row: [
          { id: "director", label: "감독", type: "text" },
          { id: "writer", label: "각본", type: "text" },
        ] },
        { row: [
          { id: "release", label: "방영/개봉일", type: "text", ph: "2025년 9월 24일" },
          { id: "runtime", label: "러닝타임(분)", type: "number" },
        ] },
        { row: [
          { id: "origin", label: "원작", type: "text" },
          { id: "watched", label: "시청일", type: "text", ph: "2025.10.16 (목)" },
        ] },
        { id: "notes", label: "인상 깊은 장면 · 메모", type: "textarea", rows: 7, ph: "오프닝 쇼트, 반복되는 소품, 음악, 불편했던 점, 비교하고 싶은 작품…" },
        { row: [
          { id: "rating", label: "평점 (/5)", type: "text", ph: "4" },
          { id: "spoiler", label: "스포일러", type: "select", options: ["포함", "미포함"] },
        ] },
      ],
    },
    youth: {
      no: "04", skill: 3, kind: "writer",
      tab: "기사",
      desc: "유·청소년 축구팀 보도·기획 기사. 확인되지 않은 스코어·진학처·인용은 지어내지 않고 슬롯으로 남깁니다.",
      refs: ["references/mode3-youth-football-news.md", DEAI],
      range: (v) => (/C|D/.test(v.kind || "") ? [1300, 1800] : [800, 1200]),
      fields: [
        { id: "team", label: "팀명 · 연령대", type: "text", required: true, ph: "예) FC대구 U-15" },
        { id: "kind", label: "기사 유형", type: "select", options: [
          "A. 선수 진학·스카우트", "B. 대회 우승·입상", "C. 새 시즌 전망", "D. 감독·지도자 인터뷰",
        ] },
        { id: "event", label: "대회 · 주제", type: "text", ph: "예) 2026 추계 유소년 연맹전" },
        { id: "facts", label: "확인된 사실", type: "textarea", rows: 6, ph: "일시, 장소, 스코어, 상대팀, 진학처, 선수 이름 등" },
        { id: "quote", label: "감독 · 지도자 코멘트 (원문)", type: "textarea", rows: 3 },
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
    if (old && !store.get("form." + id, null)) store.set("form." + id, old);
  }
  const fixMode = (m) => (MODES[m] ? m : LEGACY[m] || "news");

  /* ── 상태 ──────────────────────────────────────────────── */
  let mode = fixMode(store.get("mode", "news"));
  const sm = () => MODES[mode].skill || 0; // 스킬 Mode 번호
  let images = []; // {name, mediaType, data(base64), url}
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

  function renderForm() {
    const m = MODES[mode];
    const values = store.get("form." + mode, {});
    $("#modeDesc").textContent = m.desc;
    $("#form").innerHTML = m.kind === "killer" ? window.KillerUI.formHTML()
      : m.kind === "soon" ? `<p class="soon">준비중</p>`
      : m.fields.map(f =>
        f.row ? `<div class="row">${f.row.map(x => fieldHTML(x, values)).join("")}</div>` : fieldHTML(f, values)
      ).join("");
    document.body.dataset.kind = m.kind;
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

  function buildSystem() {
    const m = MODES[mode];
    const parts = [
      "너는 아래 auto-editorial-writer 스킬을 그대로 따르는 원고 작성자다. 이번 요청의 모드는 Mode " + sm() + "이다.",
      "=== SKILL.md ===\n" + stripFrontmatter(SKILL["SKILL.md"] || ""),
      ...m.refs.map(r => `=== ${r} ===\n` + (SKILL[r] || "")),
      [
        "=== 출력 규칙 (웹사이트 전용) ===",
        "- 완성된 원고만 출력한다. 인사말, 작업 설명, 코드블록(```)을 쓰지 않는다.",
        "- 셸이 없으므로 스크립트를 실행하지 말고, 스킬의 점검표를 스스로 적용한 뒤 출력한다.",
        "- 자료에 링크(URL)만 있으면 그 페이지를 읽은 것처럼 쓰지 말고, 확인되지 않은 구체적 사실은 [확인 필요]로 남긴다.",
        "- 사용자가 준 자료나 검색으로 확인되지 않은 사실(날짜, 스코어, 인용, 수치)은 지어내지 말고 [확인 필요: 항목]으로 남긴다.",
        sm() === 1 ? "- 첫 줄에 제목 한 줄, 빈 줄, 이어서 소제목 없는 산문 본문을 쓴다." : "",
        sm() === 1 ? "- '초안'이 있으면 그 논지·사실·핵심 표현을 살려 스킬 규칙대로 다시 쓴다. 초안에 없는 사실을 새로 지어내지 않는다." : "",
        sm() === 2 ? "- mode2 템플릿의 블로그 서식을 그대로 쓰되, 마크다운 기호(#, **)는 쓰지 않는다. 소제목은 그냥 한 줄로 쓴다." : "",
        sm() === 3 ? "- 본문 뒤에 '---' 한 줄을 두고 추천 헤드라인 3안, 부제 1안, 요약 리드박스(3줄)를 붙인다." : "",
        sm() === 4 ? "- 첨부 이미지를 직접 읽어 이미지 속 글자와 장면을 반영한다. 이미지가 없으면 캡션과 입력 글자만 근거로 쓴다." : "",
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
    if (sm() === 2 && !v.rating) lines.push("평점: 원고 내용에 맞게 제안");
    if (sm() === 4 && images.length) lines.push(`첨부 이미지: ${images.length}장`);
    lines.push("", `목표 분량: ${lo.toLocaleString()}~${hi.toLocaleString()}자 (공백 포함)`);
    return lines.join("\n");
  }

  /* ── 모델 호출 ─────────────────────────────────────────── */
  async function callAnthropic(system, user) {
    const content = images.map(i => ({ type: "image", source: { type: "base64", media_type: i.mediaType, data: i.data } }));
    content.push({ type: "text", text: user });
    const body = { model: settings.model || "claude-sonnet-5-5", max_tokens: 16000, system, messages: [{ role: "user", content }] };
    if (settings.webSearch && (sm() === 1 || sm() === 2 || sm() === 3))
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
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error?.message || res.status);
    return {
      text: (data.content || []).filter(b => b.type === "text").map(b => b.text).join(""),
      truncated: data.stop_reason === "max_tokens",
    };
  }

  async function callOpenAI(system, user) {
    const content = [{ type: "text", text: user }, ...images.map(i => ({ type: "image_url", image_url: { url: `data:${i.mediaType};base64,${i.data}` } }))];
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer " + settings.apiKey },
      body: JSON.stringify({ model: settings.model || "gpt-5", messages: [{ role: "system", content: system }, { role: "user", content }] }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error?.message || res.status);
    return { text: data.choices?.[0]?.message?.content || "", truncated: data.choices?.[0]?.finish_reason === "length" };
  }

  async function callGemini(system, user, model) {
    const parts = images.map(i => ({ inline_data: { mime_type: i.mediaType, data: i.data } }));
    parts.push({ text: user });
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": settings.apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts }],
        generationConfig: { maxOutputTokens: 32768 }, // 생각(thinking) 토큰도 이 한도에 포함되므로 넉넉히
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      const err = new Error(data?.error?.message || res.status);
      err.status = res.status;
      throw err;
    }
    const cand = data.candidates?.[0] || {};
    const text = (cand.content?.parts || []).filter(p => p.text && !p.thought).map(p => p.text).join("");
    const reason = cand.finishReason || "UNKNOWN";
    if (!text && reason !== "MAX_TOKENS") throw new Error(`빈 응답입니다 (${reason}).`);
    return { text, truncated: reason !== "STOP" };
  }

  // 유료 전용 모델이 무료 키로 막혔을 때 나는 오류인지 판별
  function isPaidOnlyError(e) {
    return [403, 429].includes(e.status) || /quota|billing|free tier|RESOURCE_EXHAUSTED|PERMISSION_DENIED|not (found|supported)/i.test(e.message);
  }

  async function callOnce(system, user, model) {
    if (settings.provider === "openai") return callOpenAI(system, user);
    if (settings.provider !== "gemini") return callAnthropic(system, user);
    try {
      return await callGemini(system, user, model);
    } catch (e) {
      if (!settings.fallback || model === FREE_FALLBACK || !isPaidOnlyError(e)) throw e;
      const r = await callGemini(system, user, FREE_FALLBACK);
      r.note = `${model} 사용 불가 → 무료 모델 ${FREE_FALLBACK}로 작성`;
      return r;
    }
  }

  // 응답이 한도 초과 등으로 잘리면 한 번 자동으로 다시 요청한다
  async function callModel(system, user) {
    const model = settings.model || (MODEL_OPTIONS[settings.provider] || [])[0]?.[0];
    let r = await callOnce(system, user, model);
    if (r.truncated) {
      status("응답이 중간에 잘려 다시 요청합니다…", true);
      const again = await callOnce(system, user, model);
      if (!again.truncated || again.text.length > r.text.length) r = again;
    }
    if (r.truncated) r.note = "응답이 중간에 잘렸습니다. ‘원고 작성’을 다시 눌러 주세요.";
    return r;
  }

  function clean(text) {
    return text.replace(/^```[a-z]*\n?|```$/gim, "").replace(/\n{3,}/g, "\n\n").trim();
  }

  /* ── 동작 ──────────────────────────────────────────────── */
  function validate(v) {
    const miss = allFields(MODES[mode]).filter(f => f.required && !v[f.id]);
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
    try {
      const system = buildSystem(), user = buildUser(v);
      const { text, note } = await callModel(system, user);
      $("#output").value = clean(text);
      updateCount(); runAudit();
      if (linkWarning) $("#audit").insertAdjacentHTML("afterbegin", `<li class="WARN"><b>WARN</b><span>자료 칸에 링크만 있습니다. 모델은 링크를 열어 읽지 못하니, 필요한 본문을 붙여 넣어야 사실관계가 정확해집니다.</span></li>`);
      status(note || "작성 완료", !!note);
    } catch (e) {
      status("오류: " + e.message, true);
    } finally {
      clearInterval(timer);
      btn.disabled = false; btn.textContent = "원고 작성";
    }
  }

  async function copyPrompt() {
    if (MODES[mode].kind !== "writer") return;
    const v = readForm();
    if (!validate(v)) return;
    const text = buildSystem() + "\n\n=== 요청 ===\n" + buildUser(v);
    await copy(text);
    status(images.length ? "프롬프트 복사됨 · 이미지는 채팅창에 따로 첨부하세요" : "프롬프트 복사됨");
  }

  function runAudit() {
    if (MODES[mode].kind === "killer") return window.KillerUI.run();
    if (MODES[mode].kind !== "writer") return;
    const text = $("#output").value;
    const range = MODES[mode].range(readForm());
    const res = window.auditManuscript(text, sm(), { range });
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

  function archive() {
    const text = $("#output").value;
    if (!text.trim()) return status("보관할 원고가 없습니다.");
    const list = store.get("vault", []);
    list.unshift({ id: Date.now(), mode, title: firstLine(), text });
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
    fillModels(settings.provider, settings.model);
    $("#settings").showModal();
  }
  function saveSettings() {
    settings = {
      provider: $("#provider").value,
      model: $("#model").value.trim(),
      apiKey: $("#apiKey").value.trim(),
      webSearch: $("#webSearch").checked,
      fallback: $("#fallback").checked,
    };
    store.set("settings", settings);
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
    if (e.target.type === "file" || MODES[mode].kind !== "writer") return;
    store.set("form." + mode, readForm());
  });
  $("#form").addEventListener("change", e => { if (e.target.name === "images") loadImages(e.target.files); });
  $("#generate").addEventListener("click", generate);
  $("#copyPrompt").addEventListener("click", copyPrompt);
  $("#runAudit").addEventListener("click", runAudit);
  $("#copyOut").addEventListener("click", async () => { await copy($("#output").value); status("원고 복사됨"); });
  $("#download").addEventListener("click", download);
  $("#archive").addEventListener("click", archive);
  $("#output").addEventListener("input", () => { updateCount(); store.set("draft", $("#output").value); });
  $("#vaultList").addEventListener("click", e => {
    const o = e.target.closest("[data-open]"), d = e.target.closest("[data-del]");
    const list = store.get("vault", []);
    if (o) {
      const it = list.find(x => x.id === +o.dataset.open);
      if (it) { mode = fixMode(it.mode); store.set("mode", mode); renderTabs(); renderForm(); $("#output").value = it.text; updateCount(); runAudit(); }
    }
    if (d) { store.set("vault", list.filter(x => x.id !== +d.dataset.del)); renderVault(); }
  });
  $("#openSettings").addEventListener("click", openSettings);
  $("#saveSettings").addEventListener("click", saveSettings);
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
  window.LCW = { status, escapeHTML, updateCount, saveDraft: () => store.set("draft", $("#output").value) };

  /* ── 시작 ──────────────────────────────────────────────── */
  renderTabs(); renderForm(); renderVault();
  $("#output").value = store.get("draft", "");
  updateCount();
  if (!SKILL["SKILL.md"]) status("assets/skill-data.js가 비어 있습니다. tools/build.py를 실행하세요.");
})();
