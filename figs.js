// figs.js — 논문 PDF에서 Figure·Table·수식(번호 붙은 식)을 잘라 이미지로 만든다. 브라우저 안에서만 동작하고 AI를 쓰지 않는다.
// Claude 스킬(paper-seminar-ppt)의 extract_figs.py·eqcrop.py와 같은 원리:
//   캡션 "Fig. N." / "Figure 4.5.1:" / "TABLE II"를 앵커로 삼아 Figure는 캡션 위쪽, Table은 아래쪽 영역을 자르고,
//   본문 문단 줄과 다른 캡션을 벽으로 삼아 멈춘다. 영역 안에서 잉크(흰색이 아닌 픽셀)가 있는 범위로 좁힌다.
//   수식은 단의 오른쪽 끝에 있는 "(N)"을 앵커로, 위아래 본문 줄 사이를 자른다.
// 브라우저: window.extractFigures(pdfjsLib, arrayBuffer, onProgress)  /  Node 시험: module.exports
(function (root) {
  // 번호 뒤 마침표·쌍점 다음은 공백이어야 캡션이다 (본문의 "Figure 4.5.1 (a) reveals…"는 제외)
  const FIG = /^(Fig\.|Figure)\s*((?:\d+\.)*\d+)\s*[.:](?=\s|$)/;
  const TAB = /^TABLE\s+([IVXLCDM]+|\d+)\b/i;
  const EQN = /^\((\d{1,3})\)$/;
  const SCALE = 3;                    // 216 dpi
  const INK = 235;                    // 이보다 어두운 픽셀을 잉크로 본다

  function roman(s) {
    if (/^\d+$/.test(s)) return +s;
    const v = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
    let t = 0, prev = 0;
    for (const ch of s.toUpperCase().split('').reverse()) { const x = v[ch] || 0; t += x < prev ? -x : x; prev = Math.max(prev, x); }
    return t;
  }

  // pdf.js 텍스트 조각 → 줄 (좌표는 위쪽 기준, 단위 pt)
  function toLines(items, H, W) {
    const segs = items.filter(it => it.str && it.str.trim()).map(it => {
      const [a, b, c, d, e, f] = it.transform;
      const h = Math.hypot(c, d) || Math.hypot(a, b) || 8;
      return { x0: e, x1: e + it.width, y0: H - f - h * 0.85, y1: H - f + h * 0.2, h, str: it.str };
    }).sort((p, q) => (p.y0 - q.y0) || (p.x0 - q.x0));
    const lines = [];
    for (const s of segs) {
      // 숨은 기호(V_BG 등 텍스트층에 없는 수식 글자)가 남기는 빈칸은 30pt까지 같은 줄로 잇는다. 단, 쪽 가운데(단 사이)를 건너 잇지 않는다.
      const startsCap = /^\s*(Fig\.|Figure|TABLE)\s*[\dIVX]/.test(s.str);   // 나란히 놓인 다른 캡션은 잇지 않는다
      const L = startsCap ? null : lines.find(l => Math.abs(l.y0 - s.y0) < Math.min(l.h, s.h) * 0.5 && s.x0 - l.x1 < 30 && s.x0 > l.x0 - 2 && !(l.x1 < W / 2 && s.x0 > W / 2 - 2 && s.x0 - l.x1 > 4));
      if (L) { L.x1 = Math.max(L.x1, s.x1); L.y0 = Math.min(L.y0, s.y0); L.y1 = Math.max(L.y1, s.y1); L.str += (s.x0 - L.lastX1 > 1.5 ? ' ' : '') + s.str; L.lastX1 = s.x1; L.segs.push(s); }
      else lines.push({ x0: s.x0, x1: s.x1, y0: s.y0, y1: s.y1, h: s.h, str: s.str, lastX1: s.x1, segs: [s] });
    }
    lines.forEach(l => { l.str = l.str.replace(/\s+/g, ' ').trim(); });
    // 같은 높이(1pt 안)의 조각은 왼쪽부터 읽도록 정렬한다
    return lines.sort((p, q) => (Math.round(p.y0) - Math.round(q.y0)) || (p.x0 - q.x0));
  }

  function titleEnd(text) {                       // 캡션 제목 문장이 끝나는 위치
    const m = text.match(FIG);
    if (!m) return text.length;
    for (let i = m[0].length; i < text.length; i++) {
      if (text[i] === '.') { const nxt = text.slice(i + 1, i + 3); if (/^\s*[A-Z(]/.test(nxt) || nxt.trim() === '') return i + 1; }
    }
    return text.length;
  }

  async function extractFigures(pdfjsLib, data, onProgress, makeCanvas, docOptions) {
    makeCanvas = makeCanvas || ((w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; });
    const doc = await pdfjsLib.getDocument({ data, isEvalSupported: false, ...(docOptions || {}) }).promise;
    const out = [];
    for (let p = 1; p <= doc.numPages; p++) {
      if (onProgress) onProgress(p, doc.numPages);
      const page = await doc.getPage(p);
      const vp1 = page.getViewport({ scale: 1 });
      const W = vp1.width, H = vp1.height;
      const lines = toLines((await page.getTextContent()).items, H, W);

      // ---- 쪽 배치: 단 수, 본문 줄 폭, 텍스트 여백 ----
      const longL = lines.filter(l => l.str.length > 40);
      const narrow = longL.filter(l => l.x1 - l.x0 < W * 0.55), wide = longL.filter(l => l.x1 - l.x0 >= W * 0.55);
      const twoCol = narrow.length >= wide.length;
      const ws = (twoCol ? narrow : wide).map(l => l.x1 - l.x0).sort((a, b) => a - b);
      const colW = ws.length ? ws[ws.length >> 1] : W * (twoCol ? 0.42 : 0.86);
      const edges = lines.filter(l => l.str.length > 5);
      const PL = edges.length ? Math.min(...edges.map(l => l.x0)) - 4 : W * 0.07;
      const PR = edges.length ? Math.max(...edges.map(l => l.x1)) + 4 : W * 0.93;
      const hs = longL.map(l => l.h).sort((a, b) => a - b);
      const bodyH = hs.length ? hs[hs.length >> 1] : 9;            // 본문 글자 크기 (그림 속 작은 글씨와 구분)
      // 머리글(쪽 번호·저널 이름)은 그림 영역에서 뺀다. 그림 속 작은 글씨는 머리글로 보지 않는다
      const head = lines.filter(l => l.y1 < H * 0.07 && (/(JOURNAL|TRANSACTIONS|LETTERS|ISSCC|SESSION|CONFERENCE|VOL\.|et al\.)/i.test(l.str) || /^\d{1,5}$/.test(l.str.trim())));
      const topLimit = head.length ? Math.max(...head.map(l => l.y1)) + 2 : 0;
      // 본문 줄: 길고, 본문 글자 크기이고, 단어가 5개 이상 (그림 속 OCR 잡음 줄 제외)
      const isBody = l => l.str.length >= 35 && (l.x1 - l.x0) > colW * 0.6 && l.h >= bodyH * 0.85 && (l.str.match(/[A-Za-z]{2,}/g) || []).length >= 5 && !FIG.test(l.str) && !TAB.test(l.str);
      const isProse = l => !EQN.test(l.str.trim()) && ((l.str.match(/\b[a-z]{2,}\b/g) || []).length >= 3 || /\b(as|by|that|where|follows|is|equation)\s*:?$/.test(l.str.trim()) || /\[\d+\]\s*[.:]?$/.test(l.str.trim()));

      // ---- 캡션 블록: 캡션 줄 + 바로 아래 이어지는 줄 ----
      const caps = [];
      lines.forEach((l, i) => {
        const kind = FIG.test(l.str) ? 'fig' : TAB.test(l.str) ? 'tab' : null;
        if (!kind) return;
        const blk = [l];
        for (let j = i + 1; j < lines.length && blk.length < 10; j++) {
          const n = lines[j], last = blk[blk.length - 1];
          if (n.y0 - last.y1 > last.h * 0.9) break;
          if (n.x1 < l.x0 + 2 || n.x0 > l.x1 - 2) continue;     // 다른 단 또는 옆에 나란히 놓인 캡션
          if (FIG.test(n.str) || TAB.test(n.str)) break;
          if (n.y0 < last.y0 + 1) continue;
          blk.push(n);
          if (kind === 'fig' && /\.\s*$/.test(n.str) && blk.map(b => b.str).join(' ').length >= titleEnd(blk.map(b => b.str).join(' '))) break;
          if (kind === 'tab' && blk.length >= 2) break;            // "TABLE II" + 제목 한 줄
        }
        caps.push({ kind, line: l, blk });
      });
      if (!caps.length && !lines.some(l => EQN.test(l.str))) continue;

      // ---- 쪽 렌더링 ----
      const vp = page.getViewport({ scale: SCALE });
      const cv = makeCanvas(Math.ceil(vp.width), Math.ceil(vp.height));
      const ctx = cv.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
      const img = ctx.getImageData(0, 0, cv.width, cv.height).data;
      const CW = cv.width;
      const ink = (x0, y0, x1, y1) => {                // pt 영역 안 잉크 범위 [x0,y0,x1,y1] 또는 null
        const X0 = Math.max(0, Math.floor(x0 * SCALE)), X1 = Math.min(cv.width - 1, Math.ceil(x1 * SCALE));
        const Y0 = Math.max(0, Math.floor(y0 * SCALE)), Y1 = Math.min(cv.height - 1, Math.ceil(y1 * SCALE));
        let a = Infinity, b = Infinity, c = -1, d = -1;
        for (let y = Y0; y <= Y1; y += 1) for (let x = X0; x <= X1; x += 1) {
          const k = (y * CW + x) * 4;
          if (img[k] < INK || img[k + 1] < INK || img[k + 2] < INK) { if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > d) d = y; }
        }
        return c < 0 ? null : [a / SCALE, b / SCALE, (c + 1) / SCALE, (d + 1) / SCALE];
      };
      const rowCover = (x0, x1, py) => {               // 픽셀 줄 py에서 [x0,x1] pt 구간 중 잉크가 있는 비율
        const X0 = Math.max(0, Math.floor(x0 * SCALE)), X1 = Math.min(cv.width - 1, Math.ceil(x1 * SCALE));
        let n = 0;
        for (let x = X0; x <= X1; x++) { const k = (py * CW + x) * 4; if (img[k] < INK || img[k + 1] < INK || img[k + 2] < INK) n++; }
        return n / Math.max(1, X1 - X0 + 1);
      };
      const crop = (x0, y0, x1, y1, masks) => {
        x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(W, x1); y1 = Math.min(H, y1);
        const w = Math.round((x1 - x0) * SCALE), h = Math.round((y1 - y0) * SCALE);
        if (w < 20 || h < 10) return null;
        const c2 = makeCanvas(w, h), g = c2.getContext('2d');
        g.drawImage(cv, Math.round(x0 * SCALE), Math.round(y0 * SCALE), w, h, 0, 0, w, h);
        g.fillStyle = '#fff';
        for (const m of masks || []) g.fillRect((m[0] - x0) * SCALE, (m[1] - y0) * SCALE, (m[2] - m[0]) * SCALE, (m[3] - m[1]) * SCALE);
        return { canvas: c2, w, h };
      };
      // 학회 그림 액자(회색 가는 테두리)가 잘린 그림·캡션 가장자리에 남으면 떼어 낸다.
      // 가장자리 12pt 안에서, 바깥은 비어 있고, 폭 5px 이하·회색(가장 어두운 점도 150 이상)·그림은 높이(폭) 거의 전부(95%), 캡션은 45% 넘게 이어진 선만 대상.
      const trimFrame = (im, need, dark = false) => {   // dark: 그림(Figure)만 — 검은 액자 선·머리 띠도 뗀다 (표 테두리는 건드리지 않음)           // need: 선이 덮어야 하는 비율 (그림 0.95, 캡션 0.45)
        if (!im) return im;
        const { canvas: c, w, h } = im;
        const d = c.getContext('2d').getImageData(0, 0, w, h).data;
        const isInk = (x, y) => { const k = (y * w + x) * 4; return d[k] < INK || d[k + 1] < INK || d[k + 2] < INK; };
        const lum = (x, y) => { const k = (y * w + x) * 4; return Math.min(d[k], d[k + 1], d[k + 2]); };
        let lo = [0, 0], hi = [h - 1, w - 1];           // 세로선은 [lo[0], hi[0]] 줄 안에서, 가로선은 [lo[1], hi[1]] 칸 안에서 센다
        const line = (vert, i) => {                     // [덮는 비율, 가장 어두운 값]
          const a = vert ? lo[0] : lo[1], b = vert ? hi[0] : hi[1]; let cnt = 0, mn = 255;
          for (let j = a; j <= b; j++) { const x = vert ? i : j, y = vert ? j : i; if (isInk(x, y)) { cnt++; mn = Math.min(mn, lum(x, y)); } }
          return [cnt / (b - a + 1), mn];
        };
        const edge = (vert, from, step) => {            // 떼어 낼 새 경계(그 줄부터 남김) 또는 from
          const n = vert ? w : h, lim = Math.min(n >> 2, 12 * SCALE);
          for (let k = 0; k < lim; k++) {
            const i = from + step * k, [cv, mn] = line(vert, i);
            if (cv < 0.02 || (dark && cv < 0.15 && k < lim - 1)) continue;   // 바깥 빈칸 (그림: 옆 칸 그림의 작은 조각도 바깥으로 봄)
            const lineOk = (c, m) => c >= need && (dark || m >= 150);
            if (!lineOk(cv, mn)) return from;           // 선이 아닌 잉크가 먼저 나오면 그대로
            const maxR = dark ? 8 * SCALE : 5;
            let r = 1; while (r <= maxR + 1) { const [c2, m2] = line(vert, i + step * r); if (!lineOk(c2, m2)) break; r++; }
            if (r > maxR) return from;                  // 넓은 면(배경 칸)은 선이 아니다
            if (line(vert, i + step * r)[0] >= 0.05) return from;   // 선 안쪽이 바로 내용이면(표 테두리의 흐린 가장자리 등) 액자가 아니다
            return i + step * r;
          }
          return from;
        };
        const rep = (vert, from, step) => { let a = from; for (let t = 0; t < 3; t++) { const b = edge(vert, a, step); if (b === a) break; a = b; } return a; };
        const edgeAt = (vert, from, step) => rep(vert, from, step);
        // 위아래를 먼저 떼고, 남은 줄 안에서 좌우를 본 뒤, 남은 칸 안에서 위아래를 한 번 더 본다
        let y0 = edgeAt(false, 0, 1), y1 = edgeAt(false, h - 1, -1);
        lo[0] = y0; hi[0] = y1;
        const x0 = edgeAt(true, 0, 1), x1 = edgeAt(true, w - 1, -1);
        lo[1] = x0; hi[1] = x1;
        y0 = edgeAt(false, y0, 1); y1 = edgeAt(false, y1, -1);
        if (x0 === 0 && x1 === w - 1 && y0 === 0 && y1 === h - 1) return im;
        const nw = x1 - x0 + 1, nh = y1 - y0 + 1;
        if (nw < w * 0.7 || nh < h * 0.7) return im;
        const c2 = makeCanvas(nw, nh);
        c2.getContext('2d').drawImage(c, x0, y0, nw, nh, 0, 0, nw, nh);
        return { ...im, canvas: c2, w: nw, h: nh };
      };
      const hOverlap = (l, x0, x1) => Math.min(l.x1, x1) - Math.max(l.x0, x0) > 15;

      // ---- Figure·Table ----
      const done = [];                                   // 이미 자른 표 영역: 그림이 위로 자랄 때 벽이 된다
      caps.sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'tab' ? -1 : 1));
      for (const cap of caps) {
        const L = cap.line;
        const straddle = twoCol && L.x0 < W / 2 - 8 && L.x1 > W / 2 + 8;
        let cx0, cx1;
        if (!twoCol || straddle) { cx0 = PL; cx1 = PR; }
        else if ((L.x0 + L.x1) / 2 < W / 2) { cx0 = PL; cx1 = W / 2; } else { cx0 = W / 2; cx1 = PR; }
        // 같은 줄에 다른 캡션이 나란히 있으면(학회 digest의 2열 그림) 그 사이에서 나눈다
        let splitR = null, splitL = null;
        for (const o of caps) {
          if (o === cap) continue;
          const ol = o.line;
          const side = (o.blk || [ol]).some(b => (cap.blk || [L]).some(a => Math.min(b.y1, a.y1) - Math.max(b.y0, a.y0) > 2));
          if (!side) continue;
          const oX0 = Math.min(...(o.blk || [ol]).map(b => b.x0)), oX1 = Math.max(...(o.blk || [ol]).map(b => b.x1));
          const myX0 = Math.min(...(cap.blk || [L]).map(b => b.x0)), myX1 = Math.max(...(cap.blk || [L]).map(b => b.x1));
          // 경계는 옆 캡션 바로 앞까지 넓게 잡는다: 칸 사이의 액자 선은 trimFrame이 떼고, 캡션보다 앞으로 나온 식(그림 2의 V_B')도 살린다
          // (2단 쪽에서는 쪽 가운데를 8pt까지 넘을 수 있게)
          if (oX0 >= myX1 - 2) { cx1 = Math.min(oX0 - 2, Math.max(cx1, W / 2 + 8)); splitR = oX0; }
          else if (oX1 <= myX0 + 2) { cx0 = Math.max(oX1 + 2, Math.min(cx0, W / 2 - 8)); splitL = myX0; }
        }
        for (const l of lines) {                         // 숨은 기호 때문에 따로 잡힌 같은 줄 조각도 캡션에 넣는다
          if (cap.blk.includes(l) || l.x0 < cx0 - 2 || l.x1 > cx1 + 2) continue;
          if (cap.blk.some(b => Math.min(b.y1, l.y1) - Math.max(b.y0, l.y0) > Math.min(b.h, l.h) * 0.5)) cap.blk.push(l);
        }
        const capTop = Math.min(...cap.blk.map(b => b.y0)), capBot = Math.max(...cap.blk.map(b => b.y1));
        const capX0 = Math.min(...cap.blk.map(b => b.x0)), capX1 = Math.max(...cap.blk.map(b => b.x1));
        const walls = lines.filter(l => hOverlap(l, cx0, cx1) && !cap.blk.includes(l) && (isBody(l) || FIG.test(l.str) || TAB.test(l.str)))
          .concat(done.filter(d => hOverlap(d, cx0, cx1)));
        const otherCaps = caps.filter(c => c !== cap).flatMap(c => c.blk);
        let y0, y1;
        if (cap.kind === 'fig') {
          const above = walls.concat(otherCaps.filter(b => hOverlap(b, cx0, cx1))).filter(l => l.y1 <= capTop + 1);
          y0 = Math.max(topLimit, above.length ? Math.max(...above.map(l => l.y1)) + 2.5 : 0);   // 윗줄 글자의 아래 꼬리까지 피한다
          y1 = capTop - 0.5;
        } else {
          const below = walls.concat(otherCaps.filter(b => hOverlap(b, cx0, cx1))).filter(l => l.y0 >= capBot - 1);
          y0 = capBot + 0.5;
          y1 = below.length ? Math.min(...below.map(l => l.y0)) - 1 : H;
          // 표는 글자로 된 칸이 이어지는 데까지만 (줄 사이 14pt 넘게 비면 표가 끝났다고 본다)
          const cells = lines.filter(l => hOverlap(l, cx0, cx1) && l.y0 >= capBot - 1 && l.y1 <= y1 + 1 && !cap.blk.includes(l))
            .sort((a, b) => a.y0 - b.y0);
          if (cells.length && cells[0].y0 - capBot < 30) {
            let last = cells[0].y1;
            for (const c of cells.slice(1)) { if (c.y0 - last > 14) break; last = Math.max(last, c.y1); }
            y1 = Math.min(y1, last + 6);
          }
        }
        // 나란히 놓인 그림 사이: 잉크가 없는 세로 틈을 찾아 그 자리에서 자른다
        const yA = cap.kind === 'fig' ? y0 : capTop, yB = cap.kind === 'fig' ? capBot : y1;
        if (splitR) for (let x = splitR - 1; x > splitR - 25; x -= 0.5) if (!ink(x, yA, x + 0.5, yB)) { cx1 = x; break; }
        if (splitL) for (let x = splitL - 1; x < splitL + 15; x += 0.5) if (!ink(x - 0.5, yA, x, yB)) { cx0 = x; break; }
        const body = ink(cx0, y0, cx1, y1);
        if (!body || body[3] - body[1] < 12) continue;
        // 본문 줄을 벽으로 막았지만 그 사이 큰 빈칸 너머의 다른 내용은 버린다 (세로 28pt 이상 빈칸)
        let [bx0, by0, bx1, by1] = body;
        const rows = [];
        for (let y = by0; y < by1; y += 2) rows.push(!!ink(bx0, y, bx1, y + 2));
        if (cap.kind === 'fig') {               // 캡션 쪽에서부터 위로 이어진 덩어리만
          let gap = 0, top = by1;
          for (let i = rows.length - 1; i >= 0; i--) { if (rows[i]) { gap = 0; top = by0 + i * 2; } else if ((gap += 2) > 28) break; }
          by0 = top;
        } else {
          let gap = 0, bot = by0;
          for (let i = 0; i < rows.length; i++) { if (rows[i]) { gap = 0; bot = by0 + i * 2 + 2; } else if ((gap += 2) > 7) break; }   // 표는 촘촘하다: 7pt 넘는 빈칸에서 끊는다
          by1 = bot;
        }
        const tight = ink(cx0, by0, cx1, by1) || [bx0, by0, bx1, by1];
        let X0 = Math.min(tight[0], capX0) - 4, X1 = Math.max(tight[2], capX1) + 4;
        if (splitR) X1 = Math.min(X1, cx1);
        if (splitL) X0 = Math.max(X0, cx0);
        const Y0 = Math.max(y0 - (cap.kind === 'fig' ? 0 : 6), Math.min(tight[1], capTop) - 4), Y1 = Math.max(tight[3], capBot) + 3;
        // Figure 캡션은 제목 문장까지만 남기고 뒤 문장은 흰색으로 가린다
        const masks = [];
        cap.blk.sort((a, b) => (Math.round(a.y0) - Math.round(b.y0)) || (a.x0 - b.x0));
        let capText = cap.blk.map(b => b.str).join(' ');
        let keepBot = capBot;                    // 가린 뒤 문장을 뺀 캡션의 아래 끝
        if (cap.kind === 'fig') {
          const cut = titleEnd(capText);
          if (cut < capText.length - 1) {
            let acc = 0;
            for (const b of cap.blk) {
              const end = acc + b.str.length;
              if (cut <= end) {
                const frac = Math.max(0, Math.min(1, (cut - acc) / Math.max(1, b.str.length)));
                const cx = b.x0 + (b.x1 - b.x0) * frac + 1;
                masks.push([cx, b.y0 - 1, X1 + 1, b.y1 + 1]);
                keepBot = b.y1;
                cap.blk.filter(o => o.y0 > b.y1 - 1).forEach(o => masks.push([X0 - 1, o.y0 - 1, X1 + 1, o.y1 + 1]));
                break;
              }
              acc = end + 1;
            }
            capText = capText.slice(0, cut);
          }
        }
        const im = crop(X0, Y0, X1, Y1, masks);
        if (!im) continue;
        // 캡션을 뺀 그림만 (슬라이드에서는 그림을 크게 넣고 캡션은 글자로 따로 단다)
        let ax0 = tight[0] - 4, ax1 = tight[2] + 4;
        if (splitR) ax1 = Math.min(ax1, cx1);
        if (splitL) ax0 = Math.max(ax0, cx0);
        // 그림 맨 위의 머리 줄·잘린 앞 글줄은 떼어 낸다 (학회 그림 액자 위로 앞 캡션 끝이 걸려 나오는 경우 등)
        // 1) 맨 위 띠: 폭의 80% 넘게 걸치거나 원문 글줄과 겹치는 5pt 이하 띠 다음에 1.5pt 넘는 빈칸 → 그 아래부터
        let artTop = tight[1];
        for (let rep = 0; rep < 2; rep++) {
          let y = artTop, band = 0;
          while (y < tight[3] && ink(ax0, y, ax1, y + 0.5)) { y += 0.5; band += 0.5; }
          const bb = ink(ax0, artTop, ax1, artTop + band);
          const isText = bb && lines.some(l => l.y1 > artTop - 1 && l.y0 < artTop + band + 1 && Math.min(l.x1, ax1) - Math.max(l.x0, ax0) > 5);
          if (!bb || band > 5 || ((bb[2] - bb[0]) < (ax1 - ax0) * 0.8 && !isText)) break;
          let g = 0;
          while (y < tight[3] && !ink(ax0, y, ax1, y + 0.5)) { y += 0.5; g += 0.5; }
          if (g < 1.5 || y >= tight[3]) break;
          artTop = y;
        }
        // 2) 맨 위 8pt 안에 폭 전체(90%↑)를 가로지르는 선이 있고, 그 위 줄들이 거의 비어 있으면(10% 미만, 또는 같은 가로선) 그 선부터
        {
          const p0 = Math.floor(artTop * SCALE), p1 = Math.min(Math.floor((artTop + 8) * SCALE), Math.floor(tight[3] * SCALE) - 1);
          let rule = -1;
          for (let py = p0; py <= p1; py++) if (rowCover(ax0, ax1, py) >= 0.9) { if (rule < 0 || py > rule + 1) rule = py; } else if (rule >= 0 && py === rule + 1) { /* 선 끝 */ }
          // rule: 마지막 가로선 띠의 시작 줄
          if (rule > p0) {
            let start = rule; while (start - 1 > p0 && rowCover(ax0, ax1, start - 1) >= 0.9) start--;
            let clean = true;
            for (let py = p0; py < start; py++) { const c = rowCover(ax0, ax1, py); if (c >= 0.1 && c < 0.9) { clean = false; break; } }
            if (clean) artTop = start / SCALE + 4;              // crop()에서 4pt 위로 여유를 두므로 보정
          }
        }
        const artBot = cap.kind === 'fig' ? Math.min(tight[3] + 3, capTop - 1) : tight[3] + 3;
        const artMask = otherCaps.filter(b => b.x1 > ax0 && b.x0 < ax1 && b.y1 > artTop - 4 && b.y0 < artBot).map(b => [b.x0 - 1, b.y0 - 1, b.x1 + 1, b.y1 + 1]);
        const art = trimFrame(crop(ax0, artTop - 4, ax1, artBot, artMask), 0.95, cap.kind === 'fig');
        // 캡션만 따로 (원문 모양 그대로: μ·√·아래첨자 유지). pt = 캡션 글자 크기 → 슬라이드에서 크기를 맞추는 기준
        const capIm = trimFrame(crop(capX0 - 2, capTop - 1.5, capX1 + 2, keepBot + 1.5, masks), 0.45);
        const capPt = cap.blk.map(b => b.h).sort((a, b) => a - b)[Math.floor(cap.blk.length / 2)] || 8;
        if (capIm) capIm.pt = capPt;
        if (cap.kind === 'tab') done.push({ x0: X0, x1: X1, y0: Y0, y1: Y1 });
        const num = cap.kind === 'fig' ? +L.str.match(FIG)[2].split('.').pop() : roman(L.str.match(TAB)[1]);
        out.push({ kind: cap.kind, num, page: p, caption: capText.trim(), ...im, art, cap: capIm });
      }

      // ---- 수식: 단 오른쪽 끝의 "(N)" ----
      const eqs = [];
      for (const l of lines) for (const s of l.segs) {
        const m = s.str.trim().match(EQN);
        if (!m) continue;
        const inLeft = twoCol && s.x1 < W / 2 + 5;
        const colR = twoCol ? (inLeft ? Math.max(...lines.filter(q => isBody(q) && q.x1 < W / 2 + 5).map(q => q.x1), W / 2 - 10) : PR - 4) : PR - 4;
        if (s.x1 < colR - 25) continue;                                  // 문장 속 "(3)" 인용은 제외
        const lineHasText = l.str.replace(/\(\d+\)\s*$/, '').trim().length > 40 && isBody(l);
        if (lineHasText) continue;
        eqs.push({ n: +m[1], s, left: inLeft });
      }
      const used = new Set();
      for (const e of eqs) {
        if (used.has(e)) continue;
        const cx0 = twoCol ? (e.left ? PL : W / 2) : PL, cx1 = twoCol ? (e.left ? W / 2 : PR) : PR;
        // 벽: 본문 줄과 산문 줄("where ... is", "can be expressed as" 등 단어 3개 이상)
        const walls = lines.filter(l => hOverlap(l, cx0, cx1) && (isBody(l) || isProse(l)) && !l.segs.includes(e.s));
        const up = walls.filter(l => l.y1 <= e.s.y0 + 1), dn = walls.filter(l => l.y0 >= e.s.y1 - 1);
        let y0 = Math.max(topLimit, up.length ? Math.max(...up.map(l => l.y1)) + 0.5 : 0);
        let y1 = dn.length ? Math.min(...dn.map(l => l.y0)) - 0.5 : H;
        // 식 번호 줄에서 위아래로 이어진 잉크만 (빈칸 8pt 이상이면 끊는다)
        const mid = (e.s.y0 + e.s.y1) / 2;
        let a = mid, b = mid, gap = 0;
        for (let y = mid; y > y0; y -= 1) { if (ink(cx0, y - 1, cx1, y)) { gap = 0; a = y - 1; } else if (++gap > 8) break; }
        gap = 0;
        for (let y = mid; y < y1; y += 1) { if (ink(cx0, y, cx1, y + 1)) { gap = 0; b = y + 1; } else if (++gap > 8) break; }
        y0 = Math.max(y0, a); y1 = Math.min(y1, b);
        const group = eqs.filter(o => o.left === e.left && o.s.y0 >= y0 - 2 && o.s.y1 <= y1 + 2);
        if (!group.includes(e)) group.push(e);
        group.forEach(o => used.add(o));
        const box = ink(cx0, y0, cx1, y1);
        if (!box || box[3] - box[1] > 200) continue;                      // 너무 크면 수식 블록이 아니다
        const im = crop(box[0] - 3, Math.max(box[1] - 3, y0), box[2] + 3, Math.min(box[3] + 3, y1));
        if (!im) continue;
        const nums = group.map(o => o.n).sort((a, b) => a - b);
        out.push({ kind: 'eq', num: nums[0], nums, page: p, caption: `(${nums.join('), (')})`, ...im });
      }
      page.cleanup();
    }
    // 같은 번호가 여러 번 나오면(본문 인용을 잘못 잡은 경우) 첫 번째만 남긴다
    const seen = new Set();
    return out.filter(f => { const k = f.kind + f.num; if (seen.has(k)) return false; seen.add(k); return true; })
      .sort((a, b) => (a.kind > b.kind ? 1 : a.kind < b.kind ? -1 : a.num - b.num));
  }

  const api = { extractFigures, toLines };
  if (typeof module !== 'undefined') module.exports = api; else Object.assign(root, api);
})(typeof window !== 'undefined' ? window : globalThis);
