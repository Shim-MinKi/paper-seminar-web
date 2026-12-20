// app.js — browser side: PDF 선택 → /api/generate (md) → /api/slides (md만 보고 슬라이드) → md + PPTX 다운로드
// 브라우저에서 AI 없이: 그림·표·수식 잘라내기(figs.js), md 수치 원문 대조(numcheck.js)
(() => {
  const MAX = 3 * 1024 * 1024;
  const $ = id => document.getElementById(id);
  let file = null, result = null, pptBlob = null, mdBlob = null, baseName = 'paper';

  // ---------- 화면 상태 ----------
  function setStatus(kind, msg) { const s = $('status'); s.className = 'status ' + (kind || ''); s.textContent = msg || ''; }
  function step(k, st) {
    $('steps').hidden = false;
    document.querySelectorAll('#steps li').forEach(li => {
      if (li.dataset.k === k) li.className = st;
    });
  }
  function resetSteps() { document.querySelectorAll('#steps li').forEach(li => li.className = ''); }

  function pick(f) {
    result = null; $('result').hidden = true; $('check').hidden = true; $('refs').hidden = true; setStatus(); resetSteps(); $('steps').hidden = true;
    if (!f) return;
    const isPdf = f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
    if (!isPdf) { file = null; $('go').disabled = true; $('fileinfo').textContent = ''; return setStatus('err', 'PDF 파일만 올릴 수 있어요.'); }
    if (f.size > MAX) { file = null; $('go').disabled = true; $('fileinfo').textContent = '';
      return setStatus('err', `파일이 ${(f.size / 1048576).toFixed(1)} MB예요. 3 MB 이하 PDF만 받을 수 있어요.`); }
    file = f;
    baseName = f.name.replace(/\.pdf$/i, '').replace(/[^\w가-힣.-]+/g, '_').slice(0, 60) || 'paper';
    $('fileinfo').textContent = `선택한 파일: ${f.name} (${(f.size / 1048576).toFixed(2)} MB)`;
    $('go').disabled = false;
  }

  const drop = $('drop'), input = $('file');
  drop.addEventListener('click', () => input.click());
  drop.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') input.click(); });
  input.addEventListener('change', () => pick(input.files[0]));
  drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); pick(e.dataTransfer.files[0]); });

  const toB64 = f => new Promise((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(',')[1]);
    r.onerror = () => no(new Error('파일을 읽지 못했어요.'));
    r.readAsDataURL(f);
  });

  // ---------- 실행 ----------
  $('go').addEventListener('click', async () => {
    if (!file) return;
    $('go').disabled = true; $('model').disabled = true; $('result').hidden = true; resetSteps();
    const t0 = Date.now();
    const timer = setInterval(() => setStatus('run', `처리 중… ${Math.round((Date.now() - t0) / 1000)}초 (다시 누를 필요 없어요)`), 1000);
    const model = $('model').value;
    const post = async (url, payload) => {
      const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      let j;
      try { j = await r.json(); } catch (_) { throw new Error(r.status === 504 ? `5분 안에 끝나지 않았어요. 위에서 다른 모델을 고르거나 더 짧은 논문으로 시도해 보세요.` : `서버 응답을 읽지 못했어요 (${r.status}). 잠시 뒤 다시 시도해 주세요.`); }
      if (!r.ok) throw new Error(j.error ? j.error.message : `서버 오류 (${r.status})`);
      return j;
    };
    try {
      step('upload', 'now');
      const b64 = await toB64(file);
      step('upload', 'ok'); step('md', 'now'); step('figs', 'now');
      // 그림 추출은 AI 단계와 동시에 브라우저에서 돈다. 실패해도 PPT는 그림 자리 표시로 만든다.
      const figJob = (async () => {
        const buf = new Uint8Array(await file.arrayBuffer());
        const figs = await window.extractFigures(window.pdfjsLib, buf);
        for (const f of figs) {
          f.data = f.canvas.toDataURL('image/png'); f.canvas = null;
          for (const k of ['art', 'cap']) if (f[k]) { f[k].data = f[k].canvas.toDataURL('image/png'); f[k].canvas = null; }
        }
        return figs;
      })().then(f => { step('figs', 'ok'); return f; }, e => { console.warn(e); step('figs', 'fail'); return []; });
      // 1단계: PDF → md
      const j = await post('/api/generate', { pdf_base64: b64, filename: file.name, model });
      step('md', 'ok'); step('check', 'now');
      // md의 숫자+단위를 원문과 대조하고, 원문 값이 하나로 정해지는 부호·배율 오류는 원문대로 고친다 (AI 사용 안 함)
      let md = j.md, mdFix = null;
      try {
        mdFix = await window.fixText(window.pdfjsLib, new Uint8Array(await file.arrayBuffer()), j.md);
        md = mdFix.text;
        // 원문에 없는 배율 표현(N배·N-fold): 괄호 안 것은 지우고 문장 속 것은 화면에 알린다
        mdFix.ratio = window.fixRatios(md, mdFix.pages);
        md = mdFix.ratio.text;
        // 표 칸·본문의 부호를 원문(참고문헌 제외) 글자층과 대조해, 원문 부호가 한 가지로 정해질 때만 고친다
        mdFix.table = window.fixTableSigns(md, mdFix.pages);
        md = mdFix.table.text;
        // 쪽 범위는 PDF 쪽 번호와 쪽수로 고정한다 (AI가 끝 쪽을 짐작해 실행마다 달라지지 않게). PPT 표지에도 같은 값
        mdFix.pp = window.fixPageRange(md, mdFix.pages, j.bib && j.bib.pages);
        md = mdFix.pp.text;
        if (mdFix.pp.range && j.bib) {
          const [p0, p1] = mdFix.pp.range;
          j.bib.pages = /\d+\s*[-–—~]\s*\d+/.test(j.bib.pages || '') ? j.bib.pages.replace(/(\d+)(\s*[-–—~]\s*)(\d+)/, `${p0}$2${p1}`) : `${p0}-${p1}`;
        }
        const a = mdFix.after, look = a.counts.CHECK + a.counts['NUM-ONLY'] + a.counts.MISSING;
        md = md.replace('(AI 초안 — 수치와 그림 번호는 원문과 대조할 것)',
          `(AI 초안 · 숫자+단위 ${a.total}개 원문 대조, 자동 수정 ${mdFix.fixes.length + mdFix.table.fixes.length + mdFix.pp.fixes.length}개 · 표·그림 안의 값 ${look}개와 그림 번호는 원문 확인)`);
        step('check', 'ok');
      } catch (e) { console.warn(e); step('check', 'fail'); }
      setMd(md);
      step('slides', 'now'); step('refs', 'now');
      // 추천 문헌 실존 확인: 슬라이드 단계와 동시에 (슬라이드는 참고문헌을 쓰지 않는다). 끝나면 md를 확인된 서지로 바꾼다.
      let refs = null;
      const refJob = window.checkRefs(md, j.external_refs || [])
        .then(r => {
          refs = r;
          const ok = r.counts.exists + r.counts.mismatch;
          if (r.results.length) md = r.md.replace(/(\(AI 초안 · [^)\n]*?)\)/, `$1 · reference list 밖 추천 문헌 ${r.results.length}편 중 ${ok}편 Crossref·OpenAlex 확인${r.counts.not_found ? `, ${r.counts.not_found}편 삭제` : ''}${r.counts.error ? `, ${r.counts.error}편 조회 실패` : ''})`);
          setMd(md); step('refs', 'ok');
        },
              e => { console.warn(e); step('refs', 'fail'); });
      // 2단계: 고친 md만 보고 슬라이드 계획 (논문 PDF는 보내지 않는다)
      let s;
      // 슬라이드 AI에는 참고문헌 목록과 "더 알아보기" 추천 문헌을 빼고 보낸다. 슬라이드는 이 논문 본문만 쓰므로,
      // 다른 논문 제목의 표현이 이 논문의 결과처럼 섞여 들어갈 길을 처음부터 막는다.
      const mdSlides = md.split(/\n#+\s*(?:\d+\.\s*)?(?:참고\s*문헌|References)(?=[\s(]|$)/i)[0]
        .replace(/\*\*더 알아보기:?\*\*:?[^\n]*\n(?:[ \t]*[-*][^\n]*\n?)*/g, '');
      try { s = await post('/api/slides', { md: mdSlides, model }); }
      catch (e) { await refJob; showCheck(mdFix, null); showRefs(refs); $('dl-ppt').disabled = true; $('result').hidden = false; throw new Error('md는 완성됐어요 (아래에서 내려받을 수 있어요). 슬라이드 단계에서 문제가 생겼어요: ' + e.message); }
      step('slides', 'ok'); step('ppt', 'now');
      // 슬라이드 제목·키워드의 숫자는 고친 md와 대조해 md 값으로 맞춘다 (슬라이드는 md만 보고 만들므로 기준은 md).
      // md에 없는 값은 건드리지 않는다.
      let pptFix = null;
      if (mdFix) {
        try {
          const lines = s.slides.flatMap(x => [x.title, ...(x.keywords || [])]).map(t => window.tex2uni ? window.tex2uni(t) : t);
          pptFix = await window.fixLinesByMd(lines, md);
          const sg = window.fixLineSigns(pptFix.lines, mdFix.pages, md);   // 부호 붙은 값은 원문 부호와도 맞춘다
          pptFix.lines = sg.lines;
          pptFix.fixes.push(...sg.fixes.map(f => ({ from: f.from, to: f.to, note: '원문·md 표 부호로', pages: [] })));
          pptFix.ratioDropped = [];
          let i = 0;
          for (const x of s.slides) {
            x.title = pptFix.lines[i++];
            x.keywords = (x.keywords || []).map(() => pptFix.lines[i++]);
            const d = window.dropRatioLines(x.keywords, mdFix.pages);     // 원문에 없는 배율 표현이 든 키워드 줄은 뺀다
            x.keywords = d.lines; pptFix.ratioDropped.push(...d.dropped);
          }
          // 마지막으로, 키워드의 값(숫자+단위)이 md의 한 문장·표 한 줄·표 한 열 안에 함께 있는지 본다. 없으면 그 줄을 뺀다.
          pptFix.srcDropped = window.checkSources(s.slides, md);
        } catch (e) { console.warn(e); pptFix = null; }
      }
      showCheck(mdFix, pptFix);
      await refJob; showRefs(refs);
      result = { ...j, md, slides: s.slides };
      const figs = await figJob;
      pptBlob = await window.buildPptx(result, figs);
      $('dl-ppt').disabled = false;
      step('ppt', 'ok');
      clearInterval(timer);
      const sec = x => Math.round(x / 1000);
      setStatus('done', `완료 (${sec(Date.now() - t0)}초: md ${sec(j.elapsed_ms)}초 + 슬라이드 ${sec(s.elapsed_ms)}초). 아래에서 두 파일을 내려받으세요.`);
      $('meta').textContent = `모델: ${j.model}${s.model !== j.model ? ' / ' + s.model : ''} · 슬라이드 ${s.slides.length + 4}장 · 잘라낸 그림·표 ${figs.filter(f => f.kind !== 'eq').length}개, 수식 ${figs.filter(f => f.kind === 'eq').length}개 ${refs && refs.results.length ? ` · reference list 밖 추천 문헌 ${refs.results.length}편 (확인 ${refs.counts.exists + refs.counts.mismatch}${refs.counts.not_found ? ` · 삭제 ${refs.counts.not_found}` : ''}${refs.counts.error ? ` · 조회 실패 ${refs.counts.error}` : ''})` : ''}`;
      $('result').hidden = false;
    } catch (e) {
      clearInterval(timer);
      document.querySelectorAll('#steps li.now').forEach(li => li.className = 'fail');
      setStatus('err', e.message + '\n선택한 파일은 그대로 남아 있어요. [정리 시작]을 다시 누르면 돼요.');
    } finally {
      $('go').disabled = !file; $('model').disabled = false;
    }
  });

  function setMd(text) {
    mdBlob = new Blob([text], { type: 'text/markdown;charset=utf-8' });
    $('preview').textContent = text;
  }

  // ---------- 추천 문헌 확인 결과 ----------
  const VERDICT = { exists: ['확인', 'ok'], mismatch: ['고침', 'warn'], not_found: ['삭제', 'bad'], error: ['조회 실패', 'warn'] };
  function showRefs(r) {
    if (!r || !r.results.length) { $('refs').hidden = true; return; }
    const c = r.counts;
    $('refs-sum').innerHTML = `reference list 밖 추천 문헌 ${r.results.length}편 · 확인 <b class="ok">${c.exists}</b> · 고침 ${c.mismatch} · 삭제 ${c.not_found}` +
      (c.error ? ` · 조회 실패 ${c.error} (md에 "확인 못 함"으로 남김)` : '') +
      (c.not_found ? ` <span class="muted">(Crossref·OpenAlex 어디에도 없는 문헌은 md에서 지웠어요)</span>` : '');
    $('refs-list').innerHTML = r.results.map(x => `<tr><td><span class="tag ${VERDICT[x.verdict][1]}">${VERDICT[x.verdict][0]}</span></td>` +
      `<td>${esc(x.foundTitle && !/\/(?:SUB|SUP)\b/i.test(x.foundTitle) ? x.foundTitle : x.title)}${x.year ? ` (${x.year})` : ''}${x.verdict === 'mismatch' ? ` <span class="muted">— ${esc(x.reasons.join('·'))}를 확인된 값으로</span>` : ''}` +
      `${x.doi ? ` · <a href="https://doi.org/${esc(x.doi)}" target="_blank" rel="noopener">DOI</a> <span class="muted">(${x.source})</span>` : ''}</td></tr>`).join('');
    $('refs').hidden = false;
  }

  // ---------- 수치 대조 결과 ----------
  // 결론을 먼저: "원문과 다른 값 없음 · 자동 수정 n개". 표·그림 안의 값은 개수만 보이고 목록은 접어 둔다.
  const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  const pg = p => (p && p.length ? ` <span class="muted">(원문 p.${p.join(', ')})</span>` : '');
  function showCheck(mdFix, pptFix) {
    if (!mdFix) { $('check').hidden = true; return; }
    const a = mdFix.after;
    const left = a.items.filter(i => i.status.endsWith('MISMATCH'));
    const look = a.items.filter(i => ['CHECK', 'NUM-ONLY', 'MISSING'].includes(i.status));
    const fixes = [...mdFix.fixes.map(f => ({ ...f, where: 'md' })), ...((pptFix && pptFix.fixes) || []).map(f => ({ ...f, where: 'PPT' }))];
    const ratioLeft = (mdFix.ratio && mdFix.ratio.left) || [];
    left.push(...ratioLeft.map(r => ({ text: r.text, note: `원문에 없는 배율 표현 (AI가 계산한 값일 수 있음) · "${r.line}"`, pages: [] })));
    if (mdFix.pp) fixes.push(...mdFix.pp.fixes.map(f => ({ where: 'md', from: f.from, to: f.to + ' (PDF 쪽 번호·쪽수)', pages: [] })));
    if (mdFix.table) fixes.push(...mdFix.table.fixes.map(f => ({ where: 'md', from: f.from, to: f.to + ' (부호)', pages: [] })));
    if (mdFix.ratio) fixes.push(...mdFix.ratio.removed.map(t => ({ where: 'md', from: t, to: '(지움 — 원문에 없는 배율 표현)', pages: [] })));
    if (pptFix && pptFix.srcDropped && pptFix.srcDropped.trimmed) fixes.push(...pptFix.srcDropped.trimmed.map(t => ({ where: 'PPT', from: t.from, to: t.to, note: 'md 한 곳에서 함께 찾지 못한 괄호 조건을 뗌', pages: [] })));
    if (pptFix && pptFix.srcDropped) fixes.push(...pptFix.srcDropped.map(t => ({ where: 'PPT', from: t, to: '(키워드 줄 뺌 — md의 한 문장·표의 한 줄이나 한 열에서 이 값들을 함께 찾지 못함)', pages: [] })));
    if (pptFix && pptFix.ratioDropped) fixes.push(...pptFix.ratioDropped.map(t => ({ where: 'PPT', from: t, to: '(키워드 줄 뺌 — 원문에 없는 배율 표현)', pages: [] })));
    const nm = mdFix.fixes.length + ((mdFix.ratio && mdFix.ratio.removed.length) || 0) + ((mdFix.table && mdFix.table.fixes.length) || 0) + ((mdFix.pp && mdFix.pp.fixes.length) || 0), np = pptFix ? pptFix.fixes.length + (pptFix.ratioDropped || []).length : 0;
    $('check-sum').innerHTML = (left.length
      ? `<b class="bad">원문과 다른 값 ${left.length}개</b>가 남았어요 (자동으로 고치지 못한 값). 아래 값만 직접 확인하세요.`
      : `<b class="ok">✓ 원문과 다른 값 없음</b>`) +
      ` · 숫자+단위 ${a.total}개 대조 · 자동 수정 md ${nm}개${pptFix ? `, PPT ${np}개` : ''}`;
    $('check-bad').innerHTML = left.map(it => `<tr><td>${esc(it.text)}</td><td>${esc(it.note)}${pg(it.pages)}</td></tr>`).join('');
    $('check-fixed').hidden = !fixes.length;
    $('check-fixed-sum').textContent = `고친 내용 ${fixes.length}개 보기`;
    $('check-fixed-list').innerHTML = fixes.map(f => `<tr><td>${f.where}</td><td>${esc(f.from)} → <b>${esc(f.to)}</b>${f.where === 'md' ? pg(f.pages) : f.to.startsWith('(') ? '' : ` <span class="muted">(${f.note || 'md 값으로'})</span>`}</td></tr>`).join('');
    $('check-more').hidden = !look.length;
    $('check-more-sum').textContent = `텍스트로 대조할 수 없는 값 ${look.length}개 보기 (표·그림 안의 값 — 발표 전에 원문 확인)`;
    $('check-list').innerHTML = look.map(it => `<tr><td>${esc(it.text)}</td><td>${it.status === 'MISSING' ? '원문 텍스트에 없음' : it.status === 'CHECK' ? esc(it.note || '표에만 있는 값') : '숫자는 있으나 단위가 붙어 있지 않음'}${pg(it.pages)}</td></tr>`).join('');
    $('check').hidden = false;
  }

  function save(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  $('dl-md').addEventListener('click', () => mdBlob && save(mdBlob, `${baseName}_Learning_Path.md`));
  $('dl-ppt').addEventListener('click', () => pptBlob && save(pptBlob, `${baseName}_Seminar.pptx`));
  $('again').addEventListener('click', () => { input.value = ''; file = null; $('fileinfo').textContent = ''; $('go').disabled = true;
    $('result').hidden = true; $('check').hidden = true; $('refs').hidden = true; $('steps').hidden = true; setStatus(); window.scrollTo(0, 0); });

})();
