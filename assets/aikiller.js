/* AI킬러 — AI 작성 글 판별기 (브라우저에서 바로 동작, 서버·외부 전송 없음)
   - 특징: 문장 길이의 들쭉날쭉함(GPTZero), 어휘 다양성·반복(GLTR 계열), 한국어 띄어쓰기·쉼표·어미 패턴(KatFishNet, ACL 2025),
           AI 상투 표현 사전
   - 모델: 공개 데이터셋(KatFish 한국어, Ghostbuster 영어)으로 학습한 로지스틱 회귀 + 그래디언트 부스팅 (assets/aikiller-model.js)
   - 학습: tools/train_aikiller.py (이 파일의 extract 함수를 Node로 그대로 불러 같은 특징으로 학습)
   이 파일의 특징 계산을 바꾸면 반드시 tools/train_aikiller.py 로 모델을 다시 만드세요. */
(function (root) {
  "use strict";

  const HANGUL = /[가-힣]/g;
  const LATIN = /[A-Za-z]/g;
  const WORD = /[가-힣A-Za-z0-9']+/g;

  const EN_CLICHES = ["delve", "tapestry", "testament to", "in today's fast-paced", "in today's digital", "ever-evolving",
    "navigating the", "navigate the complexities", "it's important to note", "it is important to note", "it is worth noting",
    "it's worth noting", "in conclusion", "in summary", "overall,", "furthermore", "moreover", "additionally", "crucial role",
    "pivotal", "underscores", "showcasing", "intricate", "multifaceted", "nuanced", "realm", "embark", "foster", "leverage",
    "seamless", "robust", "comprehensive", "holistic", "paramount", "meticulous", "unwavering", "resonate", "vibrant",
    "myriad", "plethora", "commendable", "notably", "serves as a", "stands as a", "when it comes to", "unlock the",
    "harness the power", "elevate", "invaluable", "insightful", "groundbreaking", "game-changer", "dive into",
    "i hope this", "feel free to", "as an ai"];

  const KO_CLICHES = ["결론적으로", "요약하자면", "종합적으로", "종합해 보면", "다양한 측면", "중요한 역할을 합니다",
    "중요한 역할을 한다", "중요한 역할을 하고", "핵심적인 역할", "필수적인 요소", "필수적입니다", "매우 중요합니다",
    "매우 중요하다", "고려해야 합니다", "고려해야 한다", "기여할 수 있습니다", "기여할 수 있다", "도움이 될 수 있습니다",
    "도움이 될 것입니다", "도움이 될 것이다", "긍정적인 영향을", "부정적인 영향을", "지속 가능한", "균형을 맞추",
    "균형 잡힌", "다각적인", "효과적으로", "체계적으로", "적극적으로", "이를 통해", "이러한 점에서", "이와 같이",
    "이처럼", "뿐만 아니라", "나아가", "궁극적으로", "무엇보다도", "첫째,", "둘째,", "셋째,", "마지막으로,", "한편,",
    "또한,", "따라서,", "그러므로,", "살펴보겠습니다", "알아보겠습니다", "말씀드리겠습니다", "도움이 되셨길",
    "궁금한 점이 있으면", "다음과 같습니다", "다음과 같은", "정리하면", "시사하는 바가", "시사점", "의미 있는",
    "모색해야", "노력이 필요합니다", "노력이 필요하다", "함께 노력", "사회 전반", "개인과 사회", "우리 모두",
    "더 나은 미래", "밝은 미래", "근간을 흔들", "취지를 무색", "심각한 우려", "면밀히 살펴", "새로운 지평",
    "중대한 기로", "귀추가 주목", "앞으로의 행보", "단순한", "에 있어서"];

  const KO_CONNECTIVES = ["또한", "그러나", "하지만", "따라서", "그러므로", "이러한", "이를", "이처럼", "결론적으로",
    "특히", "더불어", "나아가", "한편", "즉", "게다가", "물론", "반면", "궁극적으로", "첫째", "둘째", "셋째",
    "마지막으로", "요약하자면", "종합하면", "결국"];

  const count = (s, re) => (s.match(re) || []).length;
  const div = (a, b, d = 0) => (b ? a / b : d);
  function stats(xs) {
    if (!xs.length) return [0, 0];
    const m = xs.reduce((a, b) => a + b, 0) / xs.length;
    return [m, Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length)];
  }
  function occurrences(hay, needle) {
    let n = 0, i = 0;
    while ((i = hay.indexOf(needle, i)) !== -1) { n++; i += needle.length; }
    return n;
  }

  function detectLang(text) {
    const h = count(text, HANGUL), l = count(text, LATIN);
    return h > 0 && h >= l * 0.5 ? "ko" : "en";
  }

  function splitSentences(text) {
    return text.trim().split(/(?<=[.!?。？！…])\s+|\n+/).map(s => s.trim()).filter(Boolean);
  }

  function findCliches(text, lang) {
    const low = text.toLowerCase();
    const out = [];
    for (const p of lang === "ko" ? KO_CLICHES : EN_CLICHES) {
      const k = occurrences(low, p.toLowerCase());
      if (k) out.push([p, k]);
    }
    return out;
  }

  function mattr(tokens, w = 50) {
    if (tokens.length < 2) return 0;
    if (tokens.length <= w) return new Set(tokens).size / tokens.length;
    const c = new Map();
    for (let i = 0; i < w; i++) c.set(tokens[i], (c.get(tokens[i]) || 0) + 1);
    let sum = c.size / w, n = 1;
    for (let i = w; i < tokens.length; i++) {
      const o = tokens[i - w];
      c.set(o, c.get(o) - 1);
      if (!c.get(o)) c.delete(o);
      c.set(tokens[i], (c.get(tokens[i]) || 0) + 1);
      sum += c.size / w; n++;
    }
    return sum / n;
  }

  function ngramRepeat(tokens, n) {
    const c = new Map();
    let total = 0;
    for (let i = 0; i + n <= tokens.length; i++) {
      const g = tokens.slice(i, i + n).join("\u0001");
      c.set(g, (c.get(g) || 0) + 1); total++;
    }
    if (!total) return 0;
    let rep = 0;
    for (const v of c.values()) if (v > 1) rep += v;
    return rep / total;
  }

  function charEntropy(text) {
    const c = new Map();
    for (const ch of text) c.set(ch, (c.get(ch) || 0) + 1);
    const n = [...c.values()].reduce((a, b) => a + b, 0);
    let h = 0;
    for (const v of c.values()) h -= (v / n) * Math.log2(v / n);
    return n ? h : 0;
  }

  // 받침 확인: ㄴ(4) 또는 ㄹ(8) 받침이면 관형형 어미일 가능성
  function jong(ch) {
    const c = ch.charCodeAt(0) - 0xac00;
    return c >= 0 && c < 11172 ? c % 28 : -1;
  }

  /* ── 특징 추출 ─────────────────────────────────────────── */
  function extract(text, lang) {
    lang = lang || detectLang(text);
    const sents = splitSentences(text);
    const words = (text.toLowerCase().match(WORD) || []);
    const nW = Math.max(words.length, 1), nC = Math.max(text.length, 1), nS = Math.max(sents.length, 1);
    const sl = sents.map(s => (s.match(WORD) || []).length);
    if (!sl.length) sl.push(0);
    const [slM, slS] = stats(sl);
    const paras = text.split(/\n\s*\n/).filter(p => p.trim());
    const pl = paras.map(p => (p.match(WORD) || []).length);
    const [plM, plS] = stats(pl.length ? pl : [0]);
    const starts = sents.map(s => (s.match(WORD) || [])[0]).filter(Boolean).map(w => w.toLowerCase());
    const lines = text.split("\n").filter(l => l.trim());
    const wc = new Map();
    words.forEach(w => wc.set(w, (wc.get(w) || 0) + 1));
    let hapax = 0;
    for (const v of wc.values()) if (v === 1) hapax++;
    const diffs = [];
    for (let i = 1; i < sl.length; i++) diffs.push(Math.abs(sl[i] - sl[i - 1]));
    const tri = new Set();
    let triN = 0;
    for (let i = 0; i + 3 <= text.length; i++) { tri.add(text.slice(i, i + 3)); triN++; }
    const clicheHits = findCliches(text, lang).reduce((a, [, k]) => a + k, 0);
    const charLens = sents.map(s => s.length);
    const [clM, clS] = stats(charLens.length ? charLens : [0]);

    const f = {
      log_n_words: Math.log1p(words.length),
      sent_len_mean: slM,
      sent_len_std: slS,
      sent_len_cv: div(slS, slM),
      sent_char_cv: div(clS, clM),
      sent_len_local_diff: div(stats(diffs)[0], slM),
      short_sent_ratio: div(sl.filter(x => x <= 5).length, sl.length),
      long_sent_ratio: div(sl.filter(x => x >= 30).length, sl.length),
      word_len_mean: div(words.reduce((a, w) => a + w.length, 0), nW),
      mattr: mattr(words),
      hapax_ratio: hapax / nW,
      bigram_repeat: ngramRepeat(words, 2),
      trigram_repeat: ngramRepeat(words, 3),
      sent_start_diversity: div(new Set(starts).size, starts.length, 1),
      comma_per_word: count(text, /,/g) / nW,
      question_per_sent: count(text, /\?/g) / nS,
      exclaim_per_sent: count(text, /!/g) / nS,
      colon_per_word: count(text, /[:;]/g) / nW,
      quote_per_word: count(text, /["'“”‘’]/g) / nW,
      paren_per_word: count(text, /[()]/g) / nW,
      dash_per_word: (count(text, /[—–]/g) + occurrences(text, " - ")) / nW,
      ellipsis_per_word: (occurrences(text, "...") + count(text, /…/g)) / nW,
      para_count_log: Math.log1p(paras.length),
      para_len_cv: div(plS, plM),
      list_line_ratio: div(lines.filter(l => /^\s*([-*•·]|\d+[.)])\s/.test(l)).length, lines.length),
      markdown_ratio: div(count(text, /\*\*[^*]+\*\*|^#+\s/gm), lines.length),
      cliche_per_100w: (100 * clicheHits) / nW,
      char_trigram_uniq: div(tri.size, triN),
      char_entropy: charEntropy(text),
      digit_ratio: count(text, /\d/g) / nC,
      upper_ratio: count(text, /[A-Z]/g) / nC,
      informal_marks: count(text, /ㅋ|ㅎ|ㅠ|ㅜ|lol|haha|\?\?|!!|~/g) / nW,
    };
    if (lang === "ko") Object.assign(f, koreanFeatures(text, sents));
    return { features: f, lang };
  }

  function koreanFeatures(text, sents) {
    const f = {};
    const nS = Math.max(sents.length, 1);
    // 1) 띄어쓰기 (KatFishNet: LLM은 의존명사·보조용언 띄어쓰기를 더 엄격히 지킴)
    let bnSp = 0, bnAll = 0;
    const reBN = /([가-힣])(\s?)(것|수|줄|듯|데|바|채|척|만큼|때문)(?=[이을를은는가도에의만과로\s.,]|$)/g;
    for (const m of text.matchAll(reBN)) {
      const j = jong(m[1]);
      if (j === 4 || j === 8 || /[는던을]/.test(m[1])) { bnAll++; if (m[2]) bnSp++; }
    }
    f.ko_bn_space_ratio = div(bnSp, bnAll, 0.5);
    let nuSp = 0, nuAll = 0;
    for (const m of text.matchAll(/(한|두|세|네|다섯|여섯|일곱|여덟|아홉|열|몇)(\s?)(개|명|번|가지|살|시간|권|마리|차례|곳)(?=[^가-힣]|[이을를은는가도에의만과로])/g)) {
      nuAll++; if (m[2]) nuSp++;
    }
    f.ko_num_unit_space_ratio = div(nuSp, nuAll, 0.5);
    let vxSp = 0, vxAll = 0;
    for (const m of text.matchAll(/(고|[어아여워와해봐줘])(\s?)(있[다었는고지어으]|싶[다었은고어지]|보[다았고니며는]|주[다었고는며]|버리|버렸|놓[다았고]|두[다었고])/g)) {
      vxAll++; if (m[2]) vxSp++;
    }
    f.ko_vx_space_ratio = div(vxSp, vxAll, 0.5);
    const eoj = text.split(/\s+/).filter(Boolean);
    f.ko_long_eojeol_ratio = div(eoj.filter(e => e.replace(/[^가-힣]/g, "").length >= 8).length, eoj.length);

    // 2) 어절 끝(조사·어미) 패턴 다양성: 품사 n-gram 다양성의 근사
    const tails = eoj.map(e => { const h = e.replace(/[^가-힣]/g, ""); return h ? h.slice(-1) : "_"; });
    for (const n of [1, 2, 3]) {
      const g = new Set(); let t = 0;
      for (let i = 0; i + n <= tails.length; i++) { g.add(tails.slice(i, i + n).join("")); t++; }
      f[`ko_tail${n}_diversity`] = div(g.size, t);
    }
    // 3) 쉼표 (KatFishNet: LLM은 쉼표를 더 자주, 문장 뒤쪽에 씀)
    let inc = 0; const per = [], pos = [], seg = [];
    for (const s of sents) {
      const idx = [];
      for (let i = 0; i < s.length; i++) if (s[i] === ",") idx.push(i);
      if (idx.length) {
        inc++; per.push(idx.length / s.length);
        idx.forEach(i => pos.push(i / s.length));
        const b = [-1, ...idx, s.length];
        for (let i = 0; i < b.length - 1; i++) seg.push(b[i + 1] - b[i] - 1);
      } else per.push(0);
    }
    f.ko_comma_include_rate = inc / nS;
    f.ko_comma_per_char = stats(per)[0];
    f.ko_comma_rel_pos = pos.length ? stats(pos)[0] : 0;
    f.ko_comma_seg_len = seg.length ? stats(seg)[0] : 0;
    // 4) 종결 표현
    const ends = sents.map(s => s.replace(/[^가-힣]+$/, "").slice(-2)).filter(Boolean);
    f.ko_ending_diversity = div(new Set(ends).size, ends.length);
    f.ko_formal_ratio = sents.filter(s => /(니다|니까)[.!?]?$/.test(s)).length / nS;
    f.ko_plain_da_ratio = sents.filter(s => /다[.!?]?$/.test(s)).length / nS;
    f.ko_polite_yo_ratio = sents.filter(s => /요[.!?]?$/.test(s)).length / nS;
    f.ko_noend_ratio = sents.filter(s => !/[.!?…]$/.test(s)).length / nS;
    f.ko_conj_start_ratio = sents.filter(s => KO_CONNECTIVES.some(c => s.startsWith(c))).length / nS;
    f.ko_sino_suffix = count(text, /(적인|적으로|적이|성을|성이|화를|화가|화된)/g) / Math.max(eoj.length, 1);
    f.ko_jamo_ratio = count(text, /[ㄱ-ㅎㅏ-ㅣ]/g) / Math.max(text.length, 1);
    return f;
  }

  /* ── 글자 n-gram (지도학습 분류기용) ──────────────────────
     RoBERTa·KoELECTRA 파인튜닝 분류기의 경량판: 띄어쓰기를 포함한 글자 조각 빈도를 해시해 선형 분류.
     띄어쓰기 습관, 조사·어미 선택, 상투 어구를 함께 잡아낸다. */
  const NG_BITS = 18, NG_MASK = (1 << NG_BITS) - 1;
  function fnv(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return (h >>> 0) & NG_MASK;
  }
  function ngramVector(text, lang) {
    const t = " " + text.toLowerCase().replace(/\s+/g, " ").trim() + " ";
    const [lo, hi] = lang === "ko" ? [1, 3] : [2, 4];
    const c = new Map();
    for (let n = lo; n <= hi; n++)
      for (let i = 0; i + n <= t.length; i++) {
        const k = fnv(n + "|" + t.slice(i, i + n));
        c.set(k, (c.get(k) || 0) + 1);
      }
    let norm = 0;
    for (const [k, v] of c) { const w = 1 + Math.log(v); c.set(k, w); norm += w * w; }
    norm = Math.sqrt(norm) || 1;
    const out = [];
    for (const [k, v] of c) out.push([k, v / norm]);
    return out;
  }

  function ngramLogit(m, vec) {
    let z = m.ng.intercept;
    const W = m.ng.w;
    for (const [k, v] of vec) { const w = W[k]; if (w) z += w * v; }
    return z;
  }
  // 문체 모델 확률과 n-gram 점수를 스태킹 가중치로 합친다
  function combine(m, pStyle, vec) {
    if (!m.ng || !m.stack) return pStyle;
    const p = Math.min(Math.max(pStyle, 1e-5), 1 - 1e-5);
    const [b0, b1, b2] = m.stack;
    return sigmoid(b0 + b1 * Math.log(p / (1 - p)) + b2 * ngramLogit(m, vec));
  }

  /* ── 모델 계산 ─────────────────────────────────────────── */
  function sigmoid(z) { return 1 / (1 + Math.exp(-z)); }

  function treeValue(nodes, x) {
    let i = 0;
    while (!nodes[i][0]) {             // [is_leaf, feature, threshold, left, right, value]
      const n = nodes[i];
      i = x[n[1]] <= n[2] ? n[3] : n[4];
    }
    return nodes[i][5];
  }

  function predictVector(m, x) {
    let z = m.lr.intercept;
    for (let i = 0; i < x.length; i++) z += ((x[i] - m.lr.mean[i]) / m.lr.scale[i]) * m.lr.coef[i];
    const pLR = sigmoid(z);
    if (!m.gb) return pLR;
    let g = m.gb.baseline;
    for (const t of m.gb.trees) g += treeValue(t, x);
    return (pLR + sigmoid(g)) / 2;
  }

  function vectorize(m, f) { return m.features.map(n => (Number.isFinite(f[n]) ? f[n] : 0)); }

  const LABELS = {
    sent_len_cv: "문장 길이의 들쭉날쭉함", sent_char_cv: "문장 글자 수 편차", sent_len_local_diff: "이웃 문장 간 길이 변화",
    sent_len_mean: "평균 문장 길이", sent_len_std: "문장 길이 편차", short_sent_ratio: "짧은 문장 비율", long_sent_ratio: "긴 문장 비율",
    word_len_mean: "평균 어절 길이", mattr: "어휘 다양성", hapax_ratio: "한 번만 쓴 단어 비율", bigram_repeat: "두 단어 표현 반복",
    trigram_repeat: "세 단어 표현 반복", sent_start_diversity: "문장 첫 단어 다양성", comma_per_word: "쉼표 빈도",
    question_per_sent: "물음표 빈도", exclaim_per_sent: "느낌표 빈도", colon_per_word: "콜론·세미콜론", quote_per_word: "따옴표 빈도",
    paren_per_word: "괄호 빈도", dash_per_word: "대시 빈도", ellipsis_per_word: "말줄임표", para_count_log: "문단 수",
    para_len_cv: "문단 길이 편차", list_line_ratio: "목록형 줄", markdown_ratio: "굵은 글씨·제목 서식",
    cliche_per_100w: "AI 상투 표현", char_trigram_uniq: "글자 조합 다양성", char_entropy: "글자 분포 엔트로피",
    digit_ratio: "숫자 비율", upper_ratio: "대문자 비율", informal_marks: "구어 표기(ㅋㅋ, ~ 등)", log_n_words: "글 길이",
    ko_bn_space_ratio: "의존명사 띄어쓰기 준수", ko_num_unit_space_ratio: "수량 단위 띄어쓰기", ko_vx_space_ratio: "보조용언 띄어쓰기",
    ko_long_eojeol_ratio: "붙여 쓴 긴 어절", ko_tail1_diversity: "조사·어미 다양성", ko_tail2_diversity: "조사·어미 연쇄 다양성",
    ko_tail3_diversity: "조사·어미 패턴 다양성", ko_comma_include_rate: "쉼표가 든 문장 비율", ko_comma_per_char: "문장 내 쉼표 밀도",
    ko_comma_rel_pos: "문장 속 쉼표 위치", ko_comma_seg_len: "쉼표 사이 길이", ko_ending_diversity: "문장 끝맺음 다양성",
    ko_formal_ratio: "'-습니다' 체", ko_plain_da_ratio: "'-다' 체", ko_polite_yo_ratio: "'-요' 체", ko_noend_ratio: "마침표 없는 문장",
    ko_conj_start_ratio: "접속어로 여는 문장", ko_sino_suffix: "'-적인/-성/-화' 한자어", ko_jamo_ratio: "자음·모음만 쓴 표기",
  };

  function explain(m, x, top = 6) {
    const e = m.lr;
    const rows = x.map((v, i) => {
      const z = (v - e.mean[i]) / e.scale[i];
      return { i, z, c: z * e.coef[i] };
    }).filter(r => Math.abs(r.c) >= 0.15).sort((a, b) => Math.abs(b.c) - Math.abs(a.c)).slice(0, top);
    return rows.map(r => ({
      label: `${LABELS[m.features[r.i]] || m.features[r.i]} ${r.z > 0 ? "많음" : "적음"}`,
      toward: r.c > 0 ? "AI" : "사람",
      weight: Math.round(r.c * 100) / 100,
    }));
  }

  function verdict(p) {
    if (p >= 0.8) return "AI 작성 가능성 매우 높음";
    if (p >= 0.6) return "AI 작성 가능성 높음";
    if (p > 0.4) return "판단 어려움 (사람이 고친 AI 글이거나 그 반대일 수 있음)";
    if (p > 0.2) return "사람 작성 가능성 높음";
    return "사람 작성 가능성 매우 높음";
  }

  function analyze(text, lang) {
    const MODEL = root.AIKILLER_MODEL;
    text = (text || "").trim();
    if (!MODEL) throw new Error("판별 모델(assets/aikiller-model.js)을 불러오지 못했습니다.");
    if (text.length < 20) throw new Error("판별할 글이 너무 짧습니다 (최소 20자, 권장 300자 이상).");
    const { features, lang: lg } = extract(text, lang);
    const m = MODEL[lg];
    const x = vectorize(m, features);
    const prob = combine(m, predictVector(m, x), ngramVector(text, lg));

    // 문장별: 3문장 창에 모델을 적용해 평균
    const sents = splitSentences(text);
    const spans = []; let pos = 0;
    for (const s of sents) { let i = text.indexOf(s, pos); if (i < 0) i = pos; spans.push([i, i + s.length]); pos = i + s.length; }
    const acc = sents.map(() => []);
    if (sents.length >= 3) {
      for (let i = 0; i + 3 <= sents.length; i++) {
        const chunk = text.slice(spans[i][0], spans[i + 2][1]);
        const p = combine(m, predictVector(m, vectorize(m, extract(chunk, lg).features)), ngramVector(chunk, lg));
        for (let j = i; j < i + 3; j++) acc[j].push(p);
      }
    }
    const sentences = sents.map((s, k) => ({
      text: s, start: spans[k][0], end: spans[k][1],
      score: acc[k].length ? acc[k].reduce((a, b) => a + b, 0) / acc[k].length : null,
      cliches: findCliches(s, lg).map(([p]) => p),
    }));
    const short = lg === "en" ? (text.match(WORD) || []).length < 80 : text.length < 300;
    return {
      lang: lg, prob, verdict: verdict(prob), reasons: explain(m, x),
      cliches: findCliches(text, lg).sort((a, b) => b[1] - a[1]),
      sentences, text, short, metrics: m.metrics,
    };
  }

  const api = { analyze, extract, detectLang, splitSentences, findCliches, predictVector, vectorize, ngramVector, ngramLogit, combine };
  root.AIKiller = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
