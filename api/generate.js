// POST /api/generate   { pdf_base64, filename }
// Sends the paper PDF to Gemini with the paper-seminar-ppt instructions and returns
// { md, bib, slides, external_refs, model, elapsed_ms }.
// The PDF is not stored anywhere: it lives only in this request.

const MAX_PDF_BYTES = 3 * 1024 * 1024;        // Vercel request body limit is 4.5 MB (base64 adds 33%)
// 시험용 모델 선택(?model=)은 무료 등급 모델만 허용한다. 평소에는 GEMINI_MODEL을 쓴다.
const ALLOWED_MODELS = ['gemini-4-hydrogen', 'gemini-3.8-flash', 'gemini-helium'];

const PROMPT = `너는 회로 분야 논문 세미나 준비를 돕는 조교다. 첨부한 논문 PDF 하나만 근거로 아래 두 가지를 만든다.
논문 PDF가 유일한 정답지다. 논문에 없는 수치·주장·인과관계를 만들지 않는다. 논문이 "probably"라고 한 것은 추정으로 적는다.

[1] md — 한국어 학습경로 문서 (마크다운 문자열 하나)
먼저 PDF에서 서지, 모든 Figure·Table 번호와 캡션, 식 번호, reference list, 측정 수치(페이지 포함)를 확인한 뒤 쓴다.
구조는 정확히 다음을 따른다.

# [논문 제목] – 학습 경로
**저자** / **출판처, 권·호·쪽** / **연도** / **DOI** (모르면 "미확인")

## 1. 논문 한눈에
이 논문이 푸는 문제 · 핵심 아이디어 · 결과를 몇 줄로. 초록을 그대로 옮기지 않는다.

## 2. 배경지식 — 이 논문을 읽기 전에
논문이 설명 없이 전제하는 교과서 수준의 원리 3~5개, 기초부터 순서대로.
### 2.1 [이름] (Fig. N, 식 (M))
설명: 무엇인지, 어떻게 동작하는지, 이 논문에서 왜 필요한지를 이어지는 글로.
**더 알아보기:** 저자, "제목," 저널/학회, vol., no., pp., 연도. (논문 [n]) — 무엇을 얻을 수 있는지 한 줄

## 3. 논문의 핵심 개념 — 논문 흐름 순서대로
논문이 전개하는 순서대로 3~6개. 형식은 2와 같다.

## 4. 측정 결과
핵심 성능과 전후 비교를 "A → B (p.N)"처럼 페이지와 함께. 측정 조건의 특이사항. 비교표가 있으면 원문 그대로.

## 5. Figure·수식 색인 (슬라이드 목록)
| Figure | 캡션 제목 (원문) | 페이지 | md 항목 | 발표 섹션 | 함께 쓸 식 |
논문의 모든 Figure와 Table을 빠짐없이 넣는다. 발표 섹션은 Key Concept / Motivation / Implementation / Results 중 하나.

## 6. 참고문헌 (논문 reference list 원문)
reference list를 원문 그대로 옮긴다.

규칙
- 항목 제목 옆 Figure는 그 개념을 직접 보여주는 것만, 최대 2개. 부분 그림이 핵심이면 Fig. 3(b)처럼.
- 식은 번호만 적는다. 식을 글로 다시 풀어 쓰지 않는다 (분자·분모·부호가 뒤바뀐다).
- 수치는 원문의 부호(−, ±)와 단위 접두어(μ, m, n 등)를 그대로 쓴다. 단위 앞에는 띄어쓰기 한 칸 (예: 55 μA, −40 °C).
- 용어는 문서 전체에서 하나로 통일한다.
- "더 알아보기"는 논문 reference list에 있는 문헌을 우선 쓰고 (논문 [n])으로 표시한다.
  개념 이해에 꼭 필요하면 reference list 밖 문헌도 넣되, 그 문헌은 external_refs에도 똑같이 적는다.
  reference list 밖 문헌의 DOI·권·쪽은 확실하지 않으면 비워 둔다. 지어내지 않는다.

[2] slides — 영어 세미나 슬라이드 계획
md의 5. 색인 순서와 배정을 그대로 따른다. Figure 하나당 슬라이드 하나가 기준이다.
섹션 순서: Key Concept → Motivation → Implementation → Results.
최소 분량: Key Concept ≥1, Motivation ≥2 (근거 + Problem Statement), Implementation ≥ 핵심 기여 수, Results = 측정 Figure 전부 + 비교표.
- title: 짧은 영어 제목
- figure: 이 슬라이드에 넣을 그림 번호 하나 ("Fig. 3", "Table 1") 또는 빈 문자열
- figure_page: 그 그림이 있는 PDF 페이지 번호 (모르면 0)
- keywords: 짧은 영어 명사구 3~6줄. 완전한 문장 금지. 소제목은 그대로, 하위 항목은 "- "로 시작.
  "Fig. N: 설명" 줄을 쓰지 않는다. 수치는 md에 있는 것만, 전후 비교는 "A → B".
  아래첨자는 V_{BE}, 윗첨자는 mm^{2} 형식. 각 섹션 마지막 슬라이드의 마지막 줄은 "→ 결론" 형태.
- equations: 함께 볼 식 번호 목록 (예: ["(3)"])

[3] external_refs — md에 넣은 reference list 밖 문헌 전부 (없으면 빈 배열). 실존 여부는 웹에서 Crossref로 따로 확인한다.
[4] bib — 이 논문의 서지 (title, authors, venue, year, pages, doi). 모르는 값은 빈 문자열.`;

