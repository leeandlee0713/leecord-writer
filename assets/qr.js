/* Lee.cord Writer — 자체 QR 코드 생성기 (외부 라이브러리·API 없음)
   다른 기기 연결 링크를 휴대폰 카메라로 바로 찍을 수 있게 SVG QR을 만든다.
   - 바이트 모드, 오류 정정 M, 버전 1~20 자동 선택, 8개 마스크 중 벌점이 가장 낮은 것 사용
   - QR.toSVG(text, { size }) → SVG 문자열, QR.matrix(text) → boolean[][] */
(function (root) {
  "use strict";

  // 버전별 [블록당 오류정정 코드워드 수, 그룹1 블록 수, 그룹1 블록당 데이터 코드워드, 그룹2 블록 수, 그룹2 블록당 데이터 코드워드] (ECC M)
  const EC_M = [
    null,
    [10, 1, 16, 0, 0], [16, 1, 28, 0, 0], [26, 1, 44, 0, 0], [18, 2, 32, 0, 0], [24, 2, 43, 0, 0],
    [16, 4, 27, 0, 0], [18, 4, 31, 0, 0], [22, 2, 38, 2, 39], [22, 3, 36, 2, 37], [26, 4, 43, 1, 44],
    [30, 1, 50, 4, 51], [22, 6, 36, 2, 37], [22, 8, 37, 1, 38], [24, 4, 40, 5, 41], [24, 5, 41, 5, 42],
    [28, 7, 45, 3, 46], [28, 10, 46, 1, 47], [26, 9, 43, 4, 44], [26, 3, 44, 11, 45], [26, 3, 41, 13, 42],
  ];
  const ALIGN = [
    null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50],
    [6, 30, 54], [6, 32, 58], [6, 34, 62], [6, 26, 46, 66], [6, 26, 48, 70], [6, 26, 50, 74], [6, 30, 54, 78],
    [6, 30, 56, 82], [6, 30, 58, 86], [6, 34, 62, 90],
  ];

  /* ── GF(256) 리드-솔로몬 ── */
  const EXP = new Array(512), LOG = new Array(256);
  (function () {
    let x = 1;
    for (let i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 0x100) x ^= 0x11d; }
    for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  })();
  const gmul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);
  function rsGenerator(deg) {
    let g = [1];
    for (let i = 0; i < deg; i++) {
      const next = new Array(g.length + 1).fill(0);
      for (let j = 0; j < g.length; j++) { next[j] ^= g[j]; next[j + 1] ^= gmul(g[j], EXP[i]); }
      g = next;
    }
    return g;
  }
  function rsRemainder(data, deg) {
    const gen = rsGenerator(deg);
    const res = new Array(deg).fill(0);
    for (const b of data) {
      const f = b ^ res.shift();
      res.push(0);
      for (let i = 0; i < deg; i++) res[i] ^= gmul(gen[i + 1], f);
    }
    return res;
  }

  function utf8(text) {
    if (typeof TextEncoder !== "undefined") return Array.from(new TextEncoder().encode(text));
    return Array.from(Buffer.from(text, "utf8"));
  }

  function dataCapacity(v) { const e = EC_M[v]; return e[1] * e[2] + e[3] * e[4]; }

  function encodeData(bytes) {
    let v = 1;
    for (; v <= 20; v++) {
      const cc = v < 10 ? 8 : 16;
      if (4 + cc + bytes.length * 8 <= dataCapacity(v) * 8) break;
    }
    if (v > 20) throw new Error("QR로 담기엔 링크가 너무 깁니다.");
    const cap = dataCapacity(v);
    const bits = [];
    const put = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
    put(0b0100, 4);
    put(bytes.length, v < 10 ? 8 : 16);
    bytes.forEach(b => put(b, 8));
    put(0, Math.min(4, cap * 8 - bits.length));
    while (bits.length % 8) bits.push(0);
    const words = [];
    for (let i = 0; i < bits.length; i += 8) words.push(parseInt(bits.slice(i, i + 8).join(""), 2));
    for (let pad = 0xec; words.length < cap; pad ^= 0xec ^ 0x11) words.push(pad);
    // 블록 나누기 + 오류정정 + 교차 배치
    const [ecLen, g1, d1, g2, d2] = EC_M[v];
    const blocks = [];
    let k = 0;
    for (let i = 0; i < g1; i++) { blocks.push(words.slice(k, k + d1)); k += d1; }
    for (let i = 0; i < g2; i++) { blocks.push(words.slice(k, k + d2)); k += d2; }
    const ecs = blocks.map(b => rsRemainder(b, ecLen));
    const out = [];
    const maxD = Math.max(d1, d2);
    for (let i = 0; i < maxD; i++) blocks.forEach(b => { if (i < b.length) out.push(b[i]); });
    for (let i = 0; i < ecLen; i++) ecs.forEach(e => out.push(e[i]));
    return { version: v, codewords: out };
  }

  function bchFormat(mask) {
    const data = (0b00 << 3) | mask; // ECC M = 00
    let rem = data;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    return ((data << 10) | rem) ^ 0x5412;
  }
  function bchVersion(v) {
    let rem = v;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    return (v << 12) | rem;
  }

  const MASKS = [
    (r, c) => (r + c) % 2 === 0,
    (r) => r % 2 === 0,
    (r, c) => c % 3 === 0,
    (r, c) => (r + c) % 3 === 0,
    (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
    (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
    (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
    (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
  ];

  function build(version, codewords, mask) {
    const n = version * 4 + 17;
    const m = Array.from({ length: n }, () => new Array(n).fill(false));
    const fn = Array.from({ length: n }, () => new Array(n).fill(false));
    const set = (r, c, val) => { m[r][c] = val; fn[r][c] = true; };

    const finder = (r0, c0) => {
      for (let dr = -1; dr <= 7; dr++) for (let dc = -1; dc <= 7; dc++) {
        const r = r0 + dr, c = c0 + dc;
        if (r < 0 || c < 0 || r >= n || c >= n) continue;
        const inRing = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6 && (dr === 0 || dr === 6 || dc === 0 || dc === 6);
        const inCore = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        set(r, c, inRing || inCore);
      }
    };
    finder(0, 0); finder(0, n - 7); finder(n - 7, 0);
    for (let i = 8; i < n - 8; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    const al = ALIGN[version];
    for (const r of al) for (const c of al) {
      if ((r === 6 && c === 6) || (r === 6 && c === al[al.length - 1]) || (r === al[al.length - 1] && c === 6)) continue;
      for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++)
        set(r + dr, c + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
    }
    // 포맷 정보 자리 예약 + 다크 모듈
    const fmt = bchFormat(mask);
    for (let i = 0; i <= 5; i++) set(i, 8, ((fmt >>> i) & 1) === 1);
    set(7, 8, ((fmt >>> 6) & 1) === 1);
    set(8, 8, ((fmt >>> 7) & 1) === 1);
    set(8, 7, ((fmt >>> 8) & 1) === 1);
    for (let i = 9; i < 15; i++) set(8, 14 - i, ((fmt >>> i) & 1) === 1);
    for (let i = 0; i < 8; i++) set(8, n - 1 - i, ((fmt >>> i) & 1) === 1);
    for (let i = 8; i < 15; i++) set(n - 15 + i, 8, ((fmt >>> i) & 1) === 1);
    set(n - 8, 8, true);
    if (version >= 7) {
      const vb = bchVersion(version);
      for (let i = 0; i < 18; i++) {
        const bit = ((vb >>> i) & 1) === 1;
        const a = n - 11 + (i % 3), b = Math.floor(i / 3);
        set(a, b, bit); set(b, a, bit);
      }
    }
    // 데이터 지그재그 배치
    let bitIdx = 0;
    const total = codewords.length * 8;
    for (let right = n - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < n; vert++) {
        for (let j = 0; j < 2; j++) {
          const c = right - j;
          const upward = ((right + 1) & 2) === 0;
          const r = upward ? n - 1 - vert : vert;
          if (fn[r][c]) continue;
          let bit = false;
          if (bitIdx < total) bit = ((codewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1) === 1;
          bitIdx++;
          m[r][c] = MASKS[mask](r, c) ? !bit : bit;
        }
      }
    }
    return m;
  }

  function penalty(m) {
    const n = m.length;
    let p = 0;
    const runs = (get) => {
      for (let i = 0; i < n; i++) {
        let run = 1;
        for (let j = 1; j <= n; j++) {
          if (j < n && get(i, j) === get(i, j - 1)) run++;
          else { if (run >= 5) p += run - 2; run = 1; }
        }
      }
    };
    runs((i, j) => m[i][j]);
    runs((i, j) => m[j][i]);
    for (let r = 0; r < n - 1; r++) for (let c = 0; c < n - 1; c++) {
      const v = m[r][c];
      if (v === m[r][c + 1] && v === m[r + 1][c] && v === m[r + 1][c + 1]) p += 3;
    }
    const pat = [true, false, true, true, true, false, true];
    const hasFinderLike = (get, i, j) => {
      for (let k = 0; k < 7; k++) if (get(i, j + k) !== pat[k]) return false;
      const before = j - 4 >= 0 && [1, 2, 3, 4].every(d => !get(i, j - d));
      const after = j + 10 < n && [7, 8, 9, 10].every(d => !get(i, j + d));
      return before || after;
    };
    for (let i = 0; i < n; i++) for (let j = 0; j + 6 < n; j++) {
      if (hasFinderLike((a, b) => m[a][b], i, j)) p += 40;
      if (hasFinderLike((a, b) => m[b][a], i, j)) p += 40;
    }
    let dark = 0;
    m.forEach(row => row.forEach(v => { if (v) dark++; }));
    p += Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10;
    return p;
  }

  function matrix(text) {
    const { version, codewords } = encodeData(utf8(String(text)));
    let best = null, bestP = Infinity;
    for (let mask = 0; mask < 8; mask++) {
      const m = build(version, codewords, mask);
      const p = penalty(m);
      if (p < bestP) { bestP = p; best = m; }
    }
    return best;
  }

  function toSVG(text, opts) {
    const m = matrix(text);
    const n = m.length, quiet = 4, dim = n + quiet * 2;
    const size = (opts && opts.size) || 220;
    let d = "";
    m.forEach((row, r) => row.forEach((v, c) => { if (v) d += `M${c + quiet} ${r + quiet}h1v1h-1z`; }));
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dim} ${dim}" width="${size}" height="${size}" shape-rendering="crispEdges" role="img" aria-label="연결 QR 코드"><rect width="${dim}" height="${dim}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
  }

  const api = { matrix, toSVG };
  root.QR = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
