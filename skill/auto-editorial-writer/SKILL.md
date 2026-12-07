---
name: auto-editorial-writer
description: Multi-mode Korean editorial manuscript automation skill compatible with Claude, ChatGPT, Codex, and Gemini, calibrated to the user's Lee.cord voice and empirically verified v5 anti-AI-detection (GPT Killer + Opus 5.5 forensic) rules. Routes and writes publication-ready manuscripts across four modes - (1) politics and current-affairs commentary fusing Cha Byung-jik's humanist prose with Lee.cord's voice using the v5 human-signal pipeline, (2) film criticism combining Lee Dong-jin's Piarchia logical architecture and metaphors with Lee.cord's exact blog voice and format, (3) reference-based youth football team news articles, and (4) Instagram link visual/text recognition to context-matched editorial drafts. Use whenever the user asks to write a column, film review, youth football article, or Instagram-based blog/web manuscript.
---

# auto-editorial-writer

Generate publication-ready Korean manuscripts across four distinct editorial modes calibrated to the user's `Lee.cord` writing style. Compatible with Claude (Code, Cowork, Web), ChatGPT (Web, Projects, Custom GPTs), OpenAI Codex, and Gemini.

## When to Use

- The user wants a politics or current-affairs column fusing Cha Byung-jik's calm prose with Lee.cord's structural perspective, calibrated to the v5 forensic anti-AI-detection benchmark.
- The user wants a film review combining Lee Dong-jin's Piarchia analytical structure and metaphors with Lee.cord's authentic blog voice and template.
- The user provides a youth football team topic (player advancement, tournament victory, next-season outlook, coach preparation) and wants a reference-grounded news article.
- The user shares an Instagram post URL (or screenshots) and wants the images, overlaid text, and caption turned into an appropriately scaled article or blog post.

## Mode Routing

Inspect the user's request and select one primary mode before drafting. Load only the reference files needed for that mode.

| Mode | Trigger Signals | Required References |
| --- | --- | --- |
| Mode 1: Politics and Current Affairs (Cha Byung-jik x Lee.cord v5 Forensic) | 정치, 시사, 사회 논평, 칼럼, 차병직, Lee.cord 논평 | `references/mode1-cha-byung-jik-leecord.md`, `references/leecord-voice.md`, `references/de-ai-patterns.md` |
| Mode 2: Film Criticism (Lee Dong-jin x Lee.cord) | 영화 평론, 영화 리뷰, 이동진, 파이아키아, Lee.cord 영화 리뷰 | `references/mode2-film-criticism-leecord.md`, `references/leecord-voice.md`, `references/de-ai-patterns.md` |
| Mode 3: Youth Football News | 유소년, 청소년 축구, FC대구 등 팀 소식, 진학, 우승, 시즌 전망, 감독 인터뷰 | `references/mode3-youth-football-news.md`, `references/de-ai-patterns.md` |
| Mode 4: Instagram-to-Draft | 인스타그램 링크(`instagram.com/p/...`, `/reel/...`), 인스타 사진/카드뉴스 원고화 | `references/mode4-instagram-to-draft.md`, `references/leecord-voice.md`, `references/de-ai-patterns.md` |

## Universal Execution Workflow

### Step 1: Anchor in One Primary Real-World Case or User Seed

Never open with abstract generalizations or pack uniform statistics across 3 separate cases.

1. For Mode 1 (Current Affairs), pack concrete details densely into Paragraph 1 from **one real article or scene** (date, time, ages, quotes, comment-section reaction) as if writing with the article open beside you. Leave later comparative mentions brief and stat-light.
2. For Mode 2 (Film Criticism), verify director, writer, release date, runtime, key scenes, and cast names before drafting.
3. For Mode 3 (Youth Football), verify official team names, tournament names, dates, and public facts via web search. Never invent scores or direct quotes.
4. For Mode 4 (Instagram), follow `references/mode4-instagram-to-draft.md` to extract images, overlaid text, and caption first.

### Step 2: Draft Using the Mode Blueprint

Apply the exact structure, formatting rules, and voice blend defined in the selected mode reference:

- **Mode 1 (v5 Forensic Anti-AI Pipeline)**: Follow `references/mode1-cha-byung-jik-leecord.md`:
  - **Amplify verified human signals**: dense info-packed Paragraph 1, blunt emotional Korean vocabulary (`피가 거꾸로 솟는`, `때려죽인`, `싸잡아`), Lee.cord's `'개념' 조사` spacing, natural phrase repetition (do not over-polish with synonyms), bold direct stances, and an observation-based closing that returns to Paragraph 1.
  - **Eliminate remaining AI tells**: zero 3-item noun enumerations (`A도 B도 C도`, `A와 B, C`), zero aphoristic/generalizing parentheticals (`(결국 ~하는 사람들이다)`), zero edge-softening hedges (`~에 가깝다`, `~일 뿐이다`, `점은 분명하다`, `동시에 ~도 함께`), zero 3-consecutive-short-sentence rhythm tricks, zero blueprint-neat 1-role-per-paragraph symmetry, zero rhetorical-question endings (`~아닐까?`), and 0 to 1 sentence-initial logical connectors.
- **Mode 2**: Combine Lee Dong-jin's analytical spine with Lee.cord's exact blog voice and format (`*스포일러 포함`, metadata block, `<작품명>`, `'개념' 조사`, short noun-phrase subheadings, `평점 x / 5`).
- **Mode 3**: Mark missing field details with explicit `[확인 필요]` or `[감독 코멘트 보완 필요]` slots.
- **Mode 4**: Calibrate length strictly to source density (450 to 750 chars for single-photo briefs; 1,000 to 1,600 chars for carousel/card-news posts).

### Step 3: Run the Quality and Forensic Audit

Run `python3 scripts/manuscript_audit.py --mode <1-4> <draft.txt>` when shell access is available, or verify manually. Fix all `FAIL` findings and Mode 1 v5 forensic warnings before outputting.

## Gotchas

- Never use parentheses `(...)` for polished universal maxims; in Lee.cord's real writing, parentheses hold short dry asides or factual clarifications only.
- Never list 3 nouns in a row (`A도 B도 C도` or `A와 B, C`); cap enumerations at 1 or 2 concrete items.
- Do not soften sharp arguments with `~에 가깝다`, `~일 뿐이다`, `분명하다`, or `동시에 ~도 함께`.
- Lee.cord NEVER uses polite endings (`~해요`, `~습니다`), emojis, exclamation marks (`!`), or casual internet slang in reviews or columns.
