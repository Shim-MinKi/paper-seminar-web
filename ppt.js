// ppt.js — 슬라이드 계획(JSON) + 잘라 둔 그림 → PPTX.
// 좌표·글자 크기는 Claude 스킬로 만든 세미나 PPT(JSSC11_BGR_Seminar.pptx)에서 읽은 값을 그대로 쓴다.
// 브라우저에서는 window.buildPptx, Node 시험에서는 module.exports로 쓴다.
(function (root) {
  const F = 'Arial', K = '000000';
  const SECTIONS = ['Key Concept', 'Motivation', 'Implementation', 'Results'];

  function runs(t, first, rest) {               // V_{BE} -> 아래첨자, mm^{2} -> 윗첨자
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
    s.addText(all, { x, y, w, h, fontFace: F, fontSize: sz, color: K, valign: 'top', isTextBox: true, margin: 0, paraSpaceAfter: 5, lineSpacing: 22 });
  }
  // 키워드 양에 따라 글자 크기 (Claude PPT: 보통 16pt, 많으면 14pt)
  const kwSize = (items, big) => {
    const chars = items.join('').length;
    if (big) return items.length > 9 || chars > 420 ? 18 : 20;
    return items.length > 9 || chars > 330 ? 14 : 16;
  };

  // 박스 안에 가로세로비를 지켜 가운데 배치
  function fit(s, im, bx, by, bw, bh) {
    const r = im.w / im.h;
    let w = bw, h = bw / r;
    if (h > bh) { h = bh; w = bh * r; }
    s.addImage({ data: im.data, x: bx + (bw - w) / 2, y: by + (bh - h) / 2, w, h });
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
    return out.slice(0, 3);
  }

  async function buildPptx(j, figs) {
    const p = new (root.PptxGenJS)();
    p.layout = 'LAYOUT_WIDE';                                    // 13.333 × 7.5 in
    p.defineSlideMaster({ title: 'BLANK', background: { color: 'FFFFFF' } });
    let pageNo = 0;
    const slide = (title, tag, noNumber) => {
      const s = p.addSlide({ masterName: 'BLANK' }); pageNo++;
      if (title) s.addText(runs(title, {}, { bold: true }), { x: 0.45, y: 0.22, w: 11.2, h: 0.72, fontFace: F, fontSize: 30, bold: true, color: K, align: 'left', valign: 'middle', isTextBox: true, margin: 0 });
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
          // 왼쪽: 원문 그림 (없으면 자리 표시), 오른쪽: 키워드, 그 아래: 식 이미지
          if (fig) fit(s, fig, 0.45, 1.2, 6.95, 5.6);
          else {
            s.addShape(p.ShapeType.rect, { x: 0.45, y: 1.2, w: 6.95, h: 5.6, fill: { color: 'F4F4F4' }, line: { color: 'CCCCCC', width: 0.75, dashType: 'dash' } });
            s.addText(`${sl.figure}${sl.figure_page ? `  (p.${sl.figure_page})` : ''}`, { x: 0.45, y: 3.5, w: 6.95, h: 1.0, fontFace: F, fontSize: 14, color: '888888', align: 'center', valign: 'middle', isTextBox: true });
          }
          const kwH = eqs.length ? 3.3 : 5.4;
          keys(s, kw, 7.65, 1.3, 5.2, kwH, kwSize(kw));
          if (eqs.length) {
            const top = 1.3 + kwH + 0.1, each = (6.8 - top) / eqs.length;
            eqs.forEach((e, i) => fit(s, e, 7.65, top + i * each, 5.2, each - 0.05));
          } else if (sl.equations && sl.equations.length) {
            // 식 이미지를 찾지 못하면 번호만
            s.addText(`Eq. ${sl.equations.join(', ')}`, { x: 7.65, y: 6.3, w: 5.2, h: 0.4, fontFace: F, fontSize: 14, bold: true, color: K, isTextBox: true, margin: 0 });
          }
        } else {
          // 그림 없는 슬라이드 (Problem Statement 등)
          const kwH = eqs.length ? 3.6 : 5.3;
          keys(s, kw, 0.9, 1.4, 11.5, kwH, kwSize(kw, true));
          if (eqs.length) {
            const top = 1.4 + kwH + 0.1, each = (6.8 - top) / eqs.length;
            eqs.forEach((e, i) => fit(s, e, 0.9, top + i * each, 11.5, each - 0.05));
          }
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

  const api = { buildPptx, runs, findFigure, findEquations };
  if (typeof module !== 'undefined') module.exports = api; else Object.assign(root, api);
})(typeof window !== 'undefined' ? window : globalThis);