const SCHEMA = {
  type: 'OBJECT',
  properties: {
    bib: {
      type: 'OBJECT',
      properties: {
        title: { type: 'STRING' }, authors: { type: 'STRING' }, venue: { type: 'STRING' },
        year: { type: 'STRING' }, pages: { type: 'STRING' }, doi: { type: 'STRING' },
      },
      required: ['title', 'authors', 'venue', 'year'],
    },
    md: { type: 'STRING' },
    slides: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          section: { type: 'STRING', enum: ['Key Concept', 'Motivation', 'Implementation', 'Results'] },
          title: { type: 'STRING' },
          figure: { type: 'STRING' },
          figure_page: { type: 'INTEGER' },
          keywords: { type: 'ARRAY', items: { type: 'STRING' } },
          equations: { type: 'ARRAY', items: { type: 'STRING' } },
        },
        required: ['section', 'title', 'figure', 'keywords'],
      },
    },
    external_refs: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          md_section: { type: 'STRING' }, title: { type: 'STRING' },
          authors: { type: 'ARRAY', items: { type: 'STRING' } },
          year: { type: 'INTEGER' }, venue: { type: 'STRING' },
          volume: { type: 'STRING' }, issue: { type: 'STRING' }, pages: { type: 'STRING' }, doi: { type: 'STRING' },
        },
        required: ['title', 'authors', 'year'],
      },
    },
  },
  required: ['bib', 'md', 'slides', 'external_refs'],
};

