/* 원고 점검기 v5 — skill/auto-editorial-writer/scripts/manuscript_audit.py 의 규칙을 브라우저용으로 옮긴 것.
   규칙을 바꿀 때는 파이썬 스크립트와 이 파일을 함께 고치세요. (mode 는 스킬 Mode 번호 1~5) */
(function () {
  const MODE1_TRANSLATIONESE = [
    [/을\s*통해|를\s*통해/, "번역투 '~를 통해' → '~로/에서' 또는 동사로 바로 연결"],
    [/에\s*있어서/, "번역투 '~에 있어서' → '~에서' 또는 삭제"],
    [/로\s*기능하|역할을\s*수행/, "Mode 1 번역투 '~로 기능하다/역할을 수행하다' → '~구실을 하다/~이다'"],
    [/되어지|보여지|만들어지/, "이중 피동 → 단일 피동이나 능동으로"],
  ];

  const HIGH_RISK_EDITORIAL_COLLOCATIONS = [
    "근간을\\s*흔들", "취지를\\s*무색", "신뢰의\\s*훼손|신뢰를\\s*저해", "훼손을\\s*초래", "갈등을\\s*심화",
    "심각한\\s*우려를\\s*자아", "면밀히\\s*살펴볼\\s*필요", "새로운\\s*지평을\\s*열", "중대한\\s*기로에\\s*서",
    "실제\\s*사건들을\\s*돌아보면", "바다\\s*건너\\s*사정도\\s*다르지\\s*않다",
  ];

  const SOFTENING_HEDGES = [
    [/에\s*가깝다/, "미세 완충어('~에 가깝다') → 직접 단정 권장"],
    [/일\s*뿐이다|을\s*뿐이다|ㄹ\s*뿐이다/, "미세 완충어('~뿐이다') → 직설적 서술 권장"],
    [/점은\s*분명하다|것은\s*분명하다/, "미세 완충어('~분명하다') → 삭제 또는 직접 주장 권장"],
    [/동시에\s+.+?도\s*함께/, "교과서식 양쪽 균형구('동시에 ~도 함께')"],
  ];

  const RULE_OF_THREES = [
    [/[가-힣]+도\s+[가-힣]+도\s+[가-힣]+도/, "3단 나열('A도 B도 C도') → 1~2개로 축소 권장"],
    [/[가-힣]+(?:과|와)\s+[가-힣\s]{1,12},\s*[가-힣\s]{2,15}(?:이|가|을|를|의|에|로)/, "3항목 명사 나열('A와 B, C') 의심 → 1~2개로 축소 권장"],
  ];

  const DEFENSIVE_HEDGING = [
    [/하자는\s*이야기가\s*아니다|하자는\s*뜻이\s*아니다|하자는\s*말이\s*아니다/, "방어적 선제 해명 → 삭제 권장"],
    [/까지\s*나무랄\s*수는\s*없다|을\s*부정하는\s*것은\s*아니다|를\s*부정하는\s*것은\s*아니다/, "방어적 선제 해명 → 삭제 권장"],
    [/그렇다고\s+.+?끝낼\s*일도\s*아니다|문제는\s*그다음이다/, "교과서식 모범 토론 전환구"],
  ];

  const APHORISM = [
    [/일\s*수는\s*있어도\s+.+?(?:은|는)\s*못\s*된다/, "대구형 경구"],
    [/출발선과\s+.+?도착점은\s*다르다/, "대구형 경구"],
    [/(?:은|는)\s*쉽다\.\s*.+?어려울\s*뿐이다/, "대구형 경구 결말"],
  ];

  const COMMON_CLICHES = [
    [/단순한\s+.+?(?:이|가)\s*아니라/, "AI식 부정 대구('단순한 A가 아니라 B')"],
    [/오늘날\s+현대\s*사회에서|급변하는\s+시대에|디지털\s*전환의\s*물결/, "교과서식 AI 서론 상투어"],
    [/결론적으로|요약하자면|시사하는\s*바가\s*크다|앞으로의\s*행보가\s*기대된다|귀추가\s*주목된다/, "AI식 결론 상투어"],
  ];

  const MODE5_WATERMARKS = [
    [/피식\s*웃/g, "피식 웃었다"],
    [/씁쓸한\s*미소/g, "씁쓸한 미소"],
    [/입꼬리가\s*(?:미세하게|살짝|삐딱하게)?\s*(?:올라갔|말려|비틀)/g, "입꼬리가 올라갔다/말렸다"],
    [/눈빛이\s*(?:흔들렸|차갑게\s*식었|깊어졌)/g, "눈빛이 흔들렸다/식었다"],
    [/서늘한\s*살기/g, "서늘한 살기"],
    [/믿을\s*수\s*없다는\s*듯\s*눈을\s*크게/g, "믿을 수 없다는 듯 눈을 크게"],
    [/순간,\s*정적이\s*흘렀/g, "순간, 정적이 흘렀다"],
    [/차가운\s*공기가\s*감돌/g, "차가운 공기가 감돌았다"],
    [/심장이\s*(?:쿵|격렬하게|미친\s*듯이)/g, "심장이 쿵/격렬하게"],
    [/가느다란\s*한숨/g, "가느다란 한숨"],
    [/전율이\s*등줄기/g, "전율이 등줄기를"],
    [/상황은\s*걷잡을\s*수\s*없이/g, "상황은 걷잡을 수 없이"],
    [/오존\s*냄새/g, "오존 냄새"],
    [/시간이\s*멈춘\s*듯/g, "시간이 멈춘 듯"],
  ];

  const MODE5_REPORTESE = [
    [/중요한\s*것은/, "소설 내 보고서식 구문('중요한 것은') → 장면·감각 묘사로 대체"],
    [/문제는\s+.+?(?:다는\s*데|다는\s*점)/, "소설 내 보고서식 구문('문제는 ~다는 점/데') → 행동·사건으로 대체"],
    [/아무런\s*영향도\s*주지\s*못했다/, "행동 대신 요약 해설('아무런 영향도 주지 못했다')"],
    [/그것은\s*단순한/, "AI식 요약 도입('그것은 단순한 ~')"],
    [/되어지|보여지|만들어지|되어졌|보여졌|만들어졌/, "이중 피동('~되어지다/보여지다/만들어지다') → 단일 피동이나 능동으로"],
  ];

  const CONNECTOR_START = /^(?:그러나|하지만|한편|반면|이처럼|결국|즉|또한|따라서|더불어|나아가)(?:\s|,)/;
  const POLITE = /(?:해요|예요|이에요|습니다|ㅂ니다|군요|네요|까요)[.?!]?(?:\s|$)/;
  const EMOJI = /[\u{1F300}-\u{1FAFF}☀-➿]/u;

  function sentences(text) {
    return text.replace(/\s+/g, " ").trim().split(/(?<=[.?!])\s+/).map(s => s.trim()).filter(s => s.length >= 3);
  }
  function stripQuotes(text) {
    return text.replace(/"[^"]*"/g, "").replace(/“[^”]*”/g, "").replace(/「[^」]*」/g, "");
  }
  function pstdev(xs) {
    const m = xs.reduce((a, b) => a + b, 0) / xs.length;
    return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length);
  }

  /** @returns {{level:'FAIL'|'WARN'|'INFO'|'PASS', msg:string}[]} */
  function audit(text, mode, opts) {
    opts = opts || {};
    const out = [];
    const add = (level, msg) => out.push({ level, msg });
    const sents = sentences(text);
    const paras = text.trim().split(/\n\s*\n/).map(p => p.trim()).filter(p => p.length >= 10);
    const unq = stripQuotes(text);
    const unqBody = mode === 5 ? unq.replace(/^\s*[^\n.?!。」』"”']{1,60}\n\s*\n/, "") : unq;
    const unqSents = sentences(unqBody);

    if (!text.trim()) return [{ level: "INFO", msg: "점검할 원고가 없습니다." }];

    // Mode 3: 끝 점검은 본문만 본다 ('---' 뒤 헤드라인·부제, [대회 개요]/[모집 요강] 박스 제외)
    const endText = mode === 3
      ? text.split(/\n\s*-{3,}\s*(?:\n|$)/)[0].split(/\n\s*\[(?:대회 개요|모집 요강)\]/)[0]
      : text;
    const tail = endText.trim().slice(-1);
    if (endText.trim().length > 20 && !/[.?!。」』"”')\]>…\d]/.test(tail))
      add("FAIL", "원고가 문장 중간에서 끝났습니다. 응답이 잘렸을 수 있으니 다시 작성하세요.");

    if (mode === 1 || mode === 2) {
      if (POLITE.test(unq)) add("FAIL", "인용문 밖에 존댓말 종결어미가 있습니다 (한다체 전용).");
      if (EMOJI.test(text)) add("FAIL", "이모지가 들어 있습니다.");
      if (unq.includes("!")) add("WARN", "인용문 밖에 느낌표(!)가 있습니다.");
    }

    const clicheTarget = mode === 5 ? unq : text;
    COMMON_CLICHES.forEach(([re, msg]) => { if (re.test(clicheTarget)) add("FAIL", msg); });

    if (mode === 1) {
      if (sents.length) {
        const ratio = sents.filter(s => s.includes(",")).length / sents.length;
        if (ratio > 0.30) add("WARN", `쉼표가 든 문장 비율 ${Math.round(ratio * 100)}% (v5 권장 30% 이하).`);

        const lens = sents.map(s => s.length);
        if (lens.length >= 6) {
          const sd = pstdev(lens);
          if (sd < 18) add("WARN", `문장 길이 표준편차가 낮습니다 (${sd.toFixed(1)}자, 권장 18자 이상).`);
        }
        for (let i = 0; i < lens.length - 2; i++) {
          if (lens[i] <= 25 && lens[i + 1] <= 25 && lens[i + 2] <= 25) {
            add("WARN", "25자 이하 짧은 문장이 3회 연속 이어졌습니다 (AI 리듬 조작 패턴).");
            break;
          }
        }
        const conn = sents.filter(s => CONNECTOR_START.test(s)).length;
        if (conn > 1) add("WARN", `문두 논리 접속사가 ${conn}회 쓰였습니다 (v5 기준 0~1회).`);
        const last = sents[sents.length - 1];
        if (last.endsWith("?") || /아닐까[.?!]?$/.test(last))
          add("WARN", "결말이 수사 의문문('~아닐까?')으로 끝납니다. 관찰형 평서문 마무리를 권장합니다.");
      }

      for (const m of text.matchAll(/\(([^)]{20,})\)/g)) {
        if (m[1].trim().endsWith("다"))
          add("WARN", `괄호 안 20자 이상 완성형 격언·일반론: '(${m[1].slice(0, 24)}...)' → 짧은 혼잣말·보충으로 축소 권장`);
      }

      if (paras.length >= 3) {
        const pl = paras.map(p => p.length);
        const mx = Math.max(...pl), mn = Math.min(...pl);
        if (mn > 0 && mx / mn < 2.2) add("WARN", `문단 비대칭 비율이 낮습니다 (최장 ${mx}자 / 최단 ${mn}자).`);
      }

      if (text.includes("물론")) add("WARN", "Mode 1 v5에서는 방어적 '물론 ~' 양보 구문 삭제를 권장합니다.");
      [RULE_OF_THREES, SOFTENING_HEDGES, DEFENSIVE_HEDGING, APHORISM].forEach(list =>
        list.forEach(([re, msg]) => { if (re.test(text)) add("WARN", msg); }));
      HIGH_RISK_EDITORIAL_COLLOCATIONS.forEach(p => {
        if (new RegExp(p).test(text)) add("WARN", `고위험 AI 사설 연어·전환구('${p.replace(/\\s\*/g, " ")}')`);
      });
      MODE1_TRANSLATIONESE.forEach(([re, msg]) => { if (re.test(text)) add("WARN", msg); });

      if (/(^|\n)#{1,6}\s+/.test(text)) add("FAIL", "마크다운 소제목(#)이 있습니다. Mode 1은 순수 산문입니다.");
      if (text.includes("**")) add("FAIL", "볼드(**) 강조가 있습니다.");
      if (text.includes("—")) add("WARN", "줄표(—)가 있습니다.");
      if (/(^|\n)\s*[-*•]\s+/.test(text)) add("FAIL", "글머리표 목록이 있습니다.");
    }

    if (mode === 2) {
      if (!text.includes("평점")) add("WARN", "말미의 '평점 / x / 5' 블록이 없습니다.");
      if (!(text.includes("<") && text.includes(">"))) add("WARN", "작품명 표기(<작품명>)가 보이지 않습니다.");
      if (!/'[^']{1,20}'/.test(text)) add("WARN", "핵심 개념 작은따옴표 강조가 보이지 않습니다.");
      if (!(text.includes("물론") && (text.includes("그러나") || text.includes("하지만"))))
        add("WARN", "'물론 ~ 그러나/하지만' 양보·전환 구조가 보이지 않습니다.");
    }

    if (mode === 3) {
      const slots = (text.match(/\[(확인 필요|감독 코멘트 보완 필요|지도자 코멘트|직접 인용문|접수 링크)[^\]]*\]/g) || []).length;
      if (slots) add("INFO", `채워야 할 확인 슬롯 ${slots}곳이 있습니다.`);
      const kind = String(opts.kind || "");
      if (/^6\./.test(kind)) {
        const need = [["모집 대상", /모집\s*대상|대상\s*[:：]/], ["테스트 일정", /일정|일시/], ["장소", /장소/], ["접수·문의", /접수|문의|신청/]];
        const miss = need.filter(([, re]) => !re.test(text)).map(([n]) => n);
        if (miss.length) add("WARN", `모집 요강 박스에 빠진 항목: ${miss.join(", ")}`);
      }
      if (/^5\./.test(kind) && !/대회\s*개요/.test(text)) add("WARN", "대회 개요 정리 박스가 보이지 않습니다.");
    }

    if (mode === 5) {
      const style = String(opts.style || "");
      // 1. 마크다운·이모지·메타 라벨 오염
      if (/(^|\n)#{1,6}\s+/.test(text)) add("FAIL", "마크다운 소제목(#)이 있습니다. 소설 원고는 순수 산문으로 작성합니다.");
      if (text.includes("**")) add("FAIL", "볼드(**) 강조가 있습니다.");
      if (/(^|\n)\s*[-•]\s+|(^|\n)\s*\*\s+(?!\*)/.test(text)) add("FAIL", "글머리표 목록이 있습니다.");
      if (EMOJI.test(text)) add("FAIL", "이모지가 들어 있습니다.");
      if (/(^|\n)\s*(?:작가의\s*말|등장인물|줄거리\s*요약|시놉시스)\s*[:：]/.test(text))
        add("FAIL", "본문 외 AI 메타 라벨(작가의 말/등장인물/줄거리 요약/시놉시스)이 포함되어 있습니다.");

      // 2. AI 소설 S1 워터마크 상투어
      let wmKinds = 0, wmTotal = 0;
      const wmFound = [];
      MODE5_WATERMARKS.forEach(([re, label]) => {
        const m = unq.match(re);
        if (m && m.length) { wmKinds++; wmTotal += m.length; wmFound.push(`${label}(${m.length})`); }
      });
      if (wmKinds >= 3 || wmTotal >= 4)
        add("FAIL", `AI 소설 워터마크 상투어가 다수 감지되었습니다 (${wmKinds}종 · 총 ${wmTotal}회: ${wmFound.slice(0, 5).join(", ")}).`);
      else if (wmTotal >= 1)
        add("WARN", `AI 소설 워터마크 표현 감지 (${wmFound.join(", ")}) → 구체적 신체 반응·행동으로 교체 권장.`);

      // 3. 소설 보고서체·번역투
      MODE5_REPORTESE.forEach(([re, msg]) => { if (re.test(unq)) add("WARN", msg); });
      const helpless = (unq.match(/하지\s*않을\s*수\s*없었다|할\s*수밖에\s*없었다/g) || []).length;
      if (helpless >= 2) add("WARN", `번역투 당위 표현('~하지 않을 수 없었다/~할 수밖에 없었다')이 ${helpless}회 쓰였습니다.`);

      // 4. 영미식 대사-지문 붙임
      const inlineTag = (text.match(/["”」]\s+[가-힣]{1,12}(?:이|가|은|는)?\s*(?:말했다|물었다|소리쳤다|중얼거렸다|속삭였다|대답했다|웃었다)/g) || []).length;
      if (inlineTag >= 2)
        add("WARN", `영미식 대사-지문 붙임이 ${inlineTag}회 있습니다. 한국 소설 문법에 맞게 대사와 지문을 줄바꿈으로 분리하세요.`);

      // 5. 연결어미 뒤 기계적 쉼표·과다 쉼표
      const connComma = (unq.match(/[가-힣](?:고|며|지만|는데|면서),\s/g) || []).length;
      if (connComma >= 3)
        add("WARN", `연결어미 뒤 기계적 쉼표('-고,/-며,/-지만,')가 ${connComma}회 쓰였습니다.`);
      if (unqSents.length) {
        const cRatio = unqSents.filter(s => s.includes(",")).length / unqSents.length;
        const cLimit = style.includes("고전") ? 0.55 : 0.45;
        if (cRatio > cLimit)
          add("WARN", `지문 쉼표 포함 문장 비율 ${Math.round(cRatio * 100)}% (권장 ${Math.round(cLimit * 100)}% 이하).`);
      }

      // 6. 지문 문두 접속사 과다
      if (unqSents.length) {
        const conn = unqSents.filter(s => CONNECTOR_START.test(s)).length;
        if (conn >= 3) add("WARN", `지문 문두 논리 접속사가 ${conn}회 쓰였습니다 (2회 이하 권장).`);
      }

      // 7. 지문 리듬 단조로움
      if (unqSents.length) {
        const lens = unqSents.map(s => s.length);
        if (lens.length >= 8) {
          const sd = pstdev(lens);
          if (sd < 12) add("WARN", `지문 문장 길이 표준편차가 낮습니다 (${sd.toFixed(1)}자, 권장 12자 이상).`);
        }
        const shortRun = (style.includes("라이트노벨") || style.includes("하드보일드")) ? 4 : 3;
        for (let i = 0; i <= lens.length - shortRun; i++) {
          if (lens.slice(i, i + shortRun).every(x => x <= 25)) {
            add("WARN", `25자 이하 짧은 지문이 ${shortRun}회 이상 연속되었습니다 (단조로운 단문 리듬 주의).`);
            break;
          }
        }
      }

      // 8. 에세이 성찰 부사 과밀 및 AI 예고편 결말
      const advCount = (unq.match(/(?:어쩌면|비로소|천천히|조용히|문득)/g) || []).length;
      if (advCount >= 3 && (advCount * 1000 / Math.max(unq.length, 1)) >= 4)
        add("WARN", `에세이형 성찰·감정 부사(어쩌면/비로소/천천히/조용히/문득) 밀도가 높습니다 (${advCount}회).`);
      if (sents.length) {
        const last = sents[sents.length - 1];
        if (/(?:모든\s*것의\s*시작이었다|아직\s*알지\s*못했다|이제\s*막\s*시작되었을\s*뿐)/.test(last))
          add("WARN", "결말이 AI 예고편 상투어('모든 것의 시작이었다/아직 알지 못했다')로 끝납니다.");
      }

      // 9. 스타일별 특화 점검
      if (style.includes("라이트노벨")) {
        const brick = paras.filter(p => !/^["“「]/.test(p) && p.length > 260);
        if (brick.length)
          add("WARN", `라이트노벨·웹소설 스타일에 260자 넘는 장문 지문 블록이 ${brick.length}곳 있습니다 (1~3줄 호흡 권장).`);
        const dlgCount = (text.match(/["“「][^"”」\n]{1,300}["”」]/g) || []).length;
        if (dlgCount < 2)
          add("WARN", "라이트노벨·웹소설 스타일에 대화문이 2회 미만입니다.");
      }
      if (style.includes("순문학") || style.includes("하드보일드")) {
        const bang = (unq.match(/!/g) || []).length;
        if (bang >= 2)
          add("WARN", `${style.includes("순문학") ? "순문학" : "하드보일드"} 지문(대사 밖)에 느낌표(!)가 ${bang}회 쓰였습니다.`);
      }
    }

    const endCheckSents = mode === 5 ? unqSents : sents;
    const endings = endCheckSents.map(s => { const m = s.trim().match(/([가-힣]{2,3})[.?!]$/); return m ? m[1] : ""; });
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
