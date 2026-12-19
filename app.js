// app.js — browser side: PDF 선택 → /api/generate (md) → /api/slides (md만 보고 슬라이드) → md + PPTX 다운로드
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
    result = null; $('result').hidden = true; setStatus(); resetSteps(); $('steps').hidden = true;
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
        for (const f of figs) { f.data = f.canvas.toDataURL('image/png'); f.canvas = null; }
        return figs;
      })().then(f => { step('figs', 'ok'); return f; }, e => { console.warn(e); step('figs', 'fail'); return []; });
      // 1단계: PDF → md
      const j = await post('/api/generate', { pdf_base64: b64, filename: file.name, model });
      mdBlob = new Blob([j.md], { type: 'text/markdown;charset=utf-8' });
      $('preview').textContent = j.md;
      step('md', 'ok'); step('slides', 'now');
      // 2단계: md만 보고 슬라이드 계획 (논문 PDF는 보내지 않는다)
      let s;
      try { s = await post('/api/slides', { md: j.md, model }); }
      catch (e) { $('dl-ppt').disabled = true; $('result').hidden = false; throw new Error('md는 완성됐어요 (위에서 내려받을 수 있어요). 슬라이드 단계에서 문제가 생겼어요: ' + e.message); }
      step('slides', 'ok'); step('ppt', 'now');
      result = { ...j, slides: s.slides };
      const figs = await figJob;
      pptBlob = await window.buildPptx(result, figs);
      $('dl-ppt').disabled = false;
      step('ppt', 'ok');
      clearInterval(timer);
      const sec = x => Math.round(x / 1000);
      setStatus('done', `완료 (${sec(Date.now() - t0)}초: md ${sec(j.elapsed_ms)}초 + 슬라이드 ${sec(s.elapsed_ms)}초). 아래에서 두 파일을 내려받으세요.`);
      $('meta').textContent = `모델: ${j.model}${s.model !== j.model ? ' / ' + s.model : ''} · 슬라이드 ${s.slides.length + 4}장 · 잘라낸 그림·표 ${figs.filter(f => f.kind !== 'eq').length}개, 수식 ${figs.filter(f => f.kind === 'eq').length}개 · reference list 밖 추천 문헌 ${j.external_refs.length}편 (확인 전)`;
      $('result').hidden = false;
    } catch (e) {
      clearInterval(timer);
      document.querySelectorAll('#steps li.now').forEach(li => li.className = 'fail');
      setStatus('err', e.message + '\n선택한 파일은 그대로 남아 있어요. [정리 시작]을 다시 누르면 돼요.');
    } finally {
      $('go').disabled = !file; $('model').disabled = false;
    }
  });

  function save(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  $('dl-md').addEventListener('click', () => mdBlob && save(mdBlob, `${baseName}_Learning_Path.md`));
  $('dl-ppt').addEventListener('click', () => pptBlob && save(pptBlob, `${baseName}_Seminar.pptx`));
  $('again').addEventListener('click', () => { input.value = ''; file = null; $('fileinfo').textContent = ''; $('go').disabled = true;
    $('result').hidden = true; $('steps').hidden = true; setStatus(); window.scrollTo(0, 0); });

})();
