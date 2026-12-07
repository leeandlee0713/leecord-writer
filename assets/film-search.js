/* Lee.cord Writer — 영화/드라마 정보 자동 인터넷 검색 (CORS 허용 공개 API 사용)
   1. 한국어 위키백과 (ko.wikipedia.org/w/api.php?origin=*)
   2. Wikidata + 영어 위키백과 보완 폴백
   Node 환경에서는 module.exports 로도 불러올 수 있다. */
(function (root) {
  "use strict";

  /* ── 위키텍스트 인포박스 파서 ──────────────────────────── */
  function stripRefsAndComments(s) {
    return String(s || "")
      .replace(/<!--[\s\S]*?-->/g, "")
      .replace(/<ref[^>]*\/>/gi, "")
      .replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, "")
      .replace(/<\/?small>/gi, "")
      .replace(/'''?/g, "");
  }

  function splitTopLevelPipes(str) {
    const out = [];
    let cur = "";
    let br = 0; // {{ }}
    let sq = 0; // [[ ]]
    for (let i = 0; i < str.length; i++) {
      const two = str.slice(i, i + 2);
      if (two === "{{") { br++; cur += two; i++; continue; }
      if (two === "}}") { br = Math.max(0, br - 1); cur += two; i++; continue; }
      if (two === "[[") { sq++; cur += two; i++; continue; }
      if (two === "]]") { sq = Math.max(0, sq - 1); cur += two; i++; continue; }
      if (str[i] === "|" && br === 0 && sq === 0) {
        out.push(cur); cur = ""; continue;
      }
      cur += str[i];
    }
    out.push(cur);
    return out;
  }

  function cleanLinks(s) {
    return s
      .replace(/\[\[:?[a-z]{2}:[^\]|]+\|([^\]]+)\]\]/gi, "$1")
      .replace(/\[\[:?[a-z]{2}:([^\]]+)\]\]/gi, "$1")
      .replace(/\[\[[^\]|]+\|([^\]]+)\]\]/g, "$1")
      .replace(/\[\[([^\]]+)\]\]/g, "$1");
  }

  function formatFilmDateTemplate(inner) {
    const parts = splitTopLevelPipes(inner).slice(1).map(p => cleanLinks(p).trim());
    // {{영화 날짜|연|월|일|장소|연2|월2|일2|장소2}} -> 대한민국 우선
    const entries = [];
    let i = 0;
    while (i < parts.length) {
      if (/^\d{4}$/.test(parts[i])) {
        const y = parts[i];
        const m = /^\d{1,2}$/.test(parts[i + 1] || "") ? parts[i + 1] : "";
        const d = m && /^\d{1,2}$/.test(parts[i + 2] || "") ? parts[i + 2] : "";
        const skip = 1 + (m ? 1 : 0) + (d ? 1 : 0);
        let place = "";
        if (parts[i + skip] && !/^\d{4}$/.test(parts[i + skip])) {
          place = parts[i + skip].replace(/df=y|mf=y/gi, "").trim();
          i += skip + 1;
        } else {
          i += skip;
        }
        const dateStr = y + (m ? `년 ${Number(m)}월` : "년") + (d ? ` ${Number(d)}일` : "");
        entries.push({ dateStr, place });
      } else {
        i++;
      }
    }
    if (!entries.length) return parts.filter(p => p && !/^(?:df|mf)=/i.test(p)).join(" ");
    const kr = entries.find(e => /대한민국|한국|South Korea/i.test(e.place));
    const pick = kr || entries[0];
    return pick.place ? `${pick.dateStr} (${pick.place})` : pick.dateStr;
  }

  function expandTemplates(s) {
    let out = String(s || "");
    for (let pass = 0; pass < 4; pass++) {
      const next = out.replace(/\{\{([^{}]+)\}\}/g, (_, inner) => {
        const parts = splitTopLevelPipes(inner);
        const name = (parts[0] || "").trim().toLowerCase();
        if (name === "영화 날짜" || name === "film date") return formatFilmDateTemplate(inner);
        if (name === "출시일" || name === "시작일" || name === "개봉일" || name === "start date" || name === "release date") {
          const nums = parts.slice(1).map(p => p.trim()).filter(p => /^\d+$/.test(p));
          if (nums.length >= 3) return `${nums[0]}년 ${Number(nums[1])}월 ${Number(nums[2])}일`;
          if (nums.length >= 1) return `${nums[0]}년`;
        }
        if (name === "원작" || name === "based on") {
          const author = cleanLinks(parts[1] || "").trim();
          const kind = cleanLinks(parts[2] || "").trim();
          const title = cleanLinks(parts[3] || "").trim();
          if (title && author) return `${author} 《${title}》${kind ? ` (${kind})` : ""}`;
          return [author, title, kind].filter(Boolean).join(" ");
        }
        if (name === "plainlist" || name === "ubl" || name === "unbulleted list" || name === "hlist") {
          return parts.slice(1).map(x => x.replace(/^\s*\*\s*/gm, "").trim()).filter(Boolean).join(", ");
        }
        if (/^us\$|환율|통화/i.test(name)) return parts.slice(1).join(" ");
        if (name === "언어" || name === "lang" || /^llang$/i.test(name)) return parts.slice(2).join(" ");
        return parts.slice(1).filter(p => !/=/.test(p)).join(", ");
      });
      if (next === out) break;
      out = next;
    }
    return out;
  }

  function cleanValue(raw) {
    let s = stripRefsAndComments(raw);
    s = expandTemplates(s);
    s = cleanLinks(s);
    s = s.replace(/<br\s*\/?>/gi, ", ")
      .replace(/^\s*\*\s*/gm, "")
      .trim()
      .replace(/\n+/g, ", ")
      .replace(/\s*,\s*(?:,\s*)+/g, ", ")
      .replace(/^[\s,]+|[\s,]+$/g, "")
      .replace(/\s{2,}/g, " ");
    return s;
  }

  function extractInfoboxParams(wikitext) {
    const src = stripRefsAndComments(wikitext);
    const startMatch = src.match(/\{\{\s*(?:영화|드라마|텔레비전\s*프로그램|애니메이션|Infobox\s+film|Infobox\s+television)[^\n|}]*/i);
    if (!startMatch) return {};
    let idx = startMatch.index + 2;
    let depth = 1;
    let body = "";
    while (idx < src.length && depth > 0) {
      const two = src.slice(idx, idx + 2);
      if (two === "{{") { depth++; body += two; idx += 2; continue; }
      if (two === "}}") {
        depth--;
        if (depth === 0) break;
        body += two; idx += 2; continue;
      }
      body += src[idx];
      idx++;
    }
    const params = {};
    for (const part of splitTopLevelPipes(body).slice(1)) {
      const eq = part.indexOf("=");
      if (eq === -1) continue;
      const k = part.slice(0, eq).trim().toLowerCase();
      const v = cleanValue(part.slice(eq + 1));
      if (k && v) params[k] = v;
    }
    return params;
  }

  function parseKoreanInfobox(wikitext) {
    const p = extractInfoboxParams(wikitext);
    const pick = (...keys) => {
      for (const k of keys) if (p[k]) return p[k];
      return "";
    };
    const runtimeRaw = pick("시간", "상영 시간", "상영시간", "러닝타임", "분량", "방송 시간", "runtime");
    const mMin = runtimeRaw.match(/(\d+\s*분)/);
    const runtime = mMin ? mMin[1].replace(/\s+/g, "") : runtimeRaw;

    const castRaw = pick("출연", "주연", "등장인물", "starring");
    const cast = castRaw ? castRaw.split(/\s*,\s*/).filter(Boolean).slice(0, 6).join(", ") : "";

    return {
      director: pick("감독", "연출", "총감독", "director"),
      writer: pick("각본", "극본", "작가", "writer", "screenplay"),
      origin: pick("원작", "based_on", "based on"),
      release: pick("개봉", "개봉일", "방영", "방영일", "공개", "공개일", "방송 기간", "released"),
      runtime,
      cast,
      music: pick("음악", "music"),
      genre: pick("장르", "genre"),
    };
  }

  /* ── 위키백과 & Wikidata 검색 ─────────────────────────── */
  async function jsonGet(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  function scoreTitle(pageTitle, queryTitle) {
    const norm = (s) => s.toLowerCase().replace(/\([^)]*\)/g, "").replace(/[\s《》<>·:!?.,'"-]/g, "");
    const pt = norm(pageTitle);
    const qt = norm(queryTitle);
    let score = 0;
    if (pt === qt) score += 100;
    else if (pt.startsWith(qt) || qt.startsWith(pt)) score += 40;
    if (/\(영화\)|\(드라마\)|\(애니메이션\)|\(film\)/i.test(pageTitle)) score += 60;
    if (/동음이의|disambiguation|사운드트랙|OST|목록/i.test(pageTitle)) score -= 120;
    return score;
  }

  async function searchWikiLang(lang, queryTerms, origTitle) {
    const base = `https://${lang}.wikipedia.org/w/api.php`;
    const candidates = new Map();
    for (const q of queryTerms) {
      try {
        const d = await jsonGet(`${base}?action=query&list=search&srsearch=${encodeURIComponent(q)}&srlimit=5&format=json&origin=*`);
        for (const item of (d.query && d.query.search) || []) {
          if (!candidates.has(item.title)) candidates.set(item.title, scoreTitle(item.title, origTitle));
        }
        const best = [...candidates.entries()].sort((a, b) => b[1] - a[1])[0];
        if (best && best[1] >= 100) break;
      } catch {}
    }
    const ordered = [...candidates.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([t]) => t);
    for (const title of ordered) {
      try {
        const d = await jsonGet(
          `${base}?action=query&titles=${encodeURIComponent(title)}&prop=revisions|extracts|pageprops&rvprop=content&rvslots=main&rvsection=0&exintro=1&explaintext=1&redirects=1&format=json&origin=*`
        );
        const pages = Object.values((d.query && d.query.pages) || {});
        const page = pages[0];
        if (!page || page.missing !== undefined) continue;
        const wt = (page.revisions && page.revisions[0] && page.revisions[0].slots && page.revisions[0].slots.main && page.revisions[0].slots.main["*"]) || "";
        const info = parseKoreanInfobox(wt);
        const hasFilmField = info.director || info.release || info.runtime || /영화|film|드라마|television/i.test(page.extract || "");
        if (!hasFilmField) continue;
        const summary = (page.extract || "").split(/(?<=[.!?])\s+/).slice(0, 2).join(" ").trim();
        return Object.assign(info, {
          matchedTitle: page.title,
          summary,
          qid: (page.pageprops && page.pageprops.wikibase_item) || "",
          sourceUrl: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, "_"))}`,
        });
      } catch {}
    }
    return null;
  }

  async function fetchWikidataSupplement(qid) {
    if (!qid) return {};
    try {
      const d = await jsonGet(`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(qid)}&props=claims&format=json&origin=*`);
      const claims = (d.entities && d.entities[qid] && d.entities[qid].claims) || {};
      const ids = [];
      for (const prop of ["P57", "P58", "P161"]) {
        for (const c of (claims[prop] || []).slice(0, 4)) {
          const id = c.mainsnak && c.mainsnak.datavalue && c.mainsnak.datavalue.value && c.mainsnak.datavalue.value.id;
          if (id) ids.push(id);
        }
      }
      let labels = {};
      if (ids.length) {
        const ld = await jsonGet(`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${ids.join("|")}&props=labels&languages=ko|en&format=json&origin=*`);
        for (const [id, ent] of Object.entries(ld.entities || {})) {
          const lb = ent.labels && (ent.labels.ko || ent.labels.en);
          if (lb && lb.value) labels[id] = lb.value;
        }
      }
      const getNames = (prop) => (claims[prop] || []).slice(0, 4)
        .map(c => labels[c.mainsnak && c.mainsnak.datavalue && c.mainsnak.datavalue.value && c.mainsnak.datavalue.value.id])
        .filter(Boolean).join(", ");
      const dur = claims.P2047 && claims.P2047[0] && claims.P2047[0].mainsnak && claims.P2047[0].mainsnak.datavalue && claims.P2047[0].mainsnak.datavalue.value && claims.P2047[0].mainsnak.datavalue.value.amount;
      const pub = claims.P577 && claims.P577[0] && claims.P577[0].mainsnak && claims.P577[0].mainsnak.datavalue && claims.P577[0].mainsnak.datavalue.value && claims.P577[0].mainsnak.datavalue.value.time;
      let release = "";
      if (pub) {
        const m = pub.match(/\+?(\d{4})-(\d{2})-(\d{2})/);
        if (m) release = m[2] === "00" ? `${m[1]}년` : `${m[1]}년 ${Number(m[2])}월 ${Number(m[3])}일`;
      }
      return {
        director: getNames("P57"),
        writer: getNames("P58"),
        cast: getNames("P161"),
        runtime: dur ? `${Math.round(Number(dur.replace("+", "")))}분` : "",
        release,
      };
    } catch { return {}; }
  }

  async function search(title) {
    title = String(title || "").trim();
    if (!title) return null;
    const compact = title.replace(/\s+/g, "");
    const koQueries = [`${title} 영화`, title];
    if (compact !== title) koQueries.push(`${compact} 영화`, compact);

    let res = await searchWikiLang("ko", koQueries, title);
    const missingCore = !res || [res.director, res.release, res.runtime].filter(Boolean).length <= 1;

    if (res && missingCore && res.qid) {
      const wd = await fetchWikidataSupplement(res.qid);
      for (const k of ["director", "writer", "cast", "runtime", "release"]) {
        if (!res[k] && wd[k]) res[k] = wd[k];
      }
    }

    if (!res || !res.director || !res.release || !res.runtime) {
      const en = await searchWikiLang("en", [`${title} film`, title], title);
      if (en) {
        if (!res) res = en;
        else {
          for (const k of ["director", "writer", "origin", "release", "runtime", "cast", "genre", "summary"]) {
            if (!res[k] && en[k]) res[k] = en[k];
          }
        }
      }
    }

    if (!res) return null;
    res.query = title;
    res.updatedAt = Date.now();
    return res;
  }

  function formatBlock(info) {
    if (!info) return "";
    const rows = [
      ["작품명", info.matchedTitle || info.query],
      ["감독", info.director],
      ["각본", info.writer],
      ["원작", info.origin],
      ["개봉/방영일", info.release],
      ["러닝타임", info.runtime],
      ["출연", info.cast],
      ["장르", info.genre],
      ["개요", info.summary],
      ["출처", info.sourceUrl],
    ].filter(([, v]) => v);
    return rows.map(([k, v]) => `${k}: ${v}`).join("\n");
  }

  const api = { parseKoreanInfobox, search, formatBlock };
  root.FilmSearch = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
