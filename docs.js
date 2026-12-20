// docs.js — "자료" 탭: 지침 원문·README는 펼칠 때 불러오고, 예시는 examples/example.json이 있으면 채운다.
// 예시를 넣는 법: examples/ 폴더에 결과 md·pptx와 아래 형식의 example.json을 넣는다.
// { "paper": "논문 제목", "venue": "학회·저널, 연도", "note": "실행 버전·모델 등",
//   "md": "examples/파일이름_Learning_Path.md", "pptx": "examples/파일이름_Seminar.pptx" }
(() => {
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let prompts = null;
  async function load(src) {
    if (!prompts) {
      const r = await fetch('/api/prompts');
      if (!r.ok) throw new Error('지침을 불러오지 못했어요.');
      prompts = await r.json();
    }
    if (src === 'readme') {
      if (prompts.readme) return prompts.readme;
      // 서버에서 못 읽었으면 공개 저장소의 README를 읽는다
      const r = await fetch('https://raw.githubusercontent.com/Shim-MinKi/paper-seminar-web/main/README.md', { cache: 'no-store' });
      if (!r.ok) throw new Error('README를 불러오지 못했어요.');
      return r.text();
    }
    return src === 'prompt-md' ? prompts.md : prompts.slides;
  }
  document.querySelectorAll('details.doc').forEach(d => d.addEventListener('toggle', async () => {
    if (!d.open || d.dataset.loaded) return;
    const pre = d.querySelector('pre');
    try { pre.textContent = await load(d.dataset.src); d.dataset.loaded = '1'; }
    catch (e) { pre.textContent = e.message + ' 잠시 뒤 다시 열어 보세요.'; }
  }));

  (async () => {
    try {
      const r = await fetch('examples/example.json', { cache: 'no-store' });
      if (!r.ok) return;                                      // 아직 예시가 없으면 "준비 중" 그대로
      const ex = await r.json();
      document.getElementById('ex-input').innerHTML =
        `${esc(ex.paper || '')}${ex.venue ? `<br><span class="muted">${esc(ex.venue)}</span>` : ''}`;
      const links = [];
      if (ex.md) links.push(`<a href="${esc(ex.md)}" download>학습경로 md</a>`);
      if (ex.pptx) links.push(`<a href="${esc(ex.pptx)}" download>세미나 PPT</a>`);
      document.getElementById('ex-output').innerHTML =
        (links.join(' · ') || '준비 중') + (ex.note ? `<br><span class="muted">${esc(ex.note)}</span>` : '');
    } catch (_) { /* 예시 없음 */ }
  })();
})();
