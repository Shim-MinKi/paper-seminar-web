// 공통: Gemini 호출, 재시도·예비 모델, 오류 응답. (밑줄로 시작하는 파일은 Vercel이 주소로 열지 않는다)

// 시험용 모델 선택(?model=)은 무료 등급 모델만 허용한다. 평소에는 GEMINI_MODEL을 쓴다.
export const ALLOWED_MODELS = ['gemini-4-hydrogen', 'gemini-3.8-flash', 'gemini-helium'];

export function fail(res, status, code, message) {
  res.status(status).json({ error: { code, message } });
}

export function readBody(req) {
  if (typeof req.body === 'string') return JSON.parse(req.body || '{}');
  return req.body || {};
}

// 사용할 모델을 정한다. 실패하면 { error: [status, code, message] }
export function pickModel(body) {
  if (!process.env.GEMINI_API_KEY || !process.env.GEMINI_MODEL) {
    return { error: [500, 'config', '서버 설정(GEMINI_API_KEY, GEMINI_MODEL)이 비어 있어요. 관리자에게 알려 주세요.'] };
  }
  if (body.model) {
    if (!ALLOWED_MODELS.includes(body.model)) {
      return { error: [400, 'model', `허용되지 않은 모델이에요. 가능한 모델: ${ALLOWED_MODELS.join(', ')}`] };
    }
    return { model: body.model, fixed: true };
  }
  return { model: process.env.GEMINI_MODEL, fixed: false };
}

const sleep = ms => new Promise(ok => setTimeout(ok, ms));

// parts: Gemini contents parts, schema: responseSchema
// 503(사용량 폭주)·500은 잠시 뒤 다시 시도하고, 그래도 안 되면 예비 모델로 바꾼다.
// 모델을 직접 고른 경우(fixed)에는 바꾸지 않는다.
// 반환: { ok: true, data, model, tries } 또는 { ok: false, status, code, message, tries }
export async function generate({ parts, schema, model, fixed, budgetMs = 200000 }) {
  const key = process.env.GEMINI_API_KEY;
  const t0 = Date.now();
  const request = JSON.stringify({
    contents: [{ role: 'user', parts }],
    generationConfig: { responseMimeType: 'application/json', responseSchema: schema, temperature: 0.2 },
  });
  const fallback = process.env.GEMINI_FALLBACK_MODEL || 'gemini-3.8-flash';
  const plan = [model, model, model];
  if (!fixed && fallback !== model) plan.push(fallback, fallback);
  const tries = [];
  let r = null, text = '';
  for (let i = 0; i < plan.length; i++) {
    if (i > 0) await sleep(plan[i] === plan[i - 1] ? 4000 * i : 1000);
    try {
      r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(plan[i])}:generateContent`,
        { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: request });
    } catch (e) { r = null; }
    text = r ? await r.text() : '';
    tries.push(`${plan[i]}:${r ? r.status : 'network'}`);
    if (r && r.ok) { model = plan[i]; break; }
    if (r && ![500, 503].includes(r.status)) break;         // 400·429 등은 다시 해도 같다
    if (Date.now() - t0 > budgetMs) break;                   // Vercel 300초 제한 안에서 끝낸다
  }
  if (!r) return { ok: false, status: 502, code: 'network', message: 'AI 서버에 연결하지 못했어요. 잠시 뒤 다시 시도해 주세요.', tries };
  if (!r.ok) {
    if (r.status === 429) return { ok: false, status: 429, code: 'quota', message: '무료 사용 한도에 걸렸어요. 1분 뒤(일일 한도라면 다음 날) 다시 시도해 주세요.', tries };
    if (r.status === 503) return { ok: false, status: 503, code: 'busy', message: `AI 모델 사용자가 몰려 응답하지 못했어요 (시도: ${tries.join(', ')}). 몇 분 뒤 다시 시도해 주세요.`, tries };
    let detail = '';
    try { detail = JSON.parse(text).error.message; } catch (_) { detail = text.slice(0, 200); }
    return { ok: false, status: 502, code: 'ai_error', message: `AI 응답 오류 (${r.status}): ${detail}`, tries };
  }
  try {
    const j = JSON.parse(text);
    const cand = (j.candidates || [])[0];
    if (!cand || !cand.content) return { ok: false, status: 502, code: 'ai_empty', message: `AI가 결과를 주지 않았어요 (사유: ${cand ? cand.finishReason : '없음'}).`, tries };
    const data = JSON.parse(cand.content.parts.map(p => p.text || '').join(''));
    return { ok: true, data, model, tries };
  } catch (e) {
    return { ok: false, status: 502, code: 'ai_format', message: 'AI 결과의 형식이 올바르지 않아요. 다시 시도해 주세요.', tries };
  }
}
