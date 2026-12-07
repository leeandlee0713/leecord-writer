/* AI킬러 탭 화면: 왼쪽에 판별 결과, 오른쪽 원고 칸의 글을 판별하고 아래에 문장별 의심도를 표시.
   판별 계산은 assets/aikiller.js, 모델은 assets/aikiller-model.js. */
(function () {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const pct = (p) => (Math.round(p * 1000) / 10).toFixed(1);

  function formHTML() {
    return `
      <label class="field"><span>판별할 글 붙여넣기</span><textarea id="killerPaste" rows="9" placeholder="판별할 글을 여기에 붙여 넣으세요. 붙여 넣으면 바로 판별합니다."></textarea></label>
      <label class="field"><span>또는 파일 열기 (.txt .md .docx)</span><input type="file" id="killerFile" accept=".txt,.md,.docx"></label>
      <label class="field"><span>언어</span><select id="killerLang"><option value="">자동</option><option value="ko">한국어</option><option value="en">영어</option></select></label>
      <p class="hint">붙여 넣은 글은 오른쪽 원고 칸으로 옮겨져 문장별로 표시됩니다. 원고 칸에 바로 붙여 넣거나, 다른 탭에서 쓴 원고를 그대로 판별해도 됩니다. 한국어 300자, 영어 80단어 이상일 때 더 정확합니다.</p>`;
  }

  function reset() {
    if ($("#killerResult")) $("#killerResult").innerHTML = "";
    const v = $("#killerView");
    if (v) { v.hidden = true; v.innerHTML = ""; }
  }

  function highlight(r) {
    const t = r.text;
    let html = "", pos = 0;
    for (const s of r.sentences) {
      html += esc(t.slice(pos, s.start));
      let inner = esc(t.slice(s.start, s.end));
      for (const c of s.cliches) inner = inner.split(esc(c)).join(`<u>${esc(c)}</u>`);
      const lvl = s.score == null ? 0 : s.score >= 0.8 ? 3 : s.score >= 0.65 ? 2 : s.score >= 0.5 ? 1 : 0;
      const title = s.score == null ? "문장이 적어 점수 없음" : `AI 의심도 ${Math.round(s.score * 100)}%`;
      html += `<span class="lv${lvl}" title="${title}">${inner}</span>`;
      pos = s.end;
    }
    return html + esc(t.slice(pos));
  }

  function render(r) {
    const m = r.metrics || {};
    const reasons = r.reasons.length
      ? `<ol class="reasons">${r.reasons.map(x => `<li><span>${esc(x.label)}</span><b>${x.toward} 쪽</b><em>${x.weight > 0 ? "+" : ""}${x.weight.toFixed(2)}</em></li>`).join("")}</ol>`
      : `<p class="hint">두드러진 근거가 없습니다.</p>`;
    const cl = r.cliches.length
      ? `<p class="cliches">${r.cliches.slice(0, 14).map(([p, k]) => `<span>${esc(p)} ×${k}</span>`).join("")}</p>`
      : `<p class="hint">발견되지 않았습니다.</p>`;
    const flagged = r.sentences.filter(s => s.score != null && s.score >= 0.65).length;
    $("#killerResult").innerHTML = `
      <div class="k-score"><span class="k-num">${pct(r.prob)}<small>%</small></span><span class="k-verdict">${esc(r.verdict)}</span></div>
      <div class="k-meter" role="img" aria-label="AI 작성 확률 ${pct(r.prob)}%"><i style="transform:scaleX(${r.prob.toFixed(4)})"></i></div>
      <div class="k-scale"><span>사람</span><span>판단 어려움</span><span>AI</span></div>
      <p class="k-meta">${r.lang === "ko" ? "한국어" : "영어"} 모델 · 의심 문장 ${flagged} / ${r.sentences.length}</p>
      <h3>판단 근거</h3>${reasons}
      <h3>AI 상투 표현</h3>${cl}
      <p class="k-note">${r.short ? "글이 짧아 신뢰도가 낮습니다. " : ""}확률은 참고용 추정치입니다. 사람 글을 AI로 잘못 판정할 수 있으니(${r.lang === "ko" ? "한국어" : "영어"} 검증에서 약 ${Math.round((m.human_false_positive || 0.18) * 100)}%) 이 결과만으로 단정하지 마세요. 검증 AUROC ${m.cv_auroc ?? "-"}.</p>`;
    const v = $("#killerView");
    v.innerHTML = `<p class="k-legend"><span class="lv3">진할수록</span> AI 의심 문장 · <u>밑줄</u> AI 상투 표현</p><div class="k-text">${highlight(r)}</div>`;
    v.hidden = false;
  }

  // 왼쪽 붙여넣기 칸의 글을 원고 칸으로 옮긴다
  function takePaste() {
    const box = $("#killerPaste");
    if (!box || !box.value.trim()) return;
    $("#output").value = box.value.trim();
    box.value = "";
    if (window.LCW) { window.LCW.updateCount(); window.LCW.saveDraft(); }
  }

  function run() {
    takePaste();
    const text = $("#output").value;
    const status = window.LCW ? window.LCW.status : () => {};
    try {
      const lang = ($("#killerLang") || {}).value || undefined;
      const r = window.AIKiller.analyze(text, lang);
      render(r);
      status("판별 완료");
    } catch (e) {
      if ($("#killerResult")) $("#killerResult").innerHTML = "";
      reset();
      status(e.message, true);
    }
  }

  /* ── .docx 읽기 (zip 안의 word/document.xml 을 브라우저 내장 압축 해제로 읽음) ── */
  async function docxText(buf) {
    const dv = new DataView(buf), u8 = new Uint8Array(buf);
    let eocd = -1;
    for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 66000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error("docx 파일을 읽을 수 없습니다.");
    let p = dv.getUint32(eocd + 16, true);
    const n = dv.getUint16(eocd + 10, true);
    for (let k = 0; k < n; k++) {
      const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true);
      const nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true);
      const off = dv.getUint32(p + 42, true);
      const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nl));
      if (name === "word/document.xml") {
        const start = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true);
        let data = u8.subarray(start, start + csize);
        if (method === 8) data = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
        const xml = new DOMParser().parseFromString(new TextDecoder().decode(data), "application/xml");
        const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
        return [...xml.getElementsByTagNameNS(W, "p")].map(pp => [...pp.getElementsByTagNameNS(W, "t")].map(t => t.textContent).join("")).filter(x => x.trim()).join("\n");
      }
      p += 46 + nl + xl + cl;
    }
    throw new Error("docx 안에서 본문을 찾지 못했습니다.");
  }

  document.addEventListener("change", async (e) => {
    if (e.target.id !== "killerFile" || !e.target.files[0]) return;
    const f = e.target.files[0];
    try {
      const text = f.name.toLowerCase().endsWith(".docx") ? await docxText(await f.arrayBuffer()) : await f.text();
      $("#output").value = text;
      if (window.LCW) { window.LCW.updateCount(); window.LCW.saveDraft(); }
      run();
    } catch (err) { if (window.LCW) window.LCW.status(err.message, true); }
  }, true);

  document.addEventListener("paste", (e) => {
    if (e.target.id === "killerPaste") setTimeout(run, 0);
  }, true);

  window.KillerUI = { formHTML, run, reset };
})();
