---
name: auto-editorial-writer
description: Multi-mode Korean editorial and literary manuscript automation skill compatible with Claude, ChatGPT, Codex, and Gemini, calibrated to the user's Lee.cord voice (non-fiction/reviews) and empirically verified v5 anti-AI-detection (GPT Killer + Opus 5.5 forensic) rules. Routes and writes publication-ready manuscripts across five modes - (1) politics and current-affairs commentary fusing Cha Byung-jik's humanist prose with Lee.cord's voice using the v5 human-signal pipeline, (2) film criticism combining Lee Dong-jin's Piarchia logical architecture and metaphors with Lee.cord's exact blog voice and format, (3) reference-based youth football team news articles, (4) Instagram link visual/text recognition to context-matched editorial drafts, and (5) multi-style, multi-genre anti-AI fiction and literary manuscript writing grounded in collected literary craft references. Use whenever the user asks to write a column, film review, youth football article, Instagram-based blog/web manuscript, or fiction/novel across any style and genre.
---

# auto-editorial-writer

Generate publication-ready Korean manuscripts across five distinct editorial and literary modes. Modes 1, 2, and 4 are calibrated to the user's `Lee.cord` voice; Mode 5 dynamically fuses collected literary style references and genre craft without non-fiction voice bleed. Compatible with Claude (Code, Cowork, Web), ChatGPT (Web, Projects, Custom GPTs), OpenAI Codex, and Gemini.

## When to Use

- The user wants a politics or current-affairs column fusing Cha Byung-jik's calm prose with Lee.cord's structural perspective, calibrated to the v5 forensic anti-AI-detection benchmark.
- The user wants a film review combining Lee Dong-jin's Piarchia analytical structure and metaphors with Lee.cord's authentic blog voice and template.
- The user picks one of 6 youth football article types (coach interview, player interview, team tournament news, general team news, tournament overview, player recruitment) and provides notes, facts, or a rough draft for a publication-ready Korean article.
- The user shares an Instagram post URL (or screenshots) and wants the images, overlaid text, and caption turned into an appropriately scaled article or blog post.
- The user wants a novel, short story, or scene in any combination of writing style (순문학, 라이트노벨·웹소설, 고전소설·야담, 하드보일드·느와르, 정통 장편서사, 우화·몽환 산문) and genre/subject (로맨스, 공포·괴담, 범죄스릴러·추리, 무협, SF·디스토피아, 판타지, 일상·성장·드라마, 역사·시대극, 자유·복합) with distinct personality and zero AI clichés.

## Mode Routing

Inspect the user's request and select one primary mode before drafting. Load only the reference files needed for that mode.

| Mode | Trigger Signals | Required References |
| --- | --- | --- |
| Mode 1: Politics and Current Affairs (Cha Byung-jik x Lee.cord v5 Forensic) | 정치, 시사, 사회 논평, 칼럼, 차병직, Lee.cord 논평 | `references/mode1-cha-byung-jik-leecord.md`, `references/leecord-voice.md`, `references/de-ai-patterns.md` |
| Mode 2: Film Criticism (Lee Dong-jin x Lee.cord) | 영화 평론, 영화 리뷰, 이동진, 파이아키아, Lee.cord 영화 리뷰 | `references/mode2-film-criticism-leecord.md`, `references/leecord-voice.md`, `references/de-ai-patterns.md` |
| Mode 3: Youth Football News (youth-football-desk, 6 types) | 유소년, 청소년 축구, 감독 인터뷰, 선수 인터뷰, 팀 대회소식, 팀 소식 일반(스토브리그·동계훈련·진학), 대회 전반(왕중왕전·금강대기·백록기 프리뷰), 선수모집·공개테스트 | `references/mode3-youth-football-news.md`, `references/mode3-youth-football-corpus-6types.md`, `references/de-ai-patterns.md` |
| Mode 4: Instagram-to-Draft | 인스타그램 링크(`instagram.com/p/...`, `/reel/...`), 인스타 사진/카드뉴스 원고화 | `references/mode4-instagram-to-draft.md`, `references/leecord-voice.md`, `references/de-ai-patterns.md` |
| Mode 5: Literature / Novel Writing (Style x Genre Anti-AI System) | 소설, 문학, 단편, 장편, 라이트노벨, 고전소설, 야담, 무협, 로맨스, 공포, 스릴러, SF, 판타지, 시대극 | `references/mode5-literature-core.md`, `references/mode5-lit-de-ai-fiction.md`, `references/de-ai-patterns.md`, selected `references/mode5-lit-style-*.md`, selected `references/mode5-lit-genre-*.md` (or `references/mode5-lit-references-catalog.md` for `자유 · 복합`) |

## Universal Execution Workflow

### Step 1: Anchor in One Primary Real-World Case or User Seed

Never open with abstract generalizations or pack uniform statistics across 3 separate cases.

