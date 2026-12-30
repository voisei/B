/* 이미지에서 글자 줄과 글자 칸을 찾는다. OCR 없이 픽셀만 본다.
   detectText(rgba, w, h) -> { em, lines: [{ cy, em, pitch, dark, cells: [[x0, x1, 새단어인가], …] }] }
   줄은 읽는 순서로 정렬되어 있고 좌표는 입력 이미지의 픽셀이다. 페이지와 워커가 같은 파일을 쓴다. */
(root => {
  // 가로 또는 세로로 k칸 창의 최댓값(sign=1)·최솟값(sign=-1)을 구한다 (van Herk).
  function slide(src, w, h, k, sign, vertical) {
    const out = new Uint8Array(src.length), n = vertical ? h : w, m = vertical ? w : h;
    const step = vertical ? w : 1, jump = vertical ? 1 : w, r = k >> 1, len = n + 2 * r;
    const a = new Uint8Array(len), f = new Uint8Array(len), b = new Uint8Array(len);
    const pick = sign > 0 ? (p, q) => (p > q ? p : q) : (p, q) => (p < q ? p : q);
    for (let j = 0; j < m; j++) {
      const o = j * jump;
      for (let i = 0; i < len; i++) a[i] = src[o + Math.min(n - 1, Math.max(0, i - r)) * step];
      for (let i = 0; i < len; i++) f[i] = i % k ? pick(f[i - 1], a[i]) : a[i];
      for (let i = len - 1; i >= 0; i--) b[i] = i === len - 1 || (i + 1) % k === 0 ? a[i] : pick(b[i + 1], a[i]);
      for (let i = 0; i < n; i++) out[o + i * step] = pick(b[i], f[i + 2 * r]);
    }
    return out;
  }
  const square = (s, w, h, k, sign) => slide(slide(s, w, h, k, sign, false), w, h, k, sign, true);

  const quantile = (list, q) => {
    if (!list.length) return 0;
    const s = [...list].sort((a, b) => a - b);
    return s[Math.min(s.length - 1, Math.floor(q * s.length))];
  };

  // 바탕보다 어두운(또는 어두운 바탕의 밝은) 가는 획만 남긴다. 말풍선이나 기존 형광펜 같은 넓은 면은 사라진다.
  function strokes(rgba, w, h) {
    const L = new Uint8Array(w * h);
    for (let i = 0, p = 0; i < L.length; i++, p += 4) L[i] = (rgba[p] * 77 + rgba[p + 1] * 151 + rgba[p + 2] * 28) >> 8;
    const k = Math.max(9, Math.round(Math.min(w, 1200) * 0.022)) | 1;
    const closed = square(square(L, w, h, k, 1), w, h, k, -1);
    const opened = square(square(L, w, h, k, -1), w, h, k, 1);
    const T = 48, tw = Math.ceil(w / T), th = Math.ceil(h / T), dark = new Uint8Array(tw * th);
    for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) {
      const hist = new Uint32Array(256);
      let n = 0;
      for (let y = Math.max(0, ty * T - 16); y < Math.min(h, ty * T + T + 16); y += 2)
        for (let x = Math.max(0, tx * T - 16); x < Math.min(w, tx * T + T + 16); x += 2) { hist[L[y * w + x]]++; n++; }
      const at = q => { let s = 0; for (let v = 0; v < 256; v++) if ((s += hist[v]) > q * n) return v; return 255; };
      const mid = at(0.5);
      dark[ty * tw + tx] = at(0.96) - mid > mid - at(0.04) && mid < 150 ? 1 : 0;
    }
    const hat = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      hat[i] = dark[((y / T) | 0) * tw + ((x / T) | 0)] ? L[i] - opened[i] : closed[i] - L[i];
    }
    return { hat, isDark: (x, y) => dark[((Math.min(h - 1, y) / T) | 0) * tw + ((Math.min(w - 1, x) / T) | 0)] === 1 };
  }

  // 이어진 덩어리로 나눈다.
  function components(mask, w, h) {
    const label = new Int32Array(w * h), stack = new Int32Array(w * h), list = [];
    for (let s = 0; s < mask.length; s++) {
      if (!mask[s] || label[s]) continue;
      const id = list.length + 1;
      let top = 0, x0 = w, x1 = 0, y0 = h, y1 = 0, area = 0;
      stack[top++] = s; label[s] = id;
      while (top) {
        const i = stack[--top], x = i % w, y = (i / w) | 0;
        area++;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const j = ny * w + nx;
          if (mask[j] && !label[j]) { label[j] = id; stack[top++] = j; }
        }
      }
      list.push({ x0, x1: x1 + 1, y0, y1: y1 + 1, w: x1 + 1 - x0, h: y1 + 1 - y0, area });
    }
    return { label, list };
  }

  // 한 덩어리 문단을 가로줄로 가른다.
  function bands(proj, em) {
    let runs = [];
    for (let y = 0, s = -1; y <= proj.length; y++) {
      const on = y < proj.length && proj[y] > 0;
      if (on && s < 0) s = y;
      if (!on && s >= 0) { runs.push([s, y]); s = -1; }
    }
    // 받침이나 쉼표처럼 떨어진 얇은 조각은 가까운 줄에 붙인다.
    for (let i = 0; i < runs.length && runs.length > 1; i++) {
      const [a, b] = runs[i];
      if (b - a >= em * 0.5) continue;
      const up = i ? a - runs[i - 1][1] : 1e9, down = i < runs.length - 1 ? runs[i + 1][0] - b : 1e9;
      if (Math.min(up, down) > em * 0.35) continue;
      if (up <= down) { runs[i - 1][1] = b; } else { runs[i + 1][0] = a; }
      runs.splice(i, 1); i = Math.max(-1, i - 2);
    }
    // 붙어 버린 두 줄은 잉크가 가장 적은 곳에서 가른다.
    const out = [];
    const cut = ([a, b]) => {
      if (b - a < em * 1.75) { out.push([a, b]); return; }
      let best = -1, low = Infinity;
      for (let y = Math.round(a + em * 0.7); y <= b - em * 0.7; y++) if (proj[y] < low) { low = proj[y]; best = y; }
      let p = 0, q = 0;
      for (let y = a; y < best; y++) p = Math.max(p, proj[y]);
      for (let y = best; y < b; y++) q = Math.max(q, proj[y]);
      if (best < 0 || low > 0.3 * Math.min(p, q)) { out.push([a, b]); return; }
      cut([a, best]); cut([best, b]);
    };
    runs.forEach(cut);
    return out;
  }

  // 세로 틈을 보고 글자 칸을 정한다. '시'처럼 자모 사이가 벌어진 글자는 한 칸으로 묶는다.
  function cells({ col, hi, lo, em }) {
    const seg = [];
    for (let x = 0, s = -1; x <= col.length; x++) {
      const on = x < col.length && col[x] > 0;
      if (on && s < 0) s = x;
      if (!on && s >= 0) { seg.push([s, x]); s = -1; }
    }
    // 틈 없이 붙은 글자들은 잉크가 옅은 곳을 임시 틈으로 둔다.
    const parts = [];
    for (const [a, b] of seg) {
      let from = a;
      while (b - from > em * 1.25) {
        let best = -1, score = Infinity;
        for (let x = Math.round(from + em * 0.45); x < Math.min(b - em * 0.3, from + em * 1.25); x++) {
          const s = col[x] + Math.abs(x - from - em * 0.92) / em * 2;
          if (s < score) { score = s; best = x; }
        }
        if (best < 0) break;
        parts.push([from, best]); from = best;
      }
      parts.push([from, b]);
    }
    // 글자끼리 살짝 닿은 곳(획 하나만 지나가는 열)은 '약한 틈'으로 표시해 두고, 말이 될 때만 가른다.
    const pieces = [], weak = [];
    for (const [a, b] of parts) {
      let from = a, first = true;
      const push = to => { pieces.push([from, to]); weak.push(!first); first = false; from = to; };
      if (b - a > em * 0.7) for (let x = a + 2, s = -1; x <= b - 2; x++) {
        const thin = x < b - 2 && col[x] <= Math.max(2, em * 0.13);
        if (thin && s < 0) s = x;
        if (!thin && s >= 0) {
          let best = s;
          for (let y = s; y < x; y++) if (col[y] < col[best] || (col[y] === col[best] && Math.abs(y - (s + x) / 2) < Math.abs(best - (s + x) / 2))) best = y;
          if (best - from > 1) push(best);
          s = -1;
        }
      }
      push(b);
    }
    // 위아래 범위와 폭으로 문장부호(m), 초성(o), 세로 모음(v), 온전한 글자(w)를 구분한다.
    const kind = (a, b) => {
      let t = Infinity, u = -Infinity;
      for (let x = a; x < b; x++) if (col[x]) { t = Math.min(t, hi[x]); u = Math.max(u, lo[x]); }
      if (t > 0.14 || u < 0.02 || u - t < 0.2) return 'm';
      if (u - t > 0.82 && b - a < em * 0.5) return 'v';
      return u < 0.37 ? 'o' : 'w';
    };
    const n = pieces.length, cost = new Array(n + 1).fill(Infinity), prev = new Array(n + 1).fill(0);
    cost[0] = 0;
    for (let i = 1; i <= n; i++) {
      let name = '', right = i;
      for (let j = i - 1; j >= 0; j--) {
        const width = pieces[i - 1][1] - pieces[j][0];
        if (i - j > 1 && (width > em * 1.17 || pieces[j + 1][0] - pieces[j][1] > em * 0.27)) break;
        const now = kind(pieces[j][0], pieces[right - 1][1]) + name;
        const thin = i - right === 0 ? 0 : pieces[i - 1][1] - pieces[i - 1][0];
        const c = cost[j] + 0.1 + (weak[j] ? 0.16 : 0) + (
          now === 'o' ? 0.35 : now.length === 1 ? 0 :
          /^o{1,2}v{1,2}$/.test(now) ? 0 :                 // 마, 게, 까
          /^m+$/.test(now) ? 0.02 :                        // 따옴표 두 획, 말줄임표
          now === 'wv' && thin < em * 0.2 && width > em * 0.76 && pieces[right - 1][1] - pieces[j][0] < em * 0.8 ? 0.03 : // 세, 제, 메
          now.includes('m') ? 3 : 0.6);
        if (c < cost[i]) { cost[i] = c; prev[i] = j; }
        if (!weak[j]) { name = now; right = j; }
      }
    }
    const out = [];
    for (let i = n; i > 0; i = prev[i]) out.unshift([pieces[prev[i]][0], pieces[i - 1][1]]);
    const gaps = out.slice(1).map((c, i) => c[0] - out[i][1]);
    // 글자 사이와 낱말 사이는 틈 크기가 둘로 갈린다. 그 사이 가장 크게 벌어진 곳을 기준으로 삼는다.
    let space = Math.max(em * 0.22, Math.min(em * 0.6, quantile(gaps, 0.4) * 1.5)), jump = Math.max(em * 0.055, 1.5);
    const sorted = [...gaps].sort((a, b) => a - b);
    for (let i = 1; i < sorted.length; i++) {
      const mid = (sorted[i] + sorted[i - 1]) / 2;
      if (mid > quantile(gaps, 0.5) && mid > em * 0.17 && mid < em * 0.42 && sorted[i] - sorted[i - 1] > jump) { jump = sorted[i] - sorted[i - 1]; space = mid; }
    }
    return out.map((c, i) => [c[0], c[1], i === 0 || gaps[i - 1] > space ? 1 : 0]);
  }

  function detectText(rgba, w, h) {
    const { hat, isDark } = strokes(rgba, w, h);
    const mask = new Uint8Array(w * h);
    for (let i = 0; i < mask.length; i++) mask[i] = hat[i] > 30 ? 1 : 0;
    const { label, list } = components(mask, w, h);
    const solid = list.filter(c => c.h >= 7 && c.h <= 140 && c.w <= c.h * 6 && c.area > 12);
    if (!solid.length) return { em: 0, lines: [] };
    const em0 = Math.max(9, quantile(solid.map(c => c.h), 0.75) * 1.12);
    const keep = list.map(c =>
      c.area >= 3 && c.h <= Math.max(140, em0 * 4) &&
      !(c.w > em0 * 1.3 && c.h < em0 * 0.32) &&      // 가로 구분선, 밑줄, 물결줄
      !(c.h > em0 * 2.2 && c.w < em0 * 0.3) &&       // 세로 구분선
      !(c.w > em0 * 6 && c.h > em0 * 2.2 && c.area < c.w * c.h * 0.12)); // 테두리 상자
    for (let i = 0; i < mask.length; i++) if (mask[i] && !keep[label[i] - 1]) mask[i] = 0;

    // 가까운 글자끼리 번지게 해서 문단으로 묶는다. 1/4 크기에서 한다.
    const q = 4, sw = Math.ceil(w / q), sh = Math.ceil(h / q), small = new Uint8Array(sw * sh);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (mask[y * w + x]) small[((y / q) | 0) * sw + ((x / q) | 0)] = 1;
    const kx = Math.max(3, Math.round(em0 * 1.7 / q)) | 1, ky = Math.max(3, Math.round(em0 * 0.5 / q)) | 1;
    const fat = slide(slide(small, sw, sh, kx, 1, false), sw, sh, ky, 1, true);
    const blocks = components(fat, sw, sh);

    const lines = [];
    blocks.list.forEach((b, bi) => {
      const X0 = b.x0 * q, X1 = Math.min(w, b.x1 * q), Y0 = b.y0 * q, Y1 = Math.min(h, b.y1 * q);
      const mine = (x, y) => mask[y * w + x] && blocks.label[((y / q) | 0) * sw + ((x / q) | 0)] === bi + 1;
      const proj = new Uint32Array(Y1 - Y0);
      for (let y = Y0; y < Y1; y++) for (let x = X0; x < X1; x++) if (mine(x, y)) proj[y - Y0]++;
      for (const [a, z] of bands(proj, em0)) {
        const top = Y0 + a, bottom = Y0 + z;
        if (bottom - top < em0 * 0.3) continue;
        // 이 줄의 가장 진한 획을 기준으로 다시 걸러 글자 사이 번짐을 없앤다.
        const ink = [];
        for (let y = top; y < bottom; y++) for (let x = X0; x < X1; x++) if (mine(x, y)) ink.push(hat[y * w + x]);
        const limit = Math.max(30, quantile(ink.length > 6000 ? ink.filter((_, i) => i % 7 === 0) : ink, 0.9) * 0.36);
        const row = new Uint32Array(bottom - top), col = new Uint16Array(X1 - X0);
        const colTop = new Int32Array(col.length).fill(-1), colEnd = new Int32Array(col.length);
        for (let y = top; y < bottom; y++) for (let x = X0; x < X1; x++)
          if (mine(x, y) && hat[y * w + x] > limit) {
            row[y - top]++; col[x - X0]++; colEnd[x - X0] = y + 1;
            if (colTop[x - X0] < 0) colTop[x - X0] = y;
          }
        // 괄호나 쉼표에 휘둘리지 않게 잉크가 충분한 행만으로 글자 높이를 잰다.
        const peak = quantile([...row], 0.8) * 0.22;
        let t = 0, u = row.length;
        while (t < u && row[t] <= peak) t++;
        while (u > t && row[u - 1] <= peak) u--;
        const size = u - t;
        if (size < 6) continue;
        // 아주 넓게 떨어진 글자는 다른 단으로 본다.
        const start = [];
        for (let x = 0, last = -1e9; x < col.length; x++) if (col[x]) { if (x - last > em0 * 2.6) start.push([x, x]); last = x; start[start.length - 1][1] = x + 1; }
        for (const [p, r] of start) lines.push({ x0: X0 + p, x1: X0 + r, cy: top + (t + u) / 2, size, col: col.slice(p, r), top: colTop.slice(p, r), end: colEnd.slice(p, r) });
      }
    });
    if (!lines.length) return { em: 0, lines: [] };

    // 비슷한 크기의 줄은 같은 글자 크기로 맞춘다. 그래야 형광펜 두께가 줄마다 같다.
    for (const l of lines) {
      const near = lines.filter(o => Math.abs(o.size - l.size) < l.size * 0.22);
      l.em = quantile(near.map(o => o.size), 0.5) * 1.06;
    }
    for (const l of lines) {
      l.hi = Array.from(l.top, y => (y - l.cy) / l.em); l.lo = Array.from(l.end, y => (y - l.cy) / l.em);
    }
    // 위아래로 이어지는 줄을 한 문단으로 엮고 읽는 순서로 놓는다.
    lines.sort((a, b) => a.cy - b.cy);
    const group = lines.map((_, i) => i), find = i => { while (group[i] !== i) i = group[i]; return i; };
    lines.forEach((l, i) => {
      l.pitch = Infinity;
      for (let j = i + 1; j < lines.length; j++) {
        const o = lines[j], gap = o.cy - l.cy, over = Math.min(l.x1, o.x1) - Math.max(l.x0, o.x0);
        if (gap > l.em * 3.2) break;
        if (gap < l.em * 0.8 || over < Math.min(l.x1 - l.x0, o.x1 - o.x0) * 0.3) continue;
        group[find(j)] = find(i);
        l.below = gap; if (!o.above) o.above = gap;
        break;
      }
    });
    const first = {};
    lines.forEach((l, i) => { const g = find(i); l.block = g; first[g] = Math.min(first[g] ?? Infinity, l.cy * 4 + l.x0 * 0.001); });
    for (const l of lines) l.pitch = Math.min(l.above || Infinity, l.below || Infinity);
    // 영문만 있는 줄은 글자 높이가 달라 중심이 살짝 밀린다. 줄 간격이 일정한 문단은 고른 간격에 맞춘다.
    for (const g of Object.keys(first)) {
      const own = lines.filter(l => l.block === +g), step = quantile(own.slice(1).map((l, i) => l.cy - own[i].cy), 0.5);
      for (let i = 0; i < own.length;) {
        let j = i + 1;
        while (j < own.length && Math.abs(own[j].cy - own[j - 1].cy - step) < own[j].em * 0.22) j++;
        const run = own.slice(i, j);
        if (run.length > 2) {
          const pitch = (run[run.length - 1].cy - run[0].cy) / (run.length - 1);
          const base = quantile(run.map((l, k) => l.cy - k * step), 0.5), base2 = quantile(run.map((l, k) => l.cy - k * pitch), 0.5);
          const miss = (b, p) => run.reduce((s, l, k) => s + Math.abs(l.cy - b - k * p), 0);
          const [b, p] = miss(base, step) <= miss(base2, pitch) ? [base, step] : [base2, pitch];
          run.forEach((l, k) => { if (Math.abs(b + k * p - l.cy) < l.em * 0.2) l.cy = b + k * p; });
        }
        i = j;
      }
    }
    lines.sort((a, b) => first[a.block] - first[b.block] || a.block - b.block || a.cy - b.cy || a.x0 - b.x0);
    return {
      em: quantile(lines.map(l => l.em), 0.5),
      lines: lines.map(l => ({
        cy: l.cy, em: l.em, pitch: Number.isFinite(l.pitch) ? l.pitch : 0,
        dark: isDark(Math.round((l.x0 + l.x1) / 2), Math.round(l.cy)),
        cells: cells(l).map(([a, b, s]) => [a + l.x0, b + l.x0, s]),
      })).filter(l => l.cells.length),
    };
  }

  root.detectText = detectText;
  if (typeof module !== 'undefined') module.exports = detectText;
  if (typeof WorkerGlobalScope !== 'undefined' && root instanceof WorkerGlobalScope)
    root.onmessage = e => root.postMessage(detectText(new Uint8ClampedArray(e.data.buf), e.data.w, e.data.h));
})(typeof self !== 'undefined' ? self : globalThis);
