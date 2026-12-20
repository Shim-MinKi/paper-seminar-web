// numcheck.js — 학습 정리 md의 "숫자+단위"를 논문 PDF 원문과 대조한다 (브라우저, AI 사용 안 함).
// check_numbers.py(v2)를 pdf.js로 옮긴 것. 판정:
//   PAIR           부호·숫자·배율·단위가 원문과 같음
//   SIGN-MISMATCH  숫자+단위는 있는데 부호가 다름 (+40 °C ↔ −40 °C)          → md 수정
//   UNIT-MISMATCH  숫자와 기본 단위는 같은데 배율이 다름 (44 V ↔ 44 μV)       → md 수정
//   CHECK          표 줄에만 나오는 값의 부호·배율 불일치 (원문 표가 그림인 경우가 많음) → 원문 확인
//   NUM-ONLY       숫자는 있지만 이 단위와 붙어 있지 않음                     → 원문 확인
//   MISSING        텍스트에서 못 찾음 (표·그림·수식 안의 값)                   → 원문 확인
// IEEE PDF는 −, ±, μ, ° 를 그림으로만 그리고 텍스트에서 빼먹는 일이 많다("55 A" = 55 μA).
// 빠진 기호는 글자 사이가 띄어쓰기보다 훨씬 넓게 벌어진 것으로 알아낸다.
(function (root) {
  const PREFIXES = 'pnμmkMG';
  const BASES = ['ppm/°C', 'ppm', 'nV/√Hz', 'V/√Hz', 'Vrms', 'V', 'A', 'W', 'Hz', 'dBc', 'dB', 'Ω', 'F',
    's', 'S', 'm²', 'm2', 'm', '°C', 'K', '%', 'bit', 'b'];
  const NOPREFIX = new Set(['ppm/°C', 'ppm', 'dBc', 'dB', '°C', 'K', '%', 'bit', 'b', 'nV/√Hz']);
  const UNIT = '(?:[pnμµumkMG]?(?:V/√Hz|Vrms|V|A|W|Hz|Ω|F|s|S|m²|m2|m)|ppm/°C|ppm|nV/√Hz|dBc|dB|°C|K|%|bit|b)';
  const W = '[\\p{L}\\p{N}_]';                       // 파이썬 \w (한글 포함)
  // ASCII '-'는 숫자에 붙어 있고 단어·불릿("- 1.8 V")의 일부가 아닐 때만 부호. −, –, +, ± 뒤에는 공백 하나 허용.
  const SIGN = `(?:(?<![\\p{L}\\p{N}_.)\\]%°])-(?=\\d)|(?<![\\p{L}\\p{N}_.)\\]%°])[−–+](?=\\s?\\d)|±(?=\\s?\\d))`;
  // 아래첨자·윗첨자 안의 숫자(R_{1A}, V_{BE1})는 값이 아니다
  const MD_PAIR = new RegExp(`(${SIGN})?\\s?(?<![\\p{L}\\p{N}_.{^])(\\d+(?:\\.\\d+)?)\\s*(${UNIT})(?![A-Za-z])`, 'gu');
  const GAP_UNIT = 0.35, GAP_SIGN = 0.50;
  const esc = s => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

  function splitUnit(u) {
    u = u.replace('µ', 'μ');
    if (NOPREFIX.has(u)) return ['', u];
    if (u.length > 1 && (PREFIXES + 'u').includes(u[0]) && BASES.includes(u.slice(1))) return [u[0] === 'u' ? 'μ' : u[0], u.slice(1)];
    return ['', u];
  }
  const normSign = s => (['−', '-', '–'].includes(s || '') ? '-' : (s || ''));
  const basePattern = b => [...b].map(ch => '°√/²'.includes(ch) ? `(?:${esc(ch)})?\\s*` : esc(ch)).join('');

  // 쪽마다 텍스트와 글자별 위치. pdf.js는 글자 단위 위치를 주지 않아 조각(item) 폭을 글자 수로 나눈다.
  // 조각 끝·시작 위치는 정확하고, 빠진 기호는 조각을 끊으므로("draws 55" | "A from…") 조각 경계의 틈만 잰다.
  async function loadPages(pdfjsLib, data) {
    const doc = await pdfjsLib.getDocument({ data: data.slice ? data.slice(0) : data, disableFontFace: true }).promise;
    const pages = [];
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const tc = await page.getTextContent();
      let text = '';
      const chars = [];
      let prev = null;
      for (const it of tc.items) {
        if (!it.str) { if (it.hasEOL) { text += ' '; chars.push(null); prev = null; } continue; }
        const [a, b, , , x, y] = it.transform;
        const size = Math.hypot(a, b) || 1;
        if (prev && (Math.abs(prev.y - y) > 2 || x - prev.x1 > size * 0.1)) { text += ' '; chars.push(null); }
        const n = it.str.length, cw = (it.width || size * 0.5 * n) / n;
        for (let i = 0; i < n; i++) { text += it.str[i]; chars.push({ x0: x + cw * i, x1: x + cw * (i + 1), y, size, item: pages.length * 100000 + tc.items.indexOf(it) }); }
        prev = { x1: x + (it.width || cw * n), y };
        if (it.hasEOL) { text += ' '; chars.push(null); prev = null; }
      }
      pages.push({ text, chars });
    }
    return pages;
  }
  function gap(chars, i, j) {
    const a = chars[i], b = chars[j];
    if (!a || !b || Math.abs(a.y - b.y) > 2) return 0;
    if (a.item === b.item) return 0;                   // 같은 조각 안: 위치가 추정값이라 재지 않는다 (숨은 기호는 조각을 끊는다)
    return (b.x0 - a.x1) / Math.max(b.size, 1);
  }
  // 원문에서 [부호] 숫자 [배율] 기본단위 를 모두 찾는다
  function scan(pages, num, base) {
    const pat = new RegExp(`(${SIGN})?\\s?(?<![\\d.\\p{L}\\p{N}_])(${esc(num)})(?!\\d|\\.\\d)\\s*([pnμµumkMG]?)\\s*${basePattern(base)}(?![A-Za-z])`, 'gu');
    const out = [];
    pages.forEach(({ text, chars }, p) => {
      for (const m of text.matchAll(pat)) {
        let sign = normSign(m[1]);
        let pre = (m[3] || '').replace('µ', 'μ').replace('u', 'μ');
        if (NOPREFIX.has(base)) pre = '';
        const n0 = m.index + m[0].indexOf(m[2], m[1] ? m[1].length : 0), n1 = n0 + m[2].length - 1;
        if (!sign) {                                     // 숫자 앞에 숨은 − / ± ?
          let j = n0 - 1;
          while (j > 0 && text[j] === ' ') j--;
          if (j >= 0 && text[j] !== '(' && gap(chars, j, n0) > GAP_SIGN) sign = 'hidden';
        }
        if (!pre && !NOPREFIX.has(base)) {               // 숫자와 단위 사이에 숨은 μ ?
          let k = n1 + 1;
          while (k < text.length && text[k] === ' ') k++;
          if (k < text.length && gap(chars, n1, k) > GAP_UNIT) pre = 'μ';
        }
        out.push({ page: p + 1, sign, pre });
      }
    });
    return out;
  }
  function signOk(md, pdf) {
    if (pdf === 'hidden') return ['-', '±', ''].includes(md);
    const a = md.replace('±', ''), b = pdf.replace('±', '');
    if (a === '+') return b === '+';
    return (a === '-') === (b === '-');
  }
  const uniq = a => [...new Set(a)];
  function check(pages, sign, num, unit) {
    let [pre, base] = splitUnit(unit);
    if (base === 'm2') base = 'm²';
    sign = normSign(sign);
    const occ = scan(pages, num, base);
    const numRe = new RegExp(`(?<![\\d.])${esc(num)}(?!\\d)`);
    const numHit = pages.map((pg, i) => numRe.test(pg.text) ? i + 1 : 0).filter(Boolean);
    if (!occ.length) return numHit.length ? { status: 'NUM-ONLY', pages: numHit.slice(0, 4), note: '숫자는 있으나 이 단위와 함께 나오지 않음' } : { status: 'MISSING', pages: [], note: '원문 텍스트에 없음 (표·그림·수식 안일 수 있음)' };
    const samePre = occ.filter(o => o.pre === pre);
    if (samePre.some(o => signOk(sign, o.sign))) return { status: 'PAIR', pages: uniq(samePre.map(o => o.page)).slice(0, 4), note: '' };
    if (samePre.length) {
      const signs = uniq(samePre.map(o => o.sign));
      // 원문 부호가 한 가지이고 숨은 기호가 아니면 그대로 고칠 수 있다 (숨은 기호는 − 인지 ± 인지 알 수 없다)
      // 온도(°C)의 숨은 기호는 ±일 수 없으니 − 로 본다
      let only = signs.length === 1 ? (signs[0] === 'hidden' ? (base === '°C' ? '-' : null) : signs[0]) : null;
      // md가 "+"를 붙였는데 원문에 "+"는 없고 "−"(또는 온도의 숨은 기호)가 있으면 − 가 바뀐 것으로 본다
      if (only === null && sign === '+' && !signs.includes('+') && (signs.includes('-') || (signs.includes('hidden') && base === '°C'))) only = '-';
      const fix = only !== null ? { sign: only === '-' ? '−' : only, pre } : null;
      const shown = uniq(samePre.map(o => o.sign === 'hidden' ? '−/± (숨은 기호)' : o.sign === '-' ? '−' : (o.sign || '없음')));
      return { status: 'SIGN-MISMATCH', fix, pages: uniq(samePre.map(o => o.page)).slice(0, 4), note: `md 부호 "${sign === '-' ? '−' : (sign || '없음')}", 원문 부호 ${shown.join(', ')}` };
    }
    const shown = uniq(occ.map(o => o.pre || '없음'));
    const pres = uniq(occ.map(o => o.pre));
    const fix = pres.length === 1 ? { sign: sign === '-' ? '−' : sign, pre: pres[0] } : null;   // 원문 배율이 한 가지일 때만
    return { status: 'UNIT-MISMATCH', fix, pages: uniq(occ.map(o => o.page)).slice(0, 4), note: `md 배율 "${pre || '없음'}" (${unit}), 원문 배율 ${shown.join(', ')}` };
  }
  // md의 숫자+단위 쌍. 숫자·단위 바로 뒤의 대시는 범위("1.8V–5.5V", "5 ppm/°C – 12 ppm/°C")라서 부호가 아니다.
  function mdPairs(txt) {
    const out = [];
    for (const m of txt.matchAll(MD_PAIR)) {
      let [, sign, num, unit] = m;
      if (['–', '-', '−'].includes(sign)) {
        const before = txt.slice(Math.max(0, m.index - 20), m.index).trimEnd();
        if (new RegExp(`\\d\\s*(?:${UNIT}|ºC)?$`, 'u').test(before)) sign = '';
      }
      out.push([sign || '', num, unit]);
    }
    return out;
  }
  // 참고문헌 목록은 다른 논문의 제목·수치라서 검사·수정 대상이 아니다
  const REFS = /\n#+\s*(?:\d+\.\s*)?(?:참고\s*문헌|References)(?=[\s(]|$)/i;
  // 본문 안의 인용 줄(추천 논문, DOI, 따옴표로 묶은 제목)도 다른 논문의 수치라서 뺀다
  const isCitation = l => /\bDOI\b|doi\.org|"[^"]{25,}"|“[^”]{25,}”/i.test(l);
  function splitBody(md) { const m = md.match(REFS); return m ? [md.slice(0, m.index), md.slice(m.index)] : [md, '']; }
  const ORDER = ['SIGN-MISMATCH', 'UNIT-MISMATCH', 'CHECK', 'NUM-ONLY', 'MISSING', 'PAIR'];
  // 처음 쓰기: checkNumbers(pdfjsLib, pdfBytes, mdText) → { counts, items }
  async function checkNumbers(pdfjsLib, data, md, pagesIn) {
    // 생성 표시 줄(> 생성: …)과 참고문헌 목록은 원문 수치가 아니므로 뺀다
    const body = splitBody(md)[0].split('\n').filter(l => !/^>\s*생성:/.test(l) && !isCitation(l)).join('\n');
    const pages = pagesIn || await loadPages(pdfjsLib, data);
    const keyOf = p => p.join('\u0001');
    const all = uniq(mdPairs(body).map(keyOf)).map(k => k.split('\u0001'));
    const prose = new Set(body.split('\n').filter(l => !l.trimStart().startsWith('|')).flatMap(l => mdPairs(l).map(keyOf)));
    const counts = Object.fromEntries(ORDER.map(k => [k, 0]));
    const items = all.map(([sign, num, unit]) => {
      let r = check(pages, sign, num, unit);
      if ((r.status === 'SIGN-MISMATCH' || r.status === 'UNIT-MISMATCH') && !prose.has(keyOf([sign, num, unit])))
        r = { ...r, status: 'CHECK', note: '표에만 나오는 값 · ' + r.note };
      counts[r.status]++;
      return { text: `${sign}${num} ${unit}`, sign, num, unit, ...r };
    });
    items.sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status));
    return { counts, items, total: items.length };
  }

  // ---------- 자동 수정 ----------
  // 부호·배율이 원문과 다르고 원문 값이 한 가지로 정해지는 것만 원문대로 바꾼다. 표에만 있는 값(CHECK)은 건드리지 않는다.
  function corrected(it) {
    const [, base] = splitUnit(it.unit);
    return `${it.fix.sign}${it.num} ${it.fix.pre}${base}`;
  }
  function replacePair(text, it) {
    const sign = it.sign ? esc(it.sign) : '';
    const lead = it.sign ? `${sign}\\s?` : `(?<![−–+±\\-]\\s?)`;
    const re = new RegExp(`${lead}(?<![\\p{L}\\p{N}_.{^])${esc(it.num)}(\\s*)${esc(it.unit)}(?![A-Za-z])`, 'gu');
    const [, base] = splitUnit(it.unit);
    let n = 0;
    const out = text.replace(re, (m, sp) => { n++; return `${it.fix.sign}${it.num}${sp}${it.fix.pre}${base}`; });
    return [out, n];
  }
  // opts.keepSign: 부호를 지우는 수정은 하지 않는다 (키워드를 md에 맞출 때)
  async function fixText(pdfjsLib, data, text, pagesIn, opts = {}) {
    const pages = pagesIn || await loadPages(pdfjsLib, data);
    const before = await checkNumbers(null, null, text, pages);
    let out = text;
    const fixes = [];
    for (const it of before.items) {
      if (!it.status.endsWith('MISMATCH') || !it.fix) continue;
      if (it.sign === '±' && it.fix.sign !== '±') continue;           // ± 와 − 는 어느 쪽이 맞는지 정할 수 없다
      if (opts.keepSign && it.sign && !it.fix.sign) continue;
      const [body, refs] = splitBody(out);
      let n = 0;
      const t = body.split('\n').map(l => { if (isCitation(l) || /^>\s*생성:/.test(l)) return l; const [x, k] = replacePair(l, it); n += k; return x; }).join('\n');
      if (n) { out = t + refs; fixes.push({ from: it.text, to: corrected(it), count: n, pages: it.pages }); }
    }
    const after = fixes.length ? await checkNumbers(null, null, out, pages) : before;
    return { text: out, fixes, before, after, pages };
  }
  // 슬라이드 제목·키워드: 고친 md를 기준으로 맞춘다 (슬라이드는 md만 보고 만들므로).
  // 기준 글에서 참고문헌·인용 줄은 빼고, V_{BE} 같은 아래첨자 표기는 풀어 둔다. md에 없는 값은 건드리지 않는다.
  // md 표는 단위를 칸이 아니라 첫 칸 "(V)", "[uW]"에 적는다. 대조 기준에서는 그 단위를 각 칸 숫자에 붙여 준다.
  // (Fan 비교표 "Supply voltage (V) | 5 | 3 |"를 단위 없이 두면, 키워드 "3 V"가 본문의 다른 값 "3 μV"로 잘못 고쳐졌다)
  function tableWithUnits(l) {
    if (!l.trimStart().startsWith('|')) return l;
    const cells = l.split('|').slice(1, -1);
    if (cells.length < 2) return l;
    const m = cells[0].match(/[(\[]\s*([^()\[\]\d]{1,12}?)\s*[)\]]\s*$/);   // 숫자가 든 괄호(측정 조건)는 단위가 아니다
    if (!m || !/[A-Za-zμΩ%°]/.test(m[1])) return l;
    const unit = m[1].replace(/^u(?=[A-Za-z])/, 'μ');
    if (!new RegExp('^' + VUNIT).test(unit)) return l;     // "(LR)"처럼 단위가 아닌 약어는 붙이지 않는다
    return cells[0] + ' ' + cells.slice(1).map(c => c.replace(/([−–-]?\d+(?:\.\d+)?)(?![\d.]|\s*[A-Za-zμΩ%°])/g, `$1 ${unit}`)).join(' | ');
  }
  async function fixLinesByMd(lines, md) {
    const ref = splitBody(md)[0].split('\n').filter(l => !isCitation(l) && !/^>\s*생성:/.test(l)).map(tableWithUnits).join('\n').replace(/[_^]\{([^}]*)\}/g, '$1');
    const r = await fixText(null, null, lines.join('\n'), [{ text: ref, chars: [] }], { keepSign: true });
    return { lines: r.text.split('\n'), fixes: r.fixes, after: r.after };
  }

  // ---------- 원문에 없는 배율 표현 ("25배 향상", "25-fold", "10× improvement") ----------
  const RATIO = /(\d+(?:\.\d+)?)\s*(?:배|-?\s?fold|times(?=\s+(?:higher|lower|better|smaller|larger|improve|reduc))|[×x](?!\s*\d))|[×x]\s?(\d+(?:\.\d+)?)(?=\s*(?:향상|개선|감소|증가|improvement|reduction|better|higher|lower|smaller|larger))/giu;
  function ratiosIn(text) {
    const out = [];
    for (const m of text.matchAll(RATIO)) out.push({ text: m[0].trim(), num: m[1] || m[2], index: m.index });
    return out;
  }
  // 원문 표현 방식이 다양하고("factor of 100", "20× smaller"에서 ×가 텍스트에서 빠짐) 식·그림 안에 있을 수도 있어,
  // 그 숫자가 원문 텍스트 어디에도 없을 때만 AI가 계산한 값으로 본다 (맞는 표현을 지우지 않도록 보수적으로).
  function ratioInPaper(num, pages) {
    const re = new RegExp(`(?<![\\d.])${esc(num)}(?![\\d]|\\.\\d)`);
    return pages.some(pg => re.test(pg.text));
  }
  // md: 괄호 안의 배율 표현은 괄호째 지우고, 문장 속 표현은 남겨서 알린다 (문장을 지우면 맞는 내용까지 사라지므로)
  function fixRatios(md, pages) {
    const [body, refs] = splitBody(md);
    const removed = [], left = [];
    const lines = body.split('\n').map(l => {
      if (isCitation(l) || /^>\s*생성:/.test(l)) return l;
      let out = l;
      for (const r of ratiosIn(l)) {
        if (ratioInPaper(r.num, pages)) continue;
        const paren = new RegExp(`\\s*\\([^()]*${esc(r.text)}[^()]*\\)`);
        if (paren.test(out)) { out = out.replace(paren, ''); removed.push(r.text); }
        else left.push({ text: r.text, line: l.trim().slice(0, 120) });
      }
      return out;
    });
    return { text: lines.join('\n') + refs, removed, left };
  }
  // 슬라이드 키워드: 원문에 없는 배율 표현이 든 줄은 뺀다 (키워드는 짧은 명사구라 줄째 빼도 문장이 깨지지 않는다)
  function dropRatioLines(lines, pages) {
    const dropped = [];
    const kept = lines.filter(l => {
      const bad = ratiosIn(l).filter(r => !ratioInPaper(r.num, pages));
      if (bad.length) { dropped.push(l.replace(/^- /, '')); return false; }
      return true;
    });
    return { lines: kept, dropped };
  }

  // ---------- 정성적 크기 표현 검사 ("sub-ppm/°C average drift", "Sub-1 ppm/°C") ----------
  // 숫자 검사로는 잡히지 않는 "sub-(숫자)(단위)" 표현은 원문 본문(참고문헌 목록 제외)이나 md 본문에 같은 표현이 있을 때만 둔다.
  // Rui 논문은 참고문헌 제목에만 "Sub-1 ppm/°C"가 있어, 이걸 근거로 쓰면 평균 1.02 ppm/°C인 결과를 1 미만처럼 말하게 된다.
  const QUAL = /\bsub-?\s?(\d+(?:\.\d+)?\s?)?(ppm|ppb|dB|%|°C|[pnμum]?(?:V|A|W|Ω|s|Hz))(?![A-Za-z])/gi;
  const qualKey = m => m.replace(/\s+/g, '').replace(/^sub-?/i, 'sub-').toLowerCase();
  function qualsIn(s) { return [...String(s).matchAll(QUAL)].map(m => m[0]); }
  function dropQualLines(lines, pages, md) {
    const body = noRefs(pages).join(' ') + ' ' + (md ? splitBody(md)[0].split('\n').filter(l => !isCitation(l)).join(' ') : '');
    const have = new Set(qualsIn(body).map(qualKey));
    const dropped = [];
    const kept = lines.filter(l => {
      const bad = qualsIn(l).filter(q => !have.has(qualKey(q)));
      if (bad.length) { dropped.push(l.replace(/^- /, '')); return false; }
      return true;
    });
    return { lines: kept, dropped };
  }

  // ---------- 키워드 근거 확인 (논문과 무관한 일반 규칙) ----------
  // 키워드에 든 값(숫자+단위)은 모두 md의 한 문장, 표의 한 줄, 또는 표의 한 열 안에 함께 있어야 한다.
  // 서로 다른 문장·칸의 값을 한 줄로 묶은 키워드, 근거로 인정하지 않는 곳(참고문헌·추천 문헌 줄)에서 가져온 값이 든 줄은 뺀다.
  // 값은 단위가 붙은 숫자만 본다(10 chips, 20 samples, 2-point, Gm1 같은 개수·이름은 보지 않음). 부호는 따로 검사하므로 뗀다.
  const VUNIT = '(?:(?:[afpnμumkMGT]?(?:Hz|Vrms|Vpp|V|A|W|F|Ω|S|s|m²|m2|m|dBFS|dBc|dB|J|bit|b|K)|ppm|ppb)(?![A-Za-z])|%|°C)';
  const VAL = new RegExp(`(?<![A-Za-zα-ωΑ-Ωμ'’\\[\\d.])(\\d+(?:\\.\\d+)?)(?:\\s?(?:~|to|–|-)\\s?\\d+(?:\\.\\d+)?)*\\s?(?=${VUNIT})`, 'g');
  const valsIn = s => {
    const t = String(s).replace(/[_^]\{([^}]*)\}/g, '$1');
    const out = [];
    for (const m of t.matchAll(VAL)) for (const n of m[0].match(/\d+(?:\.\d+)?/g)) out.push(String(+n));
    return out;
  };
  // 참고문헌·추천 문헌 줄: 따옴표로 묶인 긴 제목에 학회·권·연도 같은 서지 표시가 함께 있는 줄 (본문 속 따옴표 인용은 제외)
  const isRefLine = l => /\bDOI\b|doi\.org/i.test(l) || (/"[^"]{25,}"|“[^”]{25,}”/.test(l) && /et al\.|IEEE|ISSCC|JSSC|VLSI|Proc\.|vol\.|pp\.|\b(?:19|20)\d{2}\b/.test(l));
  function mdUnits(md) {
    const units = [];
    let table = [];
    const flush = () => {                        // 표의 각 열 (첫 칸의 단위를 붙인 뒤)
      if (table.length > 1) {
        const rows = table.map(l => tableWithUnits(l).split('|'));
        const w = Math.max(...rows.map(r => r.length));
        for (let j = 1; j < w; j++) units.push(rows.map(r => r[j] || '').join(' '));
      }
      table = [];
    };
    for (const l of splitBody(md)[0].split('\n')) {
      const isRow = l.trimStart().startsWith('|');
      if (!isRow) flush();
      if (!l.trim() || /^>\s*생성:/.test(l) || isRefLine(l)) continue;
      if (/^##/.test(l)) continue;                 // 소제목(# 제목 줄은 논문 제목이라 근거로 둔다)
      if (isRow) { if (/^\s*\|[\s:|-]+\|\s*$/.test(l)) continue; units.push(tableWithUnits(l)); table.push(l); continue; }
      for (const s of l.split(/(?<=[.!?。])\s+(?=[^\s\d)])/)) units.push(s);
    }
    flush();
    return units.map(u => new Set(valsIn(u)));
  }
  function checkSources(slides, md) {
    const units = mdUnits(md), dropped = [];
    for (const x of slides) {
      x.keywords = (x.keywords || []).filter(k => {
        const v = [...new Set(valsIn(k))];
        if (!v.length) return true;
        if (units.some(u => v.every(n => u.has(n)))) return true;
        dropped.push(String(k).replace(/^- /, ''));
        return false;
      });
    }
    return dropped;
  }

  // ---------- 표 칸 부호 검사 ("±0.08" ↔ 원문 표 "+0.08") ----------
  // 원문 표가 그림이어도 IEEE PDF에는 글자층(OCR)이 있는 경우가 많다. 참고문헌 목록은 빼고(제목에 같은 숫자가 다른 부호로
  // 나올 수 있다) 찾는다. 잘못 고치지 않도록: 부호가 붙은 칸 값만, 원문에 같은 숫자가 부호와 함께 한 가지 부호로만
  // 나올 때만 고친다. 범위 대시("1.2 - 2.5")는 부호로 보지 않는다. 원문에 부호 없이만 있거나 부호가 섞이면 그대로 둔다.
  const REF_HEAD = /\b(?:References|REFERENCES)\b[:\s]/;
  const noRefs = pages => pages.map(pg => { const m = pg.text.match(REF_HEAD); return m ? pg.text.slice(0, m.index) : pg.text; });
  const TSIGN = /(?:^|[\s(<>|,])([±+−–-])\s?(\d+(?:\.\d+)?)/g;           // 칸 안의 부호 붙은 숫자 (앞이 숫자면 범위 대시)
  // 원문에서 같은 숫자의 부호를 모은다. − 계열은 앞이 숫자면 범위 대시로 보고 뺀다(± · +는 "1.8±10%"처럼 숫자 뒤에 붙어도 부호).
  // 같은 숫자라도 뒤에 붙은 단위가 다르면(10% ↔ −10 °C) 다른 값이므로, md 칸에서 숫자 뒤에 오는 글자(unit)가 있으면 원문도 같아야 한다.
  function signsInPaper(num, unit, texts) {
    const re = new RegExp(`(?:(?<![\\d.]\\s?)([−–-])|([±+]))\\s{0,2}(?<![\\d.])${esc(num)}(?![\\d]|\\.\\d)\\s*(\\S?)`, 'g');
    const out = [];
    texts.forEach(t => {
      for (const m of t.matchAll(re)) {
        if (unit && m[3] !== unit) continue;
        out.push(m[2] ? m[2] : '-');
      }
    });
    return out;
  }
  // 한 줄 안의 부호 붙은 숫자를 원문(참고문헌 제외)과 대조: 원문 부호가 한 가지로 정해지고 다를 때만 고친다
  function fixSigns(l, texts, fixes, mixed) {
      return l.replace(TSIGN, (all, sg, num, off, str) => {
        const mdSign = sg === '±' ? '±' : sg === '+' ? '+' : '-';
        const next = (str.slice(off + all.length).match(/^\s*(\S?)/) || ['', ''])[1];
        const unit = /[%°A-Za-zμΩ]/.test(next) ? next : '';                  // 칸 경계(|, <br>, 쉼표)면 단위 없음
        const found = uniq(signsInPaper(num, unit, texts));
        if (!found.length || found.includes(mdSign)) return all;            // 원문에 부호 붙은 같은 값이 없거나 같으면 그대로
        if (found.length > 1) { mixed.push(`${sg}${num}`); return all; }      // 부호가 섞이면 고치지 않는다
        const to = found[0] === '-' ? '−' : found[0];
        fixes.push({ from: `${sg}${num}`, to: `${to}${num}` });
        return all.replace(`${sg}`, to);
      });
  }

  function fixTableSigns(md, pages) {
    const texts = noRefs(pages);
    const [body, refs] = splitBody(md);
    const fixes = [], mixed = [];
    // 표 칸과 본문 줄 모두 (본문은 "+40 ~ 125 °C"처럼 범위 앞 값의 부호가 단위 대조에서 빠지므로 여기서 본다)
    const lines = body.split('\n').map(l => {
      if (/^\s*\|[\s:|-]+\|\s*$/.test(l) || isCitation(l) || /^>\s*생성:/.test(l) || /^#/.test(l)) return l;
      return fixSigns(l, texts, fixes, mixed);
    });
    return { text: lines.join('\n') + refs, fixes, mixed };
  }

  // 슬라이드 제목·키워드에도 같은 부호 검사를 한다 (AI가 참고문헌 제목 등에서 부호를 가져오는 경우)
  // 1) 원문과 같은 단위로 대조해 부호가 정해지면 그 부호로
  // 2) 아니면(키워드는 단위를 붙이고 원문 표 칸은 단위가 없는 경우 등) 이미 원문 대조를 거친 md 표 칸의 부호를 따른다.
  //    md 표에서 그 숫자의 부호가 한 가지이고, 그 부호로 원문에도 나올 때만 고친다.
  function fixLineSigns(lines, pages, md) {
    const texts = noRefs(pages), fixes = [], mixed = [];
    const table = md ? [splitBody(md)[0].split('\n').filter(l => l.trimStart().startsWith('|') && !isCitation(l)).join('\n')] : [];
    const out = lines.map(l => {
      if (!l) return l;
      const before = fixes.length;
      l = fixSigns(l, texts, fixes, mixed);
      if (!table.length) return l;
      const done = new Set(fixes.slice(before).map(f => f.to));
      return l.replace(TSIGN, (all, sg, num) => {
        const mdSign = sg === '±' ? '±' : sg === '+' ? '+' : '-';
        if (done.has(`${sg}${num}`)) return all;
        const t = uniq(signsInPaper(num, '', table));
        if (t.length !== 1 || t[0] === mdSign) return all;
        if (!signsInPaper(num, '', texts).includes(t[0])) return all;
        const to = t[0] === '-' ? '−' : t[0];
        fixes.push({ from: `${sg}${num}`, to: `${to}${num}` });
        return all.replace(`${sg}`, to);
      });
    });
    return { lines: out, fixes, mixed };
  }

  // 쪽 범위: PDF 쪽 머리·꼬리의 쪽 번호와 PDF 쪽수로 정한다 (AI가 끝 쪽을 짐작하지 않게)
  // 1) 1쪽 머리·꼬리의 숫자 N 중 k쪽에 N+k−1 이 나오는 쪽이 절반 이상인 것
  // 2) 이어지는 번호가 없으면(학회 논문처럼 1쪽에만 번호) md가 적은 시작 쪽이 1쪽 머리·꼬리에 있을 때 그 값
  // 끝 쪽 = 시작 쪽 + PDF 쪽수 − 1. 못 정하면 AI 값을 그대로 둔다.
  const PP = /(pp\.\s*)(\d+)\s*([-–—~])\s*(\d+)/;
  function pageRange(pages, mdStart) {
    const n = pages.length;
    const body = t => t.replace(/Authorized licensed use[\s\S]*$/, '');
    const edge = t => { const s = body(t); return s.slice(0, 400) + ' ' + s.slice(-200); };   // 쪽 머리·꼬리
    // 홀로 선 정수만 (979-8-…, 4.5, −85@10Hz, 15% 같은 건 빼고, "85DIGEST"처럼 글자에 붙은 건 허용)
    const nums = t => new Set((t.match(/(?<![\d.,:\/$±+−–-])\d{1,5}(?![\d.,:\/%@−–-])/g) || []).map(Number));
    const sets = pages.map(p => nums(edge(p.text)));
    let best = null;
    if (n >= 2) for (const N of sets[0]) {
      if (N < 1 || N > 99999) continue;
      let hit = 0;
      for (let k = 1; k < n; k++) if (sets[k].has(N + k)) hit++;
      const better = !best || hit > best.hit || (hit === best.hit && N === mdStart);
      if (hit >= Math.max(1, Math.ceil((n - 1) / 2)) && better) best = { N, hit };
    }
    const start = best ? best.N : (mdStart && sets[0].has(mdStart) ? mdStart : null);
    return start ? [start, start + n - 1] : null;
  }
  function fixPageRange(md, pages, bibPages) {
    const lines = md.split('\n');
    const head = lines.findIndex(l => PP.test(l));
    const m = head >= 0 && head < 8 ? lines[head].match(PP) : (bibPages || '').match(/(\d+)\s*([-–—~])\s*(\d+)/) && null;
    const mdStart = m ? +m[2] : (+((bibPages || '').match(/\d+/) || [])[0] || null);
    const r = pageRange(pages, mdStart);
    if (!r) return { text: md, range: null, fixes: [] };
    const fixes = [];
    if (m && (+m[2] !== r[0] || +m[4] !== r[1])) {
      fixes.push({ from: `pp. ${m[2]}${m[3]}${m[4]}`, to: `pp. ${r[0]}${m[3]}${r[1]}` });
      lines[head] = lines[head].replace(PP, `$1${r[0]}$3${r[1]}`);
    }
    return { text: lines.join('\n'), range: r, fixes };
  }

  const api = { checkNumbers, fixText, fixLinesByMd, fixRatios, fixTableSigns, fixLineSigns, fixPageRange, pageRange, dropRatioLines, dropQualLines, qualsIn, checkSources, valsIn, ratiosIn, ratioInPaper, mdPairs, loadPages, splitUnit };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else Object.assign(root, api);
})(typeof window !== 'undefined' ? window : globalThis);
