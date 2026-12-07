/* Lee.cord Writer — 02 문학 시리즈 관리 · 챕터(1장, 2장…) 저장 · 자동 위키(개요) 생성
   - 스토리 구성, 챕터별 스토리, 현재 진행상황, 인물들, 배경, 인물관계도를 자동 관리한다.
   - Node 환경에서는 module.exports 로도 불러올 수 있다. */
(function (root) {
  "use strict";

  const WIKI_FIELDS = [
    ["premise", "스토리 구성", "전체 플롯, 핵심 갈등, 작품의 주제의식과 톤"],
    ["chapterSummaries", "챕터별 스토리", "1장 [제목]: 요약 … 형태로 챕터별 줄거리"],
    ["progress", "현재 진행상황", "현재 작중 시간·장소, 직전 사건 결과, 미회수 복선, 다음 장 과제"],
    ["characters", "인물들", "인물별 이름·직업/역할·성격 결함·말버릇·현재 상태"],
    ["setting", "배경", "시대·공간·세계관 규칙·중요 소품"],
    ["relations", "인물관계도", "인물A ──(관계·감정·갈등)──▶ 인물B (한 줄에 한 관계)"],
  ];

  function emptyWiki() {
    return { premise: "", chapterSummaries: "", progress: "", characters: "", setting: "", relations: "", updatedAt: 0 };
  }

  function createSeries(meta, now) {
    now = now || Date.now();
    return {
      id: now,
      title: String((meta && meta.title) || "새 시리즈").trim() || "새 시리즈",
      style: (meta && meta.style) || "",
      genre: (meta && meta.genre) || "",
      pov: (meta && meta.pov) || "",
      signature: (meta && meta.signature) || "",
      styleSample: (meta && meta.styleSample) || "",
      createdAt: now,
      updatedAt: now,
      wiki: emptyWiki(),
      chapters: [],
    };
  }

  function nextChapterNo(series) {
    if (!series || !series.chapters || !series.chapters.length) return 1;
    return Math.max(...series.chapters.map(c => Number(c.no) || 0)) + 1;
  }

  function saveChapter(seriesList, seriesId, payload, now) {
    now = now || Date.now();
    const list = (seriesList || []).map(s => Object.assign({}, s, { chapters: (s.chapters || []).map(c => Object.assign({}, c)) }));
    const idx = list.findIndex(s => String(s.id) === String(seriesId));
    if (idx === -1) throw new Error("시리즈를 찾을 수 없습니다.");
    const s = list[idx];
    if (payload.meta) {
      for (const k of ["style", "genre", "pov", "signature", "styleSample"]) {
        if (payload.meta[k] !== undefined) s[k] = payload.meta[k];
      }
      if (payload.meta.seriesTitle) s.title = payload.meta.seriesTitle.trim();
    }

    const no = Math.max(1, Number(payload.no) || nextChapterNo(s));
    const text = String(payload.text || "");
    const firstLine = (text.split("\n").find(l => l.trim()) || "").trim().slice(0, 50);
    const chTitle = String(payload.title || "").trim() || firstLine || `${no}장`;

    let ch = null;
    if (payload.chapterId != null) {
      ch = s.chapters.find(c => String(c.id) === String(payload.chapterId));
    }
    if (!ch) {
      ch = s.chapters.find(c => Number(c.no) === no);
    }
    if (ch) {
      ch.no = no;
      ch.title = chTitle;
      ch.text = text;
      if (payload.summary !== undefined) ch.summary = payload.summary;
      ch.updatedAt = now;
    } else {
      ch = { id: now, no, title: chTitle, text, summary: payload.summary || "", updatedAt: now };
      s.chapters.push(ch);
    }
    s.chapters.sort((a, b) => (Number(a.no) || 0) - (Number(b.no) || 0) || (Number(a.id) || 0) - (Number(b.id) || 0));
    s.updatedAt = now;
    return { list, series: s, chapter: ch };
  }

  function deleteChapter(seriesList, seriesId, chapterId, now) {
    now = now || Date.now();
    const list = (seriesList || []).map(s => {
      if (String(s.id) !== String(seriesId)) return s;
      return Object.assign({}, s, {
        updatedAt: now,
        chapters: (s.chapters || []).filter(c => String(c.id) !== String(chapterId)),
      });
    });
    return list;
  }

  function updateWiki(seriesList, seriesId, patch, now) {
    now = now || Date.now();
    return (seriesList || []).map(s => {
      if (String(s.id) !== String(seriesId)) return s;
      const wiki = Object.assign(emptyWiki(), s.wiki || {}, patch, { updatedAt: now });
      return Object.assign({}, s, { wiki, updatedAt: now });
    });
  }

  /* ── 자동 위키(개요) 생성 프롬프트 & 파서 ──────────────── */
  function buildWikiSystem() {
    return [
      "너는 소설 시리즈의 설정집(위키)을 정리하는 전문 편집자다.",
      "기존 시리즈 위키와 새로 작성된 장(챕터) 원고를 읽고, 다음 장을 어긋남 없이 이어 쓸 수 있도록 시리즈 개요(위키)를 최신 상태로 갱신해라.",
      "반드시 아래 7개 키를 가진 유효한 JSON 객체 하나만 출력하라. 설명, 머리말, 마크다운 목록 장식은 금지한다.",
      "",
      "{",
      '  "chapterSummary": "이번 장 핵심 사건과 감정/관계 변화 2~3문장 요약",',
      '  "premise": "스토리 구성: 전체 플롯 방향, 핵심 갈등 축, 주제와 톤",',
      '  "chapterSummaries": "1장 [제목]: 요약\\n2장 [제목]: 요약 (누적 챕터별 스토리)",',
      '  "progress": "현재 진행상황: 작중 시간·장소, 직전 사건의 물리적 결과, 미회수 복선/떡밥, 다음 장에서 다룰 과제",',
      '  "characters": "인물들: 각 인물의 이름·직업/역할·성격/결핍·말투/버릇·현재 물리적/심리적 상태 (줄바꿈 구분)",',
      '  "setting": "배경: 시대·공간 구조·세계관 규칙·중요 소품과 현재 위치",',
      '  "relations": "인물A ──(관계·감정·이해관계)──▶ 인물B\\n인물B ──(태도·비밀)──▶ 인물A (한 줄에 한 관계씩)"',
      "}",
      "",
      "주의: 원고에 없는 사실을 지어내지 말고, 기존 위키의 유효한 설정은 유지하면서 이번 장에서 새로 드러나거나 바뀐 사실(부상, 이동, 획득한 소품, 깨진 비밀, 시간 경과)을 정확히 갱신하라.",
    ].join("\n");
  }

  function buildWikiUser(series, targetChapter) {
    const w = (series && series.wiki) || emptyWiki();
    const lines = [
      `시리즈 제목: ${series.title}`,
      `작문 스타일: ${series.style || "미지정"} / 소재·장르: ${series.genre || "미지정"} / 시점: ${series.pov || "미지정"}`,
      "",
      "=== 기존 위키 ===",
    ];
    for (const [k, label] of WIKI_FIELDS) {
      if (w[k]) lines.push(`[${label}]\n${w[k]}`);
    }
    const chList = (series.chapters || []).map(c => `${c.no}장 [${c.title}]: ${c.summary || "(요약 없음)"}`).join("\n");
    if (chList) lines.push("", "=== 현재 저장된 챕터 목록 ===", chList);
    if (targetChapter) {
      lines.push("", `=== 방금 저장된 ${targetChapter.no}장 (${targetChapter.title}) 원고 ===`, targetChapter.text || "");
    }
    return lines.join("\n");
  }

  function parseWikiResponse(raw) {
    const txt = String(raw || "").trim();
    if (!txt) throw new Error("위키 응답이 비어 있습니다.");
    const candidates = [];
    const fence = txt.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fence) candidates.push(fence[1].trim());
    const start = txt.indexOf("{");
    const end = txt.lastIndexOf("}");
    if (start !== -1 && end > start) candidates.push(txt.slice(start, end + 1));

    for (const c of candidates) {
      try {
        const obj = JSON.parse(c);
        if (obj && typeof obj === "object" && (obj.premise || obj.characters || obj.progress || obj.relations)) {
          return {
            chapterSummary: String(obj.chapterSummary || "").trim(),
            premise: String(obj.premise || "").trim(),
            chapterSummaries: String(obj.chapterSummaries || "").trim(),
            progress: String(obj.progress || "").trim(),
            characters: String(obj.characters || "").trim(),
            setting: String(obj.setting || "").trim(),
            relations: String(obj.relations || "").trim(),
          };
        }
      } catch {}
    }

    // 섹션 헤더 폴백 파싱
    const out = emptyWiki();
    const map = [
      ["premise", /스토리\s*구성/],
      ["chapterSummaries", /챕터별\s*스토리/],
      ["progress", /현재\s*진행상황/],
      ["characters", /인물들/],
      ["setting", /배경/],
      ["relations", /인물관계도/],
    ];
    let cur = null;
    for (const line of txt.split("\n")) {
      const hit = map.find(([, re]) => re.test(line) && line.length < 30);
      if (hit) { cur = hit[0]; continue; }
      if (cur) out[cur] = (out[cur] ? out[cur] + "\n" : "") + line;
    }
    for (const [k] of WIKI_FIELDS) out[k] = out[k].trim();
    if (!WIKI_FIELDS.some(([k]) => out[k])) throw new Error("위키 JSON 파싱에 실패했습니다.");
    return out;
  }

  function fallbackLocalWiki(series) {
    const chs = series.chapters || [];
    const last = chs[chs.length - 1];
    const w = series.wiki || emptyWiki();
    const chapterSummaries = chs.map(c => {
      if (c.summary) return `${c.no}장 [${c.title}]: ${c.summary}`;
      const body = (c.text || "").split("\n").slice(1).join(" ").replace(/\s+/g, " ").trim();
      return `${c.no}장 [${c.title}]: ${body.slice(0, 110)}${body.length > 110 ? "…" : ""}`;
    }).join("\n");

    let progress = w.progress;
    if (last) {
      const tail = (last.text || "").trim().slice(-140).replace(/\s+/g, " ");
      progress = `${last.no}장 '${last.title}' 까지 작성 완료 (${last.text.length.toLocaleString()}자). 직전 끝부분: "${tail}"`;
    }

    return {
      premise: w.premise || `${series.title} (${series.style || "기본"} · ${series.genre || "자유"})`,
      chapterSummaries: chapterSummaries || w.chapterSummaries || "",
      progress: progress || "",
      characters: w.characters || "",
      setting: w.setting || "",
      relations: w.relations || "",
    };
  }

  function parseRelations(text) {
    const lines = String(text || "").split("\n").map(l => l.trim()).filter(Boolean);
    return lines.map(line => {
      let m = line.match(/^(.+?)\s*──+\((.+?)\)──+[▶>]\s*(.+)$/);
      if (m) return { from: m[1].trim(), label: m[2].trim(), to: m[3].trim(), arrow: "→" };
      m = line.match(/^(.+?)\s*(?:->|→|↔)\s*(.+?)(?:\s*[:：]\s*(.+))?$/);
      if (m) return { from: m[1].trim(), label: (m[3] || "").trim(), to: m[2].trim(), arrow: line.includes("↔") ? "↔" : "→" };
      return { raw: line };
    });
  }

  function buildSeriesContext(series, nextNo) {
    if (!series) return "";
    const w = series.wiki || emptyWiki();
    const targetNo = nextNo || nextChapterNo(series);
    const chs = series.chapters || [];
    const prev = chs.filter(c => Number(c.no) < targetNo).slice(-1)[0] || chs[chs.length - 1];
    const lines = [
      `=== [시리즈 연재 컨텍스트: ${series.title} · 이번 작성 대상 ${targetNo}장] ===`,
      "아래 위키(개요)와 직전 장 끝부분의 시간선·공간·인물 상태·말투·복선을 반드시 이어받아 작성하라.",
    ];
    for (const [k, label] of WIKI_FIELDS) {
      if (w[k]) lines.push(`[${label}]\n${w[k]}`);
    }
    if (prev && prev.text) {
      const tail = prev.text.trim().slice(-1500);
      lines.push(`[직전 ${prev.no}장 (${prev.title}) 끝부분 — 시점·시제·호칭 계승용]\n${tail}`);
    }
    return lines.join("\n\n");
  }

  const api = {
    WIKI_FIELDS,
    emptyWiki,
    createSeries,
    nextChapterNo,
    saveChapter,
    deleteChapter,
    updateWiki,
    buildWikiSystem,
    buildWikiUser,
    parseWikiResponse,
    fallbackLocalWiki,
    parseRelations,
    buildSeriesContext,
  };

  root.LitSeries = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
