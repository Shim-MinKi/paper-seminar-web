// ppt.js — 슬라이드 계획(JSON) → PPTX. SKILL.md 4장 형식을 그대로 따른다.
// 브라우저에서는 window.buildPptx, Node 시험에서는 module.exports로 쓴다.
(function (root) {
  const F = 'Arial', K = '000000';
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
  function keys(s, items, x, y, w, h, sz) {
    const all = [];
    items.forEach((t, i) => {
      const sub = t.startsWith('- ');
      const r = runs(t.replace(/^- /, ''), { bullet: sub ? { indent: 16 } : false, indentLevel: sub ? 1 : 0 }, { bold: !sub });
      r[r.length - 1].options.breakLine = (i !== items.length - 1);
      all.push(...r);
    });
    s.addText(all, { x, y, w, h, fontFace: F, fontSize: sz || 16, color: K, valign: 'top', isTextBox: true, margin: 0, paraSpaceAfter: 5, lineSpacing: 22 });
  }

  async function buildPptx(j) {
    const p = new (root.PptxGenJS)();
    p.layout = 'LAYOUT_WIDE';
    p.defineSlideMaster({ title: 'BLANK', background: { color: 'FFFFFF' } });
    let pageNo = 0;
    const slide = (title, tag) => {
      const s = p.addSlide({ masterName: 'BLANK' }); pageNo++;
      if (title) s.addText(runs(title, {}, { bold: true }), { x: 0.45, y: 0.22, w: 9.6, h: 0.72, fontFace: F, fontSize: 30, bold: true, color: K, align: 'left', valign: 'middle', isTextBox: true, margin: 0 });
      if (tag) s.addText(tag, { x: 10.2, y: 0.34, w: 2.7, h: 0.42, fontFace: F, fontSize: 13, color: '666666', align: 'right', valign: 'middle', isTextBox: true, margin: 0 });
      s.addText(String(pageNo), { x: 12.3, y: 6.95, w: 0.6, h: 0.35, fontFace: F, fontSize: 11, color: '888888', align: 'right', isTextBox: true, margin: 0 });
      return s;
    };
    const b = j.bib || {};
    // 표지
    let s = slide('', '');
    s.addText(b.title || 'Paper', { x: 0.8, y: 2.0, w: 11.7, h: 1.4, fontFace: F, fontSize: 30, bold: true, color: K, align: 'center', valign: 'middle', isTextBox: true });
    s.addText([b.authors, [b.venue, b.pages, b.year].filter(Boolean).join(', ')].filter(Boolean).join('\n'),
      { x: 0.8, y: 3.5, w: 11.7, h: 1.0, fontFace: F, fontSize: 16, color: K, align: 'center', valign: 'top', isTextBox: true });
    s.addText('Introduced By:', { x: 0.8, y: 5.4, w: 11.7, h: 0.5, fontFace: F, fontSize: 16, color: K, align: 'center', isTextBox: true });
    // 목차
    const SECTIONS = ['Key Concept', 'Motivation', 'Implementation', 'Results'];
    s = slide('Contents', '');
    keys(s, [...SECTIONS, 'Simulation Results', 'Q & A'], 0.8, 1.4, 11, 5, 20);
    // 본문 — 좌측 Figure 자리, 우측 키워드
    for (const sec of SECTIONS) {
      for (const sl of j.slides.filter(x => x.section === sec)) {
        s = slide(sl.title, sec);
        if (sl.figure) {
          s.addShape(p.ShapeType.rect, { x: 0.45, y: 1.2, w: 7.4, h: 5.5, fill: { color: 'F4F4F4' }, line: { color: 'CCCCCC', width: 0.75, dashType: 'dash' } });
          s.addText(`${sl.figure}${sl.figure_page ? `  (p.${sl.figure_page})` : ''}\n원문 그림을 여기에 넣으세요`,
            { x: 0.45, y: 3.4, w: 7.4, h: 1.0, fontFace: F, fontSize: 14, color: '888888', align: 'center', valign: 'middle', isTextBox: true });
          const kw = [...sl.keywords];
          if (sl.equations && sl.equations.length) kw.push('', `Eq. ${sl.equations.join(', ')}`);
          keys(s, kw, 8.2, 1.3, 4.7, 5.4, 16);
        } else {
          keys(s, sl.keywords, 0.8, 1.4, 11.7, 5.3, 18);
        }
      }
    }
    slide('Simulation Results', 'Simulation');
    s = slide('', '');
    s.addText('Q & A', { x: 0.8, y: 2.8, w: 11.7, h: 1.2, fontFace: F, fontSize: 40, bold: true, color: K, align: 'center', valign: 'middle', isTextBox: true });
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

  const api = { buildPptx, runs };
  if (typeof module !== 'undefined') module.exports = api; else Object.assign(root, api);
})(typeof window !== 'undefined' ? window : globalThis);
