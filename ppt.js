// ppt.js — 슬라이드 계획(JSON) + 잘라 둔 그림 → PPTX.
// 좌표·글자 크기는 Claude 스킬로 만든 세미나 PPT(JSSC11_BGR_Seminar.pptx)에서 읽은 값을 그대로 쓴다.
// 브라우저에서는 window.buildPptx, Node 시험에서는 module.exports로 쓴다.
(function (root) {
  const F = 'Arial', K = '000000';
  const SECTIONS = ['Key Concept', 'Motivation', 'Implementation', 'Results'];

  // AI가 키워드에 LaTeX 명령을 섞어 보내도 화면에는 기호로 보이게 바꾼다 (\mu A → μA, \pm → ±)
  const TEX = { mu: 'μ', pm: '±', mp: '∓', Omega: 'Ω', omega: 'ω', approx: '≈', sim: '~', beta: 'β', alpha: 'α', eta: 'η',
    Delta: 'Δ', delta: 'δ', sigma: 'σ', Sigma: 'Σ', gamma: 'γ', tau: 'τ', theta: 'θ', lambda: 'λ', pi: 'π', phi: 'φ',
    epsilon: 'ε', varepsilon: 'ε', rho: 'ρ', kappa: 'κ', rightarrow: '→', to: '→', Rightarrow: '⇒', leftarrow: '←',
    le: '≤', leq: '≤', ge: '≥', geq: '≥', ll: '≪', gg: '≫', neq: '≠', ne: '≠', times: '×', cdot: '·', circ: '°',
    degree: '°', infty: '∞', propto: '∝', partial: '∂', log: 'log', ln: 'ln', exp: 'exp', sqrt: '√', '%': '%', '#': '#', '&': '&', ',': ' ', ' ': ' ' };
  function tex2uni(t) {
    return String(t)
      .replace(/\\text\{([^}]*)\}|\\mathrm\{([^}]*)\}/g, (m, a, b) => a || b)
      .replace(/\\sqrt\{([^}]*)\}/g, '√$1')
      .replace(/\^\s*\{?\\circ\}?/g, '°')
      .replace(/\\([A-Za-z]+|[%#&, ])( ?)/g, (m, k, sp) => TEX[k] === undefined ? m : TEX[k] + (/[α-ωΑ-Ωμ]/.test(TEX[k]) ? '' : sp))   // \Delta V → ΔV
      .replace(/([α-ωΑ-Ωμ])(?=[A-Za-z]{4,})/g, '$1 ')   // "3\sigma inaccuracy" 처럼 뒤가 단어면 띄어 쓴다
      .replace(/([_^])([A-Za-z0-9])(?![\w{])/g, '$1{$2}')       // log_2 → log_{2}
      .replace(/\$/g, '')
      .replace(/([μ°Ω])\s+(?=[A-Za-zΩ])/g, '$1')        // "μ V" → "μV", "° C" → "°C"
      .replace(/(\d)\s*°\s*C/g, '$1 °C')
      .replace(/\s{2,}/g, ' ');
  }
  function runs(t, first, rest) {               // V_{BE} -> 아래첨자, mm^{2} -> 윗첨자
    t = tex2uni(t);
    const out = [], re = /([_^])\{([^}]*)\}/g;
    let last = 0, m;
    const mk = (txt, extra) => ({ text: txt, options: Object.assign({}, rest, extra || {}) });
    while ((m = re.exec(t)) !== null) {
      if (m.index > last) out.push(mk(t.slice(last, m.index)));
      out.push(mk(m[2], m[1] === '_' ? { subscript: true } : { superscript: true }));
      last = re.lastIndex;
    }
    if (last < t.length) out.push(mk(t.slice(last)));
    if (!out.length) out.push(mk(' '));
    out[0].options = Object.assign({}, out[0].options, first);
    return out;
  }
  // "소제목" = 굵게, "- 항목" = 불릿
  function keys(s, items, x, y, w, h, sz) {
    const all = [];
    items.forEach((t, i) => {
      const sub = t.startsWith('- ');
      const r = runs(t.replace(/^- /, ''), { bullet: sub ? { indent: 16 } : false, indentLevel: sub ? 1 : 0 }, { bold: !sub });
      r[r.length - 1].options.breakLine = (i !== items.length - 1);
      all.push(...r);
    });
    s.addText(all, { x, y, w, h, fontFace: F, fontSize: sz, color: K, valign: 'top', isTextBox: true, margin: 0, paraSpaceAfter: 5, lineSpacing: Math.round(sz * 1.35) });
  }
  // 키워드 글 높이 계산 (in): 실제 Arial 글자 폭으로 단어 단위 줄바꿈을 흉내 낸다. 줄 간격 1.35em, 문단 뒤 5pt
  let measureCtx = null;
  function measure(text, sz, bold) {
    try {
      if (!measureCtx) {
        const c = root.__makeCanvas ? root.__makeCanvas(10, 10) : document.createElement('canvas');
        measureCtx = c.getContext('2d');
      }
      measureCtx.font = `${bold ? 'bold ' : ''}${sz}px Arial, "Liberation Sans", Helvetica, sans-serif`;
      return measureCtx.measureText(text).width;              // px = pt (글꼴 크기를 pt 값 그대로 썼으므로)
    } catch (_) { return text.length * sz * 0.5; }
  }
  function textHeight(items, w, sz) {
    const plain = t => tex2uni(t).replace(/[_^]\{([^}]*)\}/g, '$1');
    let pt = 0;
    for (const t of items) {
      const sub = t.startsWith('- ');
      const width = w * 72 - (sub ? 34 : 0);
      let lines = 1, cur = '';
      for (const word of plain(t.replace(/^- /, '')).split(/\s+/)) {
        const next = cur ? cur + ' ' + word : word;
        if (cur && measure(next, sz, !sub) > width) { lines++; cur = word; } else cur = next;
      }
      pt += lines * sz * 1.35 + 5;
    }
    return pt / 72 + 0.1;                                       // 렌더러 차이 여유
  }
  // 상자에 들어갈 가장 큰 글자 크기
  function kwSize(items, w, h, sizes) {
    for (const sz of sizes) if (textHeight(items, w, sz) <= h) return sz;
    return sizes[sizes.length - 1];
  }

  // 박스 안에 가로세로비를 지켜 가운데 배치
  function fit(s, im, bx, by, bw, bh) {
    const r = im.w / im.h;
    let w = bw, h = bw / r;
    if (h > bh) { h = bh; w = bh * r; }
    s.addImage({ data: im.data, x: bx + (bw - w) / 2, y: by + (bh - h) / 2, w, h });
  }

  // 식 이미지: 원문 글자 크기의 약 1.8배(키워드 글자와 비슷한 크기)로 맞춰 위에서부터 쌓는다. 칸보다 크면 함께 줄인다. 쓴 높이(in)를 돌려준다.
  const EQ_IN_PER_PX = 1.8 / (3 * 72);            // figs.js는 PDF를 3배로 그린다
  function eqSizes(eqs, w, maxH) {
    let sz = eqs.map(e => { let ew = e.w * EQ_IN_PER_PX, eh = e.h * EQ_IN_PER_PX; if (ew > w) { eh *= w / ew; ew = w; } return [ew, eh]; });
    const gap = 0.12, tot = sz.reduce((a, b) => a + b[1], 0) + gap * (sz.length - 1);
    if (tot > maxH) { const k = (maxH - gap * (sz.length - 1)) / (tot - gap * (sz.length - 1)); sz = sz.map(([a, b]) => [a * k, b * k]); }
    return { sz, gap, used: eqs.length ? Math.min(tot, maxH) : 0 };
  }
  function placeEqs(s, eqs, x, y, plan) {
    let yy = y;
    eqs.forEach((e, i) => { const [ew, eh] = plan.sz[i]; s.addImage({ data: e.data, x, y: yy, w: ew, h: eh }); yy += eh + plan.gap; });
  }

  // "Fig. 3", "Figure 4.5.3", "Table II", "Table 2" → 추출한 그림
  function findFigure(figs, label) {
    if (!label || !figs) return null;
    const m = label.match(/^(Fig\.?|Figure|Table)\s*([\dIVXLC.]+)/i);
    if (!m) return null;
    const kind = /^tab/i.test(m[1]) ? 'tab' : 'fig';
    let n = m[2].replace(/\.$/, '');
    n = /^[IVXLC]+$/i.test(n) ? roman(n) : +n.split('.').pop();
    return figs.find(f => f.kind === kind && f.num === n) || null;
  }
  function roman(s) {
    const v = { I: 1, V: 5, X: 10, L: 50, C: 100 };
    let t = 0, prev = 0;
    for (const ch of s.toUpperCase().split('').reverse()) { const x = v[ch] || 0; t += x < prev ? -x : x; prev = Math.max(prev, x); }
    return t;
  }
  function findEquations(figs, eqs) {
    const out = [];
    for (const e of eqs || []) {
      const n = +(String(e).match(/\d+/) || [])[0];
      const f = (figs || []).find(x => x.kind === 'eq' && x.nums.includes(n));
      if (f && !out.includes(f)) out.push(f);
    }
    return out.slice(0, 2);
  }

  async function buildPptx(j, figs) {
    const p = new (root.PptxGenJS)();
    p.layout = 'LAYOUT_WIDE';                                    // 13.333 × 7.5 in
    p.defineSlideMaster({ title: 'BLANK', background: { color: 'FFFFFF' } });
    let pageNo = 0;
    const slide = (title, tag, noNumber) => {
      const s = p.addSlide({ masterName: 'BLANK' }); pageNo++;
      // 제목은 한 줄: 오른쪽 위 태그(10.2in~)와 겹치지 않게 길면 30 → 22pt까지 줄인다
      let tsz = 30;
      if (title) { const plain = tex2uni(title).replace(/[_^]\{([^}]*)\}/g, '$1'); while (tsz > 22 && measure(plain, tsz, true) > 9.6 * 72) tsz -= 2; }
      if (title) s.addText(runs(title, {}, { bold: true }), { x: 0.45, y: 0.22, w: 11.2, h: 0.72, fontFace: F, fontSize: tsz, bold: true, color: K, align: 'left', valign: 'middle', isTextBox: true, margin: 0 });
      if (tag) s.addText(tag, { x: 10.2, y: 0.34, w: 2.7, h: 0.42, fontFace: F, fontSize: 13, color: '666666', align: 'right', valign: 'middle', isTextBox: true, margin: 0 });
      if (!noNumber) s.addText(String(pageNo), { x: 12.3, y: 6.95, w: 0.6, h: 0.35, fontFace: F, fontSize: 11, color: '888888', align: 'right', isTextBox: true, margin: 0 });
      return s;
    };
    const b = j.bib || {};

    // 표지
    let s = slide('', '', true);
    s.addText(b.title || 'Paper', { x: 0.8, y: 1.5, w: 11.7, h: 1.8, fontFace: F, fontSize: 34, bold: true, color: K, align: 'center', valign: 'middle', isTextBox: true });
    s.addText(b.authors || '', { x: 0.8, y: 3.6, w: 11.7, h: 0.5, fontFace: F, fontSize: 20, color: K, align: 'center', valign: 'middle', isTextBox: true });
    s.addText([b.venue, b.pages, b.year].filter(Boolean).join(', '), { x: 0.8, y: 4.15, w: 11.7, h: 0.45, fontFace: F, fontSize: 18, color: K, align: 'center', valign: 'middle', isTextBox: true });
    s.addText('Introduced By: ', { x: 0.8, y: 5.4, w: 11.7, h: 0.5, fontFace: F, fontSize: 20, color: K, align: 'center', valign: 'middle', isTextBox: true });

    // 목차 — 항목 사이 빈 줄
    s = slide('Contents', '');
    const toc = [...SECTIONS, 'Simulation Results', 'Q & A'];
    const tocRuns = [];
    toc.forEach((t, i) => {
      tocRuns.push({ text: t, options: { bold: true, breakLine: true } });
      if (i < toc.length - 1) tocRuns.push({ text: ' ', options: { breakLine: true } });
    });
    s.addText(tocRuns, { x: 1.2, y: 1.5, w: 10.0, h: 5.0, fontFace: F, fontSize: 24, color: K, valign: 'top', isTextBox: true, margin: 0, paraSpaceAfter: 5, lineSpacing: 22 });

    // 본문
    for (const sec of SECTIONS) {
      for (const sl of j.slides.filter(x => x.section === sec)) {
        s = slide(sl.title, sec);
        const kw = (sl.keywords || []).slice();
        const fig = findFigure(figs, sl.figure);
        const eqs = findEquations(figs, sl.equations);
        if (sl.figure) {
          // 기본: 왼쪽 그림, 오른쪽 키워드, 키워드 바로 아래 식 (오른쪽 열이 위에서부터 한 덩어리로 읽히게)
          const GAP = 0.25, TOP = 1.3, BOTTOM = 6.8, FX = 0.45, FY = 1.2, FW = 6.95, FH = 5.6;
          // 키워드는 14pt 이상을 지킨다: 안 들어가면 식을 먼저 줄인다 (식 칸 2.6 → 1.4in)
          let plan, room, sz;
          for (const cap of [2.6, 2.2, 1.8, 1.4]) {
            plan = eqSizes(eqs, 5.2, cap);
            room = BOTTOM - TOP - (plan.used ? plan.used + GAP : 0);
            sz = kwSize(kw, 5.2, room, [16, 14, 13, 12, 11]);
            if (sz >= 14 || !eqs.length) break;
          }
          // 그림이 가로로 넓어 아래가 비고 키워드가 16pt보다 작아지면: 식을 그림 아래로 (그림은 15% 넘게 줄이지 않는다)
          let under = null;
          if (fig && eqs.length && sz < 16) {
            const fh = Math.min(FH, FW * fig.h / fig.w);
            const pu = eqSizes(eqs, FW, 2.4);
            const fhU = Math.min(fh, FH - pu.used - GAP);
            if (fhU >= fh * 0.85) under = { plan: pu, fh: fhU };
          }
          if (under) {
            const fw = Math.min(FW, under.fh * fig.w / fig.h);
            s.addImage({ data: fig.data, x: FX + (FW - fw) / 2, y: FY, w: fw, h: under.fh });
            placeEqs(s, eqs, FX + (FW - fw) / 2, FY + under.fh + GAP, under.plan);
            const ksz = kwSize(kw, 5.2, BOTTOM - TOP, [16, 14, 13, 12, 11]);
            keys(s, kw, 7.65, TOP, 5.2, Math.min(BOTTOM - TOP, textHeight(kw, 5.2, ksz)), ksz);
          } else {
            if (fig) fit(s, fig, FX, FY, FW, FH);
            else {
              s.addShape(p.ShapeType.rect, { x: FX, y: FY, w: FW, h: FH, fill: { color: 'F4F4F4' }, line: { color: 'CCCCCC', width: 0.75, dashType: 'dash' } });
              s.addText(`${sl.figure}${sl.figure_page ? `  (p.${sl.figure_page})` : ''}`, { x: FX, y: 3.5, w: FW, h: 1.0, fontFace: F, fontSize: 14, color: '888888', align: 'center', valign: 'middle', isTextBox: true });
            }
            const kwH = Math.min(room, textHeight(kw, 5.2, sz));
            keys(s, kw, 7.65, TOP, 5.2, kwH, sz);
            placeEqs(s, eqs, 7.65, TOP + kwH + GAP, plan);
          }
          if (!eqs.length && sl.equations && sl.equations.length)
            s.addText(`Eq. ${sl.equations.join(', ')}`, { x: 7.65, y: 6.3, w: 5.2, h: 0.4, fontFace: F, fontSize: 14, bold: true, color: K, isTextBox: true, margin: 0 });
        } else if (eqs.length) {
          // 그림 없이 식만 있으면: 왼쪽 글, 오른쪽 식 — 둘 다 같은 높이에서 시작해 나란히 읽히게
          keys(s, kw, 0.9, 1.4, 7.0, 5.3, kwSize(kw, 7.0, 5.3, [20, 18, 16, 14, 12]));
          placeEqs(s, eqs, 8.2, 1.5, eqSizes(eqs, 4.7, 5.0));
        } else {
          // 그림·식 없는 슬라이드 (Problem Statement 등)
          keys(s, kw, 0.9, 1.4, 11.5, 5.3, kwSize(kw, 11.5, 5.3, [20, 18, 16, 14, 12]));
        }
      }
    }
    slide('Simulation Results', 'Simulation Results');
    s = slide('', '');
    s.addText('Q & A', { x: 0, y: 2.8, w: 13.33, h: 1.2, fontFace: F, fontSize: 44, bold: true, color: K, align: 'center', valign: 'middle', isTextBox: true });
    const buf = await p.write({ outputType: 'arraybuffer' });
    return await fixPpr(buf);
  }

  // pptxgenjs가 한 문단의 run마다 <a:pPr>를 새로 써서 아래첨자가 든 줄의 불릿이 지워진다.
  // 문단마다 첫 <a:pPr>만 남긴다 (SKILL.md 4장 fix_ppr.py와 같은 처리).
  async function fixPpr(buf) {
    const zip = await root.JSZip.loadAsync(buf);
    const PARA = /<a:p>[\s\S]*?<\/a:p>/g;
    const PPR = /<a:pPr(?:\s[^>]*)?\/>|<a:pPr(?:\s[^>]*)?>[\s\S]*?<\/a:pPr>/g;
    for (const name of Object.keys(zip.files)) {
      if (!/^ppt\/slides\/slide\d+\.xml$/.test(name)) continue;
      const xml = await zip.file(name).async('string');
      const fixed = xml.replace(PARA, para => { let n = 0; return para.replace(PPR, m => (++n === 1 ? m : '')); });
      zip.file(name, fixed);
    }
    return await zip.generateAsync({ type: root.__PPT_OUT || 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' });
  }

  const api = { buildPptx, runs, tex2uni, findFigure, findEquations };
  if (typeof module !== 'undefined') module.exports = api; else Object.assign(root, api);
})(typeof window !== 'undefined' ? window : globalThis);
