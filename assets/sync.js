/* Lee.cord Writer — 기기 간 실시간 클라우드 동기화 (GitHub 비공개 Gist + AES-GCM 암호화)
   - 보관함, 문학 시리즈(챕터·위키), 초안, 입력칸, 영화 검색 캐시, 설정 및 (선택 시) 암호화된 AI API 키를 동기화한다.
   - Node 환경에서는 module.exports 로도 불러올 수 있다. */
(function (root) {
  "use strict";

  const SYNC_KEY = "lcw.sync";
  const GIST_FILE = "leecord-writer-sync.json";
  const GIST_DESC = "[Lee.cord Writer Sync] 기기 간 원고·시리즈·설정 동기화 (비공개)";
  const TOMBSTONE_TTL_MS = 90 * 24 * 3600 * 1000;

  let hooks = null;
  let pushTimer = null;
  let syncing = false;
  let lastPullAt = 0;
  let dirty = false;      // 아직 올리지 못한 로컬 변경이 있는지
  let changeSeq = 0;      // 동기화 도중 새 변경이 생겼는지 판별용
  let lastEtag = "";      // 원격 변경 여부를 싸게 확인(304는 GitHub 사용량에 포함되지 않음)
  let pollTimer = null;
  const POLL_MS = 30000;  // 화면이 켜져 있는 동안 원격 변경 확인 간격

  function hasStorage() {
    try { return typeof localStorage !== "undefined" && localStorage !== null; }
    catch { return false; }
  }

  function getConfig() {
    const def = { token: "", gistId: "", syncApiKey: true, lastSyncAt: 0 };
    if (!hasStorage()) return def;
    try {
      const raw = localStorage.getItem(SYNC_KEY);
      return raw ? Object.assign({}, def, JSON.parse(raw)) : def;
    } catch { return def; }
  }

  function normalizeToken(t) {
    return String(t || "").trim().replace(/^["']|["']$/g, "");
  }

  function setConfig(patch) {
    const nextPatch = Object.assign({}, patch);
    if (nextPatch.token !== undefined) nextPatch.token = normalizeToken(nextPatch.token);
    const next = Object.assign({}, getConfig(), nextPatch);
    if (hasStorage()) {
      try { localStorage.setItem(SYNC_KEY, JSON.stringify(next)); } catch {}
    }
    return next;
  }

  /* ── Base64 & AES-GCM 암호화 ───────────────────────────── */
  function toB64(bytes) {
    if (typeof Buffer !== "undefined") return Buffer.from(bytes).toString("base64");
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  function fromB64(str) {
    if (typeof Buffer !== "undefined") return new Uint8Array(Buffer.from(str, "base64"));
    const bin = atob(str);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function getSubtle() {
    const c = (typeof crypto !== "undefined" && crypto) || (typeof globalThis !== "undefined" && globalThis.crypto);
    return c && c.subtle ? c : null;
  }

  async function deriveAesKey(token, salt) {
    const c = getSubtle();
    if (!c) throw new Error("이 브라우저 환경은 Web Crypto 암호화를 지원하지 않습니다.");
    const enc = new TextEncoder();
    const keyMat = await c.subtle.importKey("raw", enc.encode(token), "PBKDF2", false, ["deriveKey"]);
    return c.subtle.deriveKey(
      { name: "PBKDF2", salt, iterations: 100000, hash: "SHA-256" },
      keyMat,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"]
    );
  }

  async function encryptApiKey(apiKey, token) {
    if (!apiKey || !token) return null;
    const c = getSubtle();
    if (!c) return null;
    const salt = c.getRandomValues(new Uint8Array(16));
    const iv = c.getRandomValues(new Uint8Array(12));
    const key = await deriveAesKey(token, salt);
    const cipher = await c.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(apiKey));
    return { salt: toB64(salt), iv: toB64(iv), data: toB64(new Uint8Array(cipher)) };
  }

  async function decryptApiKey(encObj, token) {
    if (!encObj || !encObj.salt || !encObj.iv || !encObj.data || !token) return "";
    const c = getSubtle();
    if (!c) return "";
    try {
      const salt = fromB64(encObj.salt);
      const iv = fromB64(encObj.iv);
      const data = fromB64(encObj.data);
      const key = await deriveAesKey(token, salt);
      const plain = await c.subtle.decrypt({ name: "AES-GCM", iv }, key, data);
      return new TextDecoder().decode(plain);
    } catch {
      return "";
    }
  }

  /* ── 타임스탬프 기반 스마트 병합 ────────────────────────── */
  function mergeDeletedMap(a, b, now) {
    const out = {};
    const cutoff = (now || Date.now()) - TOMBSTONE_TTL_MS;
    for (const src of [a || {}, b || {}]) {
      for (const [k, ts] of Object.entries(src)) {
        const n = Number(ts) || 0;
        if (n >= cutoff && (!out[k] || n > out[k])) out[k] = n;
      }
    }
    return out;
  }

  function mergeChapters(chsA, chsB, seriesId, delChapters) {
    const map = new Map();
    for (const ch of [...(chsA || []), ...(chsB || [])]) {
      if (!ch || ch.id == null) continue;
      const key = String(ch.id);
      const delTs = delChapters[`${seriesId}:${key}`] || 0;
      const ts = Number(ch.updatedAt || ch.id || 0);
      if (delTs && delTs >= ts) continue;
      const prev = map.get(key);
      if (!prev || ts >= Number(prev.updatedAt || prev.id || 0)) map.set(key, Object.assign({}, ch));
    }
    return [...map.values()].sort((x, y) => (Number(x.no) || 0) - (Number(y.no) || 0) || (Number(x.id) || 0) - (Number(y.id) || 0));
  }

  function mergeSeries(listA, listB, delSeries, delChapters) {
    const map = new Map();
    for (const s of [...(listA || []), ...(listB || [])]) {
      if (!s || s.id == null) continue;
      const key = String(s.id);
      const delTs = delSeries[key] || 0;
      const ts = Number(s.updatedAt || s.createdAt || s.id || 0);
      if (delTs && delTs >= ts) continue;
      const prev = map.get(key);
      if (!prev) {
        const copy = Object.assign({}, s);
        copy.chapters = mergeChapters(s.chapters, [], key, delChapters);
        map.set(key, copy);
      } else {
        const prevTs = Number(prev.updatedAt || prev.createdAt || prev.id || 0);
        const newer = ts >= prevTs ? s : prev;
        const base = Object.assign({}, newer);
        const wA = (prev.wiki && prev.wiki.updatedAt) || prevTs;
        const wB = (s.wiki && s.wiki.updatedAt) || ts;
        base.wiki = wB >= wA ? Object.assign({}, s.wiki || prev.wiki || {}) : Object.assign({}, prev.wiki || s.wiki || {});
        base.chapters = mergeChapters(prev.chapters, s.chapters, key, delChapters);
        base.updatedAt = Math.max(prevTs, ts);
        map.set(key, base);
      }
    }
    return [...map.values()].sort((x, y) => (Number(y.updatedAt) || 0) - (Number(x.updatedAt) || 0));
  }

  function mergeVault(listA, listB, delVault) {
    const map = new Map();
    for (const it of [...(listA || []), ...(listB || [])]) {
      if (!it || it.id == null) continue;
      const key = String(it.id);
      const delTs = delVault[key] || 0;
      const ts = Number(it.updatedAt || it.id || 0);
      if (delTs && delTs >= ts) continue;
      const prev = map.get(key);
      if (!prev || ts >= Number(prev.updatedAt || prev.id || 0)) map.set(key, Object.assign({}, it));
    }
    return [...map.values()].sort((x, y) => (Number(y.updatedAt || y.id) || 0) - (Number(x.updatedAt || x.id) || 0)).slice(0, 80);
  }

  function pickNewerBox(a, b, fallbackVal) {
    const ta = (a && Number(a.updatedAt)) || 0;
    const tb = (b && Number(b.updatedAt)) || 0;
    if (!a && !b) return { value: fallbackVal, updatedAt: 0 };
    if (!b) return Object.assign({}, a);
    if (!a) return Object.assign({}, b);
    return tb >= ta ? Object.assign({}, b) : Object.assign({}, a);
  }

  function mergeRecordMap(mapA, mapB) {
    const out = {};
    const keys = new Set([...Object.keys(mapA || {}), ...Object.keys(mapB || {})]);
    for (const k of keys) {
      const a = mapA && mapA[k];
      const b = mapB && mapB[k];
      const ta = (a && Number(a.updatedAt)) || 0;
      const tb = (b && Number(b.updatedAt)) || 0;
      if (a && (!b || ta > tb)) out[k] = Object.assign({}, a);
      else if (b) out[k] = Object.assign({}, b);
    }
    return out;
  }

  function sanitizeSettings(s) {
    if (!s) return null;
    const out = Object.assign({}, s);
    delete out.apiKey;
    return out;
  }

  function mergeSnapshots(local, remote, now) {
    local = local || {};
    remote = remote || {};
    now = now || Date.now();
    const deleted = {
      vault: mergeDeletedMap(local.deleted && local.deleted.vault, remote.deleted && remote.deleted.vault, now),
      series: mergeDeletedMap(local.deleted && local.deleted.series, remote.deleted && remote.deleted.series, now),
      chapters: mergeDeletedMap(local.deleted && local.deleted.chapters, remote.deleted && remote.deleted.chapters, now),
    };

    const sLoc = sanitizeSettings(local.settings);
    const sRem = sanitizeSettings(remote.settings);
    const tLoc = (sLoc && Number(sLoc.updatedAt)) || 0;
    const tRem = (sRem && Number(sRem.updatedAt)) || 0;
    const mergedSettings = tRem > tLoc ? sRem : (sLoc || sRem || {});

    const kLocT = Number(local.encryptedApiKeyUpdatedAt || tLoc || 0);
    const kRemT = Number(remote.encryptedApiKeyUpdatedAt || tRem || 0);
    let encryptedApiKey = null;
    let encryptedApiKeyUpdatedAt = 0;
    if (local.encryptedApiKey && remote.encryptedApiKey) {
      if (kRemT > kLocT) { encryptedApiKey = remote.encryptedApiKey; encryptedApiKeyUpdatedAt = kRemT; }
      else { encryptedApiKey = local.encryptedApiKey; encryptedApiKeyUpdatedAt = kLocT; }
    } else if (remote.encryptedApiKey) {
      encryptedApiKey = remote.encryptedApiKey; encryptedApiKeyUpdatedAt = kRemT;
    } else if (local.encryptedApiKey) {
      encryptedApiKey = local.encryptedApiKey; encryptedApiKeyUpdatedAt = kLocT;
    }

    return {
      version: 1,
      updatedAt: Math.max(Number(local.updatedAt) || 0, Number(remote.updatedAt) || 0, now),
      mode: pickNewerBox(local.mode, remote.mode, "news"),
      draft: pickNewerBox(local.draft, remote.draft, ""),
      settings: mergedSettings,
      encryptedApiKey,
      encryptedApiKeyUpdatedAt,
      forms: mergeRecordMap(local.forms, remote.forms),
      filmCache: mergeRecordMap(local.filmCache, remote.filmCache),
      vault: mergeVault(local.vault, remote.vault, deleted.vault),
      series: mergeSeries(local.series, remote.series, deleted.series, deleted.chapters),
      deleted,
    };
  }

  function comparablePayload(snap) {
    const c = Object.assign({}, snap);
    delete c.updatedAt;
    return JSON.stringify(c);
  }

  /* ── GitHub Gist HTTP 통신 ─────────────────────────────── */
  function gistHeaders(token) {
    return {
      Authorization: "Bearer " + token,
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json",
    };
  }

  async function ghJson(url, opts) {
    // 브라우저가 GitHub API 응답(최대 60초)을 캐시해 다른 기기의 최신 내용을 못 보는 문제 방지
    const res = await fetch(url, Object.assign({ cache: "no-store" }, opts));
    if (!res.ok) {
      let msg = String(res.status);
      try { const d = await res.json(); if (d && d.message) msg = `${res.status} (${d.message})`; } catch {}
      if (res.status === 401) msg = "GitHub 토큰이 유효하지 않거나 만료되었습니다. 새 토큰(gist 권한)을 발급해 주세요.";
      else if (res.status === 403) msg = "GitHub 토큰에 gist 권한이 없습니다. ‘토큰 만들기 ↗’ 링크로 gist가 체크된 토큰을 발급해 주세요.";
      const err = new Error(msg);
      err.status = res.status;
      throw err;
    }
    return res.json();
  }

  async function extractGistPayload(gist, token) {
    const f = gist && gist.files && gist.files[GIST_FILE];
    if (!f) return null;
    let raw = f.content || "";
    if (f.truncated && f.raw_url) {
      const r = await fetch(f.raw_url, { cache: "no-store", headers: { Authorization: "Bearer " + token } });
      if (r.ok) raw = await r.text();
    }
    if (!raw.trim()) return null;
    return JSON.parse(raw);
  }

  async function findExistingGist(token) {
    const list = await ghJson("https://api.github.com/gists?per_page=100", {
      headers: { Authorization: "Bearer " + token, Accept: "application/vnd.github+json" },
    });
    return (list || []).find(g => g.files && g.files[GIST_FILE]) || null;
  }

  async function createGist(token, payload) {
    return ghJson("https://api.github.com/gists", {
      method: "POST",
      headers: gistHeaders(token),
      body: JSON.stringify({
        description: GIST_DESC,
        public: false,
        files: { [GIST_FILE]: { content: JSON.stringify(payload, null, 2) } },
      }),
    });
  }

  async function updateGist(token, gistId, payload) {
    return ghJson(`https://api.github.com/gists/${encodeURIComponent(gistId)}`, {
      method: "PATCH",
      headers: gistHeaders(token),
      body: JSON.stringify({
        files: { [GIST_FILE]: { content: JSON.stringify(payload, null, 2) } },
      }),
    });
  }

  /* ── 동기화 제어 ───────────────────────────────────────── */
  function emitStatus(text, state) {
    if (hooks && hooks.onStatus) hooks.onStatus(text, state);
  }

  async function buildPreparedLocal(cfg) {
    const snap = hooks && hooks.getLocalSnapshot ? hooks.getLocalSnapshot() : {};
    const out = Object.assign({}, snap);
    const plainKey = out.plainApiKey || (out.settings && out.settings.apiKey) || "";
    out.settings = sanitizeSettings(out.settings || {});
    if (cfg.syncApiKey !== false && plainKey && cfg.token) {
      out.encryptedApiKey = await encryptApiKey(plainKey, cfg.token);
      out.encryptedApiKeyUpdatedAt = Number((out.settings && out.settings.updatedAt) || out.updatedAt || Date.now());
    } else {
      out.encryptedApiKey = null;
      out.encryptedApiKeyUpdatedAt = 0;
    }
    delete out.plainApiKey;
    return out;
  }

  async function syncNow(opts) {
    opts = opts || {};
    const cfg = getConfig();
    if (!cfg.token) {
      if (!opts.quiet) emitStatus("동기화 미연결", "idle");
      return { ok: false, reason: "no_token" };
    }
    if (syncing) return { ok: false, reason: "busy" };
    syncing = true;
    const seqAtStart = changeSeq;
    emitStatus("동기화 중…", "busy");
    try {
      const localSnap = await buildPreparedLocal(cfg);
      let gist = null;
      let gistId = cfg.gistId;
      if (gistId) {
        try {
          gist = await ghJson(`https://api.github.com/gists/${encodeURIComponent(gistId)}`, {
            headers: { Authorization: "Bearer " + cfg.token, Accept: "application/vnd.github+json" },
          });
        } catch (e) {
          if (e.status === 404) { gistId = ""; gist = null; }
          else throw e;
        }
      }
      if (!gist) {
        gist = await findExistingGist(cfg.token);
        if (gist) gistId = gist.id;
      }

      let remoteSnap = null;
      if (gist) {
        remoteSnap = await extractGistPayload(gist, cfg.token);
      } else {
        gist = await createGist(cfg.token, localSnap);
        gistId = gist.id;
        remoteSnap = localSnap;
      }

      const merged = mergeSnapshots(localSnap, remoteSnap || {});
      let decryptedApiKey = "";
      if (cfg.syncApiKey !== false && merged.encryptedApiKey) {
        decryptedApiKey = await decryptApiKey(merged.encryptedApiKey, cfg.token);
      }

      if (!remoteSnap || comparablePayload(merged) !== comparablePayload(remoteSnap)) {
        await updateGist(cfg.token, gistId, merged);
      }

      lastPullAt = Date.now();
      lastEtag = "";
      if (changeSeq === seqAtStart) dirty = false;
      setConfig({ gistId, lastSyncAt: lastPullAt });
      if (hooks && hooks.applyMergedSnapshot) {
        hooks.applyMergedSnapshot(merged, decryptedApiKey);
      }
      emitStatus("동기화 완료", "ok");
      return { ok: true, gistId, merged };
    } catch (e) {
      if (!e.status && (e.name === "TypeError" || /fetch|network|Load failed/i.test(e.message || ""))) {
        emitStatus("오프라인 · 연결되면 자동 동기화", "idle");
      } else {
        emitStatus("동기화 오류: " + e.message, "error");
      }
      return { ok: false, error: e };
    } finally {
      syncing = false;
      if (dirty && changeSeq !== seqAtStart) schedulePush(1500);
    }
  }

  // 원격(다른 기기)에 바뀐 내용이 있는지 확인하고, 있으면 받아와 병합
  async function pollRemote() {
    const cfg = getConfig();
    if (!cfg.token || syncing) return;
    if (typeof navigator !== "undefined" && navigator.onLine === false) return;
    if (dirty) return syncNow({ quiet: true });
    if (!cfg.gistId) return syncNow({ quiet: true });
    try {
      const headers = { Authorization: "Bearer " + cfg.token, Accept: "application/vnd.github+json" };
      if (lastEtag) headers["If-None-Match"] = lastEtag;
      const res = await fetch(`https://api.github.com/gists/${encodeURIComponent(cfg.gistId)}`, { cache: "no-store", headers });
      if (res.status === 304) { lastPullAt = Date.now(); return; }
      const etag = res.headers.get("ETag") || "";
      if (!res.ok) return syncNow({ quiet: true });
      await syncNow({ quiet: true });
      lastEtag = etag;
    } catch {
      emitStatus("오프라인 · 연결되면 자동 동기화", "idle");
    }
  }

  function startPolling() {
    clearInterval(pollTimer);
    pollTimer = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      pollRemote();
    }, POLL_MS);
  }

  async function connect(token, syncApiKey) {
    token = normalizeToken(token);
    if (!token) throw new Error("GitHub 토큰을 입력하세요.");
    setConfig({ token, syncApiKey: syncApiKey !== false });
    return syncNow({ quiet: false });
  }

  function disconnect() {
    clearTimeout(pushTimer);
    setConfig({ token: "", gistId: "", lastSyncAt: 0 });
    emitStatus("동기화 해제", "idle");
  }

  function schedulePush(delayMs) {
    changeSeq++;
    dirty = true;
    const cfg = getConfig();
    if (!cfg.token) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => { syncNow({ quiet: true }); }, delayMs || 2500);
  }

  function pushNow() {
    clearTimeout(pushTimer);
    return syncNow({ quiet: true });
  }

  function exportBackup(localSnap) {
    const copy = Object.assign({}, localSnap || (hooks && hooks.getLocalSnapshot ? hooks.getLocalSnapshot() : {}));
    delete copy.plainApiKey;
    delete copy.encryptedApiKey;
    delete copy.encryptedApiKeyUpdatedAt;
    if (copy.settings) copy.settings = sanitizeSettings(copy.settings);
    copy.exportedAt = Date.now();
    return JSON.stringify(copy, null, 2);
  }

  function importBackup(jsonText) {
    const parsed = JSON.parse(jsonText);
    if (!parsed || typeof parsed !== "object" || (!parsed.vault && !parsed.series && !parsed.draft && !parsed.forms)) {
      throw new Error("올바른 Lee.cord Writer 백업 파일이 아닙니다.");
    }
    const localSnap = hooks && hooks.getLocalSnapshot ? hooks.getLocalSnapshot() : {};
    const merged = mergeSnapshots(localSnap, parsed);
    if (hooks && hooks.applyMergedSnapshot) hooks.applyMergedSnapshot(merged, "");
    schedulePush(300);
    return merged;
  }

  function buildSyncLink(baseUrl) {
    const cfg = getConfig();
    if (!cfg.token) return "";
    const base = baseUrl || (typeof location !== "undefined" ? location.origin + location.pathname + location.search : "");
    return `${base}#sync=${encodeURIComponent(cfg.token)}&key=${cfg.syncApiKey !== false ? "1" : "0"}`;
  }

  function consumeHashToken() {
    if (typeof location === "undefined" || !location.hash || !location.hash.startsWith("#sync=")) return false;
    try {
      const params = new URLSearchParams(location.hash.slice(1));
      const token = normalizeToken(params.get("sync"));
      if (!token) return false;
      const syncApiKey = params.get("key") !== "0";
      if (typeof history !== "undefined" && history.replaceState) {
        history.replaceState(null, "", location.pathname + location.search);
      }
      setConfig({ token, syncApiKey });
      return true;
    } catch {
      return false;
    }
  }

  function init(h) {
    hooks = h;
    const fromHash = consumeHashToken();
    const cfg = getConfig();
    if (cfg.token) {
      syncNow({ quiet: !fromHash });
    } else {
      emitStatus("기기 동기화", "idle");
    }
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", () => {
        if (!getConfig().token) return;
        if (document.visibilityState === "visible") {
          // 다른 기기에서 쓰다 돌아오면 바로 최신 내용 받기
          if (Date.now() - lastPullAt > 5000) pollRemote();
        } else if (dirty) {
          // 앱 전환·화면 끄기 직전, 못 올린 변경을 즉시 올림
          clearTimeout(pushTimer);
          syncNow({ quiet: true });
        }
      });
    }
    if (typeof window !== "undefined" && window.addEventListener) {
      window.addEventListener("online", () => { if (getConfig().token) syncNow({ quiet: true }); });
      window.addEventListener("focus", () => { if (getConfig().token && Date.now() - lastPullAt > 5000) pollRemote(); });
    }
    startPolling();
  }

  const api = {
    GIST_FILE,
    getConfig,
    setConfig,
    encryptApiKey,
    decryptApiKey,
    mergeSnapshots,
    connect,
    disconnect,
    syncNow,
    pushNow,
    pollRemote,
    schedulePush,
    exportBackup,
    importBackup,
    buildSyncLink,
    consumeHashToken,
    init,
  };

  root.CloudSync = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