function fail(res, status, code, message) {
  res.status(status).json({ error: { code, message } });
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return fail(res, 405, 'method', 'POST로만 요청할 수 있어요.');
  const key = process.env.GEMINI_API_KEY;
  if (!key || !process.env.GEMINI_MODEL) return fail(res, 500, 'config', '서버 설정(GEMINI_API_KEY, GEMINI_MODEL)이 비어 있어요. 관리자에게 알려 주세요.');

  let body;
  try { body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {}); }
  catch (_) { return fail(res, 400, 'bad_json', '요청 형식이 올바르지 않아요.'); }
  let model = process.env.GEMINI_MODEL;
  if (body.model) {
    if (!ALLOWED_MODELS.includes(body.model)) return fail(res, 400, 'model', `허용되지 않은 모델이에요. 가능한 모델: ${ALLOWED_MODELS.join(', ')}`);
    model = body.model;
  }
  const b64 = body.pdf_base64;
  if (!b64 || typeof b64 !== 'string') return fail(res, 400, 'no_pdf', 'PDF 파일이 비어 있어요.');
  const bytes = Math.floor(b64.length * 3 / 4);
  if (bytes > MAX_PDF_BYTES) return fail(res, 413, 'too_large', `PDF가 ${(bytes / 1048576).toFixed(1)} MB예요. 3 MB 이하만 받을 수 있어요.`);
  if (!Buffer.from(b64.slice(0, 16), 'base64').toString('latin1').startsWith('%PDF')) {
    return fail(res, 415, 'not_pdf', 'PDF 파일이 아니에요. 논문 PDF를 올려 주세요.');
  }

  const t0 = Date.now();
  const request = JSON.stringify({
    contents: [{ role: 'user', parts: [{ inlineData: { mimeType: 'application/pdf', data: b64 } }, { text: PROMPT }] }],
    generationConfig: { responseMimeType: 'application/json', responseSchema: SCHEMA, temperature: 0.2 },
  });
  const call = m => fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`,
    { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: request });
  const sleep = ms => new Promise(ok => setTimeout(ok, ms));

  // 503(사용량 폭주)·500은 잠시 뒤 다시 시도하고, 그래도 안 되면 예비 모델로 바꾼다.
  // 시험용으로 모델을 직접 고른 경우(?model=)에는 바꾸지 않는다.
  const fallback = process.env.GEMINI_FALLBACK_MODEL || 'gemini-3.8-flash';
  const plan = [model, model, model];
  if (!body.model && fallback !== model) plan.push(fallback, fallback);
  const tries = [];
  let r, text = '';
  for (let i = 0; i < plan.length; i++) {
    if (i > 0) await sleep(plan[i] === plan[i - 1] ? 4000 * i : 1000);
    try { r = await call(plan[i]); } catch (e) { r = null; }
    text = r ? await r.text() : '';
    tries.push(`${plan[i]}:${r ? r.status : 'network'}`);
    if (r && r.ok) { model = plan[i]; break; }
    if (r && ![500, 503].includes(r.status)) break;          // 400·429 등은 다시 해도 같다
    if (Date.now() - t0 > 200000) break;                      // Vercel 300초 제한 안에서 끝낸다
  }
  if (!r) return fail(res, 502, 'network', 'AI 서버에 연결하지 못했어요. 잠시 뒤 다시 시도해 주세요.');
  if (!r.ok) {
    if (r.status === 429) return fail(res, 429, 'quota', '무료 사용 한도에 걸렸어요. 1분 뒤(일일 한도라면 다음 날) 다시 시도해 주세요.');
    if (r.status === 503) return fail(res, 503, 'busy', `AI 모델 사용자가 몰려 응답하지 못했어요 (시도: ${tries.join(', ')}). 몇 분 뒤 다시 시도해 주세요.`);
    let detail = '';
    try { detail = JSON.parse(text).error.message; } catch (_) { detail = text.slice(0, 200); }
    return fail(res, 502, 'ai_error', `AI 응답 오류 (${r.status}): ${detail}`);
  }
  let out;
  try {
    const j = JSON.parse(text);
    const cand = (j.candidates || [])[0];
    if (!cand || !cand.content) return fail(res, 502, 'ai_empty', `AI가 결과를 주지 않았어요 (사유: ${cand ? cand.finishReason : '없음'}).`);
    out = JSON.parse(cand.content.parts.map(p => p.text || '').join(''));
  } catch (e) {
    return fail(res, 502, 'ai_format', 'AI 결과의 형식이 올바르지 않아요. 다시 시도해 주세요.');
  }
  if (!out.md || !Array.isArray(out.slides) || !out.slides.length) {
    return fail(res, 502, 'ai_incomplete', 'AI 결과에 md나 슬라이드가 빠져 있어요. 다시 시도해 주세요.');
  }
  res.status(200).json({ ...out, model, tries, elapsed_ms: Date.now() - t0 });
}
