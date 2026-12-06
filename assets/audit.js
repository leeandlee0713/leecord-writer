/* 원고 점검기 — skill/auto-editorial-writer/scripts/manuscript_audit.py 의 규칙을 브라우저용으로 옮긴 것.
   규칙을 바꿀 때는 파이썬 스크립트와 이 파일을 함께 고치세요. */
(function () {
  const MODE1_TRANSLATIONESE = [
    [/을\s*통해|를\s*통해/, "번역투 '~를 통해' → '~로/에서' 또는 동사로 바로 연결"],
    [/에\s*있어서/, "번역투 '~에 있어서' → '~에서' 또는 삭제"],
    [/로\s*기능하|역할을\s*수행/, "Mode 1 번역투 '~로 기능하다/역할을 수행하다' → '~구실을 하다/~이다'"],
    [/되어지|보여지|만들어지/, "이중 피동 → 단일 피동이나 능동으로"],
  ];

  const COMMON_CLICHES = [
    [/단순한\s+.+?(?:이|가)\s*아니라/, "AI식 부정 대구('단순한 A가 아니라 B')"],
    [/오늘날\s+현대\s*사회에서|급변하는\s+시대에|디지털\s*전환의\s*물결/, "교과서식 AI 서론 상투어"],
    [/결론적으로|요약하자면|시사하는\s*바가\s*크다|앞으로의\s*행보가\s*기대된다|귀추가\s*주목된다/, "AI식 결론 상투어"],
  ];

  const POLITE = /(?:해요|예요|이에요|습니다|군요|네요|까요)[.?!]?(?:\s|$)/;
  const EMOJI = /[\u{1F300}-\u{1FAFF}☀-➿]/u;

  function sentences(text) {
    return text.replace(/\s+/g, " ").trim().split(/(?<=[.?!])\s+/).filter(s => s.trim().length >= 5);
  }
  function stripQuotes(text) {
    return text.replace(/"[^"]*"/g, "").replace(/“[^”]*”/g, "");
  }

  /** @returns {{level:'FAIL'|'WARN'|'INFO'|'PASS', msg:string}[]} */
  function audit(text, mode, opts) {
    opts = opts || {};
    const out = [];
    const add = (level, msg) => out.push({ level, msg });
    const sents = sentences(text);
    const unq = stripQuotes(text);

    if (!text.trim()) return [{ level: "INFO", msg: "점검할 원고가 없습니다." }];

    const tail = text.trim().slice(-1);
    if (text.trim().length > 20 && !/[.?!。」』"”')\]>…\d]/.test(tail))
      add("FAIL", "원고가 문장 중간에서 끝났습니다. 응답이 잘렸을 수 있으니 다시 작성하세요.");

    if (mode === 1 || mode === 2) {
      if (POLITE.test(unq)) add("FAIL", "인용문 밖에 존댓말 종결어미가 있습니다 (한다체 전용).");
      if (EMOJI.test(text)) add("FAIL", "이모지가 들어 있습니다.");
      if (unq.includes("!")) add("WARN", "인용문 밖에 느낌표(!)가 있습니다.");
    }

    COMMON_CLICHES.forEach(([re, msg]) => { if (re.test(text)) add("FAIL", msg); });

    if (mode === 1) {
      if (sents.length) {
        const ratio = sents.filter(s => s.includes(",")).length / sents.length;
        if (ratio > 0.35) add("WARN", `쉼표가 든 문장 비율 ${Math.round(ratio * 100)}% (권장 35% 이하).`);
      }
      MODE1_TRANSLATIONESE.forEach(([re, msg]) => { if (re.test(text)) add("WARN", msg); });
      if (/(^|\n)#{1,6}\s+/.test(text)) add("FAIL", "마크다운 소제목(#)이 있습니다. Mode 1은 순수 산문입니다.");
      if (text.includes("**")) add("FAIL", "볼드(**) 강조가 있습니다.");
      if (text.includes("—")) add("WARN", "줄표(—)가 있습니다.");
      if (/(^|\n)\s*[-*•]\s+/.test(text)) add("FAIL", "글머리표 목록이 있습니다.");
    }

    if (mode === 2) {
      if (!text.includes("평점")) add("WARN", "말미의 '평점 / x / 5' 블록이 없습니다.");
      if (!/<[^<>\n]+>/.test(text)) add("WARN", "작품명 표기(<작품명>)가 보이지 않습니다.");
      if (!/'[^'\n]{1,20}'/.test(text)) add("WARN", "핵심 개념 작은따옴표 강조가 보이지 않습니다.");
      if (!(text.includes("물론") && (text.includes("그러나") || text.includes("하지만"))))
        add("WARN", "'물론 ~ 그러나/하지만' 양보·전환 구조가 보이지 않습니다.");
    }

    if (mode === 3) {
      const slots = (text.match(/\[(확인 필요|감독 코멘트 보완 필요|지도자 코멘트|직접 인용문)[^\]]*\]/g) || []).length;
      if (slots) add("INFO", `채워야 할 확인 슬롯 ${slots}곳이 있습니다.`);
    }

    const endings = sents.map(s => { const m = s.trim().match(/([가-힣]{2,3})[.?!]$/); return m ? m[1] : ""; });
    for (let i = 0; i < endings.length - 2; i++) {
      if (endings[i] && endings[i] === endings[i + 1] && endings[i] === endings[i + 2]) {
        add("WARN", `같은 종결('${endings[i]}')이 세 문장 이상 이어집니다.`);
        break;
      }
    }

    if (opts.range) {
      const n = text.replace(/\s/g, "").length;
      const all = text.length;
      const [lo, hi] = opts.range;
      if (all < lo * 0.85) add("WARN", `분량이 짧습니다: ${all.toLocaleString()}자 (목표 ${lo.toLocaleString()}~${hi.toLocaleString()}자).`);
      else if (all > hi * 1.15) add("WARN", `분량이 깁니다: ${all.toLocaleString()}자 (목표 ${lo.toLocaleString()}~${hi.toLocaleString()}자).`);
      else add("INFO", `분량 ${all.toLocaleString()}자 · 공백 제외 ${n.toLocaleString()}자 (목표 ${lo.toLocaleString()}~${hi.toLocaleString()}자).`);
    }

    if (!out.some(f => f.level === "FAIL" || f.level === "WARN")) out.unshift({ level: "PASS", msg: "문체·상투어 위반이 발견되지 않았습니다." });
    return out;
  }

  window.auditManuscript = audit;
})();