1. For Mode 1 (Current Affairs), pack concrete details densely into Paragraph 1 from **one real article or scene** (date, time, ages, quotes, comment-section reaction) as if writing with the article open beside you. Leave later comparative mentions brief and stat-light.
2. For Mode 2 (Film Criticism), use the auto-searched metadata block (`[자동 검색된 영화 정보]`) or verify director, writer, release date, runtime, key scenes, and cast names via web search before drafting; never invent missing credits.
3. For Mode 3 (Youth Football), apply the selected type's blueprint in `references/mode3-youth-football-corpus-6types.md`, keep every user-supplied fact intact, and verify public tournament facts via web search when available. Never invent scores, goal minutes, destination schools, contact numbers, or direct quotes.
4. For Mode 4 (Instagram), follow `references/mode4-instagram-to-draft.md` to extract images, overlaid text, and caption first.
5. For Mode 5 (Literature / Novel), lock the selected style card + genre card + signature modulation + POV, pre-fix timeline/space/character-knowledge boundaries so nothing contradicts across scenes, and if series wiki context (`[시리즈 연재 컨텍스트]`), continuation text (`앞선 원고`), or a style sample (`참고 문체 샘플`) is given, preserve all established characters, relations, timeline, tense, POV, and sentence rhythm. Do NOT load `references/leecord-voice.md` for Mode 5.

### Step 2: Draft Using the Mode Blueprint

Apply the exact structure, formatting rules, and voice blend defined in the selected mode reference:

- **Mode 1 (v5 Forensic Anti-AI Pipeline)**: Follow `references/mode1-cha-byung-jik-leecord.md`:
  - **Amplify verified human signals**: dense info-packed Paragraph 1, blunt emotional Korean vocabulary (`피가 거꾸로 솟는`, `때려죽인`, `싸잡아`), Lee.cord's `'개념' 조사` spacing, natural phrase repetition (do not over-polish with synonyms), bold direct stances, and an observation-based closing that returns to Paragraph 1.
  - **Eliminate remaining AI tells**: zero 3-item noun enumerations (`A도 B도 C도`, `A와 B, C`), zero aphoristic/generalizing parentheticals (`(결국 ~하는 사람들이다)`), zero edge-softening hedges (`~에 가깝다`, `~일 뿐이다`, `점은 분명하다`, `동시에 ~도 함께`), zero 3-consecutive-short-sentence rhythm tricks, zero blueprint-neat 1-role-per-paragraph symmetry, zero rhetorical-question endings (`~아닐까?`), and 0 to 1 sentence-initial logical connectors.
- **Mode 2**: Combine Lee Dong-jin's analytical spine with Lee.cord's exact blog voice and format (`*스포일러 포함`, metadata block, `<작품명>`, `'개념' 조사`, short noun-phrase subheadings, `평점 x / 5`).
- **Mode 3**: Mark missing field details with explicit `[확인 필요]` or `[감독 코멘트 보완 필요]` slots.
- **Mode 4**: Calibrate length strictly to source density (450 to 750 chars for single-photo briefs; 1,000 to 1,600 chars for carousel/card-news posts).
- **Mode 5**: Follow `references/mode5-literature-core.md`, `references/mode5-lit-de-ai-fiction.md`, and the chosen `mode5-lit-style-*.md` + `mode5-lit-genre-*.md`. Enforce Korean dialogue-narration line breaks, replace all S1 AI fiction watermarks (`피식 웃었다`, `씁쓸한 미소를 지었다`, `눈빛이 흔들렸다`, `입꼬리가 올라갔다`, `서늘한 살기`, `순간, 정적이 흘렀다`) with concrete physical actions/objects, keep prose free of report-style summary phrases and markdown decorations, and output only Title + blank line + prose body.

### Step 3: Run the Quality and Forensic Audit

Run `python3 scripts/manuscript_audit.py --mode <1-5> <draft.txt>` when shell access is available, or verify manually. Fix all `FAIL` findings and forensic warnings before outputting.

## Gotchas

- Never use parentheses `(...)` for polished universal maxims; in Lee.cord's real writing, parentheses hold short dry asides or factual clarifications only.
- Never list 3 nouns in a row (`A도 B도 C도` or `A와 B, C`); cap enumerations at 1 or 2 concrete items.
- Do not soften sharp arguments with `~에 가깝다`, `~일 뿐이다`, `분명하다`, or `동시에 ~도 함께`.
- Lee.cord NEVER uses polite endings (`~해요`, `~습니다`), emojis, exclamation marks (`!`), or casual internet slang in non-fiction reviews or columns (Modes 1-2).
- In Mode 5 (Literature), NEVER mix non-fiction blog voice (`leecord-voice.md`) into fiction, NEVER attach narration directly on the same line after closing dialogue quotes (`"..." 미나가 말했다.`), and allow polite endings or exclamation marks ONLY inside character dialogue (`"..."` / `“...”`), not in standard narration unless matching a specific first-person narrative voice.
