// refcheck.js — md의 "reference list 밖" 추천 문헌이 실제로 있는지 확인하고, md를 확인된 값으로 고친다 (브라우저, AI 사용 안 함).
// 판정 규칙은 과제5 doc-verifier(lib/verify.js)와 같다:
//   제목 정규화(태그·엔티티·LaTeX·그리스 문자·악센트·기호) → 단어 Dice 유사도 0.9 이상이면 같은 제목,
//   입력이 실제 제목의 일부이면 부분 일치, 0.7 이상이면 "비슷한 제목"(같은 논문으로 보지 않음).
//   제목 속 숫자·부호가 다르면(−40↔+40, 0.15↔0.25) 같은 제목이어도 실존으로 보지 않는다(기말: 중간 피드백 반영).
//   같은 제목 중 저자 성·연도까지 맞으면 실존, 제목만 맞으면 불일치(저자·연도 다름), 없으면 미발견.
// 과제5 보고서의 보완점: Crossref에 없으면 실존해도 미발견이 된다 → OpenAlex에서 한 번 더 찾는다.
// md 반영: 실존 → 확인된 서지로 바꿈, 불일치 → 확인된 값으로 고침, 두 곳 모두 미발견 → 그 줄을 지움.
(function (root) {
  const CROSSREF = 'https://api.crossref.org/works';
  const OPENALEX = 'https://api.openalex.org/works';
  const TIMEOUT_MS = 8000, EXACT = 0.9, SIMILAR = 0.7;
  const MARK = /\(reference list 밖[^)]*\)/;

  // ---------- 문자열 정규화 (과제5와 같음) ----------
  const GREEK = { 'α': 'alpha', 'β': 'beta', 'γ': 'gamma', 'δ': 'delta', 'ε': 'epsilon', 'ϵ': 'epsilon', 'ζ': 'zeta', 'η': 'eta',
    'θ': 'theta', 'ϑ': 'theta', 'ι': 'iota', 'κ': 'kappa', 'ϰ': 'kappa', 'λ': 'lambda', 'μ': 'mu', 'ν': 'nu', 'ξ': 'xi', 'ο': 'omicron',
    'π': 'pi', 'ϖ': 'pi', 'ρ': 'rho', 'ϱ': 'rho', 'σ': 'sigma', 'ς': 'sigma', 'τ': 'tau', 'υ': 'upsilon', 'φ': 'phi', 'ϕ': 'phi',
    'χ': 'chi', 'ψ': 'psi', 'ω': 'omega' };
  const LATIN = { 'ß': 'ss', 'æ': 'ae', 'œ': 'oe', 'ø': 'o', 'đ': 'd', 'ł': 'l', 'ı': 'i' };
  const stripTags = s => String(s || '').replace(/<[^>]*>/g, ' ');
  function decodeEntities(s) {
    for (let i = 0; i < 2; i++)                      // Crossref가 두 번 인코딩해 보내는 경우(&amp;#x03C3;)까지
      s = s.replace(/&amp;/g, '&').replace(/&#x([0-9a-f]+);/gi, (m, h) => String.fromCodePoint(parseInt(h, 16)))
        .replace(/&#(\d+);/g, (m, d) => String.fromCodePoint(+d)).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
    return s;
  }
  function cleanTitle(s) {
    s = decodeEntities(stripTags(s));
    if (/[$\\]/.test(s)) {
      const cmd = { pm: '±', circ: '°', times: '×', mu: 'μ', sigma: 'σ', alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', Delta: 'Δ',
        epsilon: 'ε', varepsilon: 'ε', theta: 'θ', lambda: 'λ', pi: 'π', rho: 'ρ', tau: 'τ', phi: 'φ', omega: 'ω', Omega: 'Ω', eta: 'η', kappa: 'κ' };
      s = s.replace(/\\([a-zA-Z]+)/g, (m, n) => cmd[n] !== undefined ? cmd[n] : '').replace(/[$^{}_]/g, '');
    }
    return s.replace(/\s+/g, ' ').trim();
  }
  function tokens(s) {
    const t = cleanTitle(s).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
      .replace(/[α-ωϑϰϱϖϕϵ]/g, c => ' ' + GREEK[c] + ' ').replace(/[ßæœøđłı]/g, c => LATIN[c])
      .replace(/&/g, ' and ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    return t ? t.split(' ') : [];
  }
  function compareTitle(input, cand) {
    const a = tokens(input), b = tokens(cand);
    if (!a.length || !b.length) return { kind: 'none', score: 0 };
    const ma = {}, mb = {};
    a.forEach(w => ma[w] = (ma[w] || 0) + 1); b.forEach(w => mb[w] = (mb[w] || 0) + 1);
    let common = 0; for (const w in ma) if (mb[w]) common += Math.min(ma[w], mb[w]);
    const dice = 2 * common / (a.length + b.length), containment = common / a.length;
    let kind = 'none';
    if (dice >= EXACT) kind = 'exact';
    else if (containment >= 0.999 && a.length >= 6 && b.length > a.length) kind = 'partial';
    else if (dice >= SIMILAR) kind = 'similar';
    return { kind, score: Math.round(dice * 100) / 100 };
  }
  // 제목 속 숫자와 부호: 단어 유사도는 숫자 한 글자·부호 하나가 달라도 같은 제목으로 본다(중간 피드백: −40 과 +40, 0.15 와 0.25).
  // 숫자 목록이 다르거나, 같은 숫자에 양쪽 모두 부호가 적혀 있는데 다르면 같은 제목으로 보지 않는다(한쪽에 부호가 빠진 것은 허용).
  function titleNums(s) {
    const t = cleanTitle(s).replace(/\+\s?\/\s?[-−–]|\+[-−–]/g, '±');
    const m = new Map();
    for (const x of t.matchAll(/(?:^|[\s(\[,;:~])([±+−–-])?\s?(\d+(?:\.\d+)?)/g)) {
      const n = String(+x[2]), sg = x[1] ? (x[1] === '±' || x[1] === '+' ? x[1] : '-') : '';
      if (!m.has(n)) m.set(n, new Set());
      if (sg) m.get(n).add(sg);
    }
    return m;
  }
  function numsMatch(input, cand) {
    const a = titleNums(input), b = titleNums(cand);
    if (a.size !== b.size || [...a.keys()].some(k => !b.has(k))) return false;
    for (const [k, sa] of a) { const sb = b.get(k); if (sa.size && sb.size && ![...sa].some(s => sb.has(s))) return false; }
    return true;
  }
  // 저자: 후보 저자의 성이 입력 저자 글 안에 하나라도 있으면 일치 (입력이 없으면 판단 안 함)
  function authorsMatch(input, families) {
    if (!input) return null;
    const it = tokens(input);
    const words = ' ' + it.join(' ') + ' ';                    // 단어 단위로만 (Ruii ≠ Rui), 여러 단어 성(van Zalinge)도 허용
    return families.some(f => { const t = tokens(f).join(' '); return t && words.includes(' ' + t + ' '); });
  }
  const yearMatches = (y, ys) => (y ? ys.includes(+y) : null);

  // ---------- 후보 (Crossref / OpenAlex 응답을 같은 모양으로) ----------
  function fromCrossref(item) {
    const ys = [];
    for (const k of ['issued', 'published-print', 'published-online']) {
      const y = item[k] && item[k]['date-parts'] && item[k]['date-parts'][0] && item[k]['date-parts'][0][0];
      if (y && !ys.includes(y)) ys.push(y);
    }
    return {
      title: cleanTitle((item.title && item.title[0]) || ''),
      authors: (item.author || []).map(a => ({ given: a.given || '', family: a.family || a.name || '' })),
      years: ys, venue: cleanTitle((item['container-title'] && item['container-title'][0]) || ''),
      volume: item.volume || '', issue: item.issue || '', pages: (item.page || '').replace(/-/g, '–'), doi: item.DOI || '', type: item.type || '',
    };
  }
  function fromOpenAlex(w) {
    const b = w.biblio || {};
    return {
      title: cleanTitle(w.display_name || w.title || ''),
      authors: (w.authorships || []).map(a => { const n = (a.author && a.author.display_name) || ''; const p = n.trim().split(/\s+/); return { given: p.slice(0, -1).join(' '), family: p.slice(-1)[0] || '' }; }),
      years: w.publication_year ? [w.publication_year] : [],
      venue: cleanTitle((w.primary_location && w.primary_location.source && w.primary_location.source.display_name) || ''),
      volume: b.volume || '', issue: b.issue || '', pages: b.first_page ? (b.last_page ? `${b.first_page}–${b.last_page}` : b.first_page) : '',
      doi: (w.doi || '').replace(/^https?:\/\/doi\.org\//i, ''), type: w.type || '',
    };
  }
  function venueKind(v) {
    if (!v) return '';
    if (/^Proc\. IEEE$/i.test(v.trim())) return 'journal';
    if (/\b(Proc|Dig|Conf|Conference|Symp|Symposium|ISSCC|ESSCIRC|CICC|VLSI|ISCAS|Workshop)\b/i.test(v)) return 'conf';
    if (/\b(?:J|Trans|Lett|Mag)\.|\b(?:Journal|Transactions|Letters|Magazine)\b|^Proc\. IEEE$/i.test(v.trim())) return 'journal';
    return '';
  }
  const kindOf = c => (/proceedings|conference/i.test(c.type) ? 'conf' : /journal|article/i.test(c.type) ? 'journal' : venueKind(c.venue));
  function judge(ref, cands) {
    const scored = cands.map(c => ({ ...c, cmp: compareTitle(ref.title, c.title),
      authorOk: authorsMatch(ref.authors, c.authors.map(a => a.family)), yearOk: yearMatches(ref.year, c.years),
      numOk: numsMatch(ref.title, c.title) }))
      .filter(c => c.cmp.kind !== 'none').sort((a, b) => b.cmp.score - a.cmp.score);
    const titleOk = scored.filter(c => c.cmp.kind === 'exact' || c.cmp.kind === 'partial');
    // 같은 제목의 저널판·학회판이 함께 나오면 md에 적힌 쪽(저널 / 학회)을 먼저 고른다
    const want = venueKind(ref.venue);
    const pref = c => (want && kindOf(c) === want ? 1 : 0);
    titleOk.sort((a, b) => (b.numOk - a.numOk) || pref(b) - pref(a) || b.cmp.score - a.cmp.score);
    const full = titleOk.filter(c => c.numOk && c.authorOk !== false && c.yearOk !== false);
    if (full.length) return { verdict: 'exists', match: full[0], reasons: [] };
    if (titleOk.length) {
      const c = titleOk[0], reasons = [];
      if (!c.numOk) reasons.push('제목 숫자·부호');
      if (c.authorOk === false) reasons.push('저자');
      if (c.yearOk === false) reasons.push('연도');
      return { verdict: 'mismatch', match: c, reasons };
    }
    return { verdict: 'not_found', match: null, reasons: scored.length ? ['비슷한 제목만 있음'] : [] };
  }

  // ---------- 조회 ----------
  async function getJson(url, fetchFn) {
    for (let attempt = 1; attempt <= 2; attempt++) {           // 일시적 실패(429·5xx·네트워크)는 한 번만 다시
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), TIMEOUT_MS) : null;
      try {
        const r = await fetchFn(url, ctrl ? { signal: ctrl.signal } : {});
        if (r.ok) return await r.json();
        if (!(r.status === 429 || r.status >= 500) || attempt === 2) throw new Error('HTTP ' + r.status);
      } catch (e) { if (attempt === 2) throw e; }
      finally { if (timer) clearTimeout(timer); }
      await new Promise(ok => setTimeout(ok, 1200));
    }
  }
  async function verifyRef(ref, fetchFn = root.fetch.bind(root)) {
    const q = encodeURIComponent(ref.title);
    let r = { verdict: 'not_found', match: null, reasons: [] }, source = 'Crossref', errors = [];
    try {
      const j = await getJson(`${CROSSREF}?query.bibliographic=${q}&rows=8`, fetchFn);
      let items = ((j.message && j.message.items) || []).map(fromCrossref);
      // md가 저널(또는 학회)이라고 했는데 같은 제목의 그 종류가 상위 8건에 없으면 종류를 걸러 한 번 더 찾는다
      const want = venueKind(ref.venue);
      if (want && !items.some(c => kindOf(c) === want && ['exact', 'partial'].includes(compareTitle(ref.title, c.title).kind))) {
        try {
          const t = want === 'journal' ? 'journal-article' : 'proceedings-article';
          const j2 = await getJson(`${CROSSREF}?query.bibliographic=${q}&filter=type:${t}&rows=5`, fetchFn);
          items = items.concat(((j2.message && j2.message.items) || []).map(fromCrossref));
        } catch (_) { /* 첫 조회 결과로 판정 */ }
      }
      r = judge(ref, items);
    } catch (e) { errors.push('Crossref ' + e.message); }
    if (r.verdict === 'not_found') {
      try {
        const j = await getJson(`${OPENALEX}?search=${q}&per-page=8`, fetchFn);
        const o = judge(ref, (j.results || []).map(fromOpenAlex));
        if (o.verdict !== 'not_found') { r = o; source = 'OpenAlex'; }
      } catch (e) { errors.push('OpenAlex ' + e.message); }
    }
    // 두 곳 모두 조회 자체가 실패하면 "미발견"이 아니라 "확인 못 함" (지우지 않는다)
    if (r.verdict === 'not_found' && errors.length === 2) return { ...r, verdict: 'error', source: '', errors };
    return { ...r, source, errors };
  }

  // ---------- md에서 추천 문헌 줄 찾기 ----------
  function parseLine(line) {
    const q = line.match(/[“"]([^”"]{8,}?)[,.]?[”"]/);
    if (!q) return null;
    const before = line.slice(0, q.index).replace(/^\s*(?:[-*]\s+)?(?:\*\*더 알아보기:\*\*\s*)?/, '').replace(/,\s*$/, '');
    const after = line.slice(q.index + q[0].length);
    const mk = after.match(MARK);
    const ys = (mk ? after.slice(0, mk.index) : after).match(/\b(19[5-9]\d|20[0-4]\d)\b/g);
    const vm = after.replace(/^[,.\s]*/, '').replace(/\*/g, '').match(/^(?:in\s+)?(.+?)(?:,\s*(?:vol\.|no\.|pp\.|\d{4}|[A-Z][a-z]{2}\.?\s+\d{4})|\s\(|$)/);
    return { title: q[1].replace(/[,.]$/, ''), authors: before, year: ys ? +ys[ys.length - 1] : null, venue: vm ? vm[1].trim() : '' };
  }
  function findRefLines(md) {
    const out = [];
    md.split('\n').forEach((l, i) => { if (MARK.test(l)) { const p = parseLine(l); if (p) out.push({ line: i, ...p }); } });
    return out;
  }
  // IEEE 형식 서지 한 줄
  const initials = g => g.split(/[\s-]+/).filter(Boolean).map(x => x[0].toUpperCase() + '.').join(' ');
  // 저자가 맞으면 md의 저자 표기(이름 첫 글자 전부)를, Crossref 옛 제목이 깨져 있으면(I/SUB c/) md의 제목을 쓴다
  function cite(c, md) {
    const names = c.authors.map(a => (a.given ? initials(a.given) + ' ' : '') + a.family).filter(n => n.trim());
    let au = names.length > 6 ? names[0] + ' et al.' : names.length === 2 ? names.join(' and ') : names.length > 2 ? names.slice(0, -1).join(', ') + ', and ' + names.slice(-1) : (names[0] || '');
    if (md && md.authors && c.authorOk === true) au = md.authors;
    let title = c.title;
    if (md && md.title && /\/(?:SUB|SUP)\b/i.test(title)) title = md.title;
    const parts = [`${au}, "${title.replace(/(^|[\s(])-(?=\d)/g, '$1−')},"`];     // -40°C → −40°C
    if (c.venue) parts.push(c.venue + ',');
    if (c.volume) parts.push(`vol. ${c.volume},`);
    if (c.issue) parts.push(`no. ${c.issue},`);
    if (c.pages) parts.push(`pp. ${c.pages},`);
    parts.push(`${c.years[0] || ''}.`);
    if (c.doi) parts.push(`DOI: ${c.doi}`);
    return parts.join(' ');
  }

  // 처음 쓰기: checkRefs(md, externalRefs) → { md, results, counts }
  async function checkRefs(md, externalRefs = [], fetchFn) {
    const lines = md.split('\n');
    const found = findRefLines(md);
    // external_refs에만 있는 저자·연도로 빈칸을 채운다 (같은 제목끼리)
    for (const f of found) {
      const ex = externalRefs.find(e => compareTitle(e.title, f.title).kind === 'exact');
      if (ex) { if (!f.year && ex.year) f.year = ex.year; if (!f.authors && ex.authors) f.authors = [].concat(ex.authors).join(', '); }
    }
    const results = [];
    for (const f of found) {                                     // 순서대로 (API 예의상 동시에 보내지 않는다)
      const r = await verifyRef(f, fetchFn);
      const old = lines[f.line];
      const tail = (old.split(MARK)[1] || '').trim();            // "— 설명" 부분은 그대로 둔다
      if (r.verdict === 'exists' || r.verdict === 'mismatch') {
        const note = r.verdict === 'mismatch' ? ` · ${r.reasons.join('·')} 고침` : '';
        const lead = (old.match(/^\s*(?:[-*]\s+)?(?:\*\*더 알아보기:\*\*\s*)?/) || [''])[0] || '- ';   // "- " 또는 "**더 알아보기:** " 유지
        lines[f.line] = `${lead}${cite(r.match, f)} (reference list 밖, ${r.source} 확인${note})${tail ? ' ' + tail : ''}`;
      } else if (r.verdict === 'not_found') {
        lines[f.line] = null;                                    // 두 곳 모두 없음 → 지운다
      } else {
        lines[f.line] = old.replace(MARK, '(reference list 밖, 확인 못 함 — 조회 실패)');
      }
      results.push({ title: f.title, year: f.year, verdict: r.verdict, source: r.source, reasons: r.reasons,
        doi: r.match ? r.match.doi : '', foundTitle: r.match ? r.match.title : '', errors: r.errors });
    }
    // 지운 줄 때문에 비게 된 "더 알아보기:" 머리글도 지운다
    const kept = lines.filter(l => l !== null);
    const outLines = kept.filter((l, i) => !(/^\*\*더 알아보기:\*\*\s*$/.test(l) && !/^\s*[-*]\s/.test(kept[i + 1] || '')));
    const counts = { exists: 0, mismatch: 0, not_found: 0, error: 0 };
    results.forEach(r => counts[r.verdict]++);
    return { md: outLines.join('\n'), results, counts };
  }

  const api = { checkRefs, verifyRef, judge, compareTitle, numsMatch, titleNums, cleanTitle, tokens, parseLine, findRefLines, cite, fromCrossref, fromOpenAlex };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else Object.assign(root, api);
})(typeof window !== 'undefined' ? window : globalThis);
