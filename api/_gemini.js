// 공통: Gemini 호출, 재시도·예비 모델, 오류 응답. (밑줄로 시작하는 파일은 Vercel이 주소로 열지 않는다)

// 시험용 모델 선택(?model=)은 무료 등급 모델만 허용한다. 평소에는 GEMINI_MODEL을 쓴다.
// 화면의 모델 선택 칸과 같은 목록 (무료 등급 모델만). 첫 번째가 기본값.
export const ALLOWED_MODELS = ['gemini-3.8-flash', 'gemini-helium', 'gemini-4-hydrogen'];

export function fail(res, status, code, message) {
  res.status(status).json({ error: { code, message } });
}

export function readBody(req) {
  if (typeof req.body === 'string') return JSON.parse(req.body || '{}');
  return req.body || {};
}

// 사용할 모델을 정한다 (사용자가 화면에서 고른 모델, 없으면 GEMINI_MODEL). 실패하면 { error: [status, code, message] }
export function pickModel(body) {
  if (!process.env.GEMINI_API_KEY || !process.env.GEMINI_MODEL) {
    return { error: [500, 'config', '서버 설정(GEMINI_API_KEY, GEMINI_MODEL)이 비어 있어요. 관리자에게 알려 주세요.'] };
  }
  const model = body.model || process.env.GEMINI_MODEL;
  if (!ALLOWED_MODELS.includes(model)) {
    return { error: [400, 'model', `선택할 수 없는 모델이에요. 가능한 모델: ${ALLOWED_MODELS.join(', ')}`] };
  }
  return { model };
}

// parts: Gemini contents parts, schema: responseSchema
// 무료 등급은 모델마다 하루 요청 수(RPD)가 따로 있고 실패한 요청도 한도에 들어간다.
// 그래서 다시 시도하거나 다른 모델로 바꾸지 않는다. 고른 모델로 한 번만 요청하고, 실패하면 이유와 다음 행동을 안내한다.
// 반환: { ok: true, data, model } 또는 { ok: false, status, code, message }
export async function generate({ parts, schema, model }) {
  const key = process.env.GEMINI_API_KEY;
  const request = JSON.stringify({
    contents: [{ role: 'user', parts }],
    generationConfig: { responseMimeType: 'application/json', responseSchema: schema, temperature: 0.2 },
  });
  let r = null, text = '';
  try {
    r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: request });
    text = await r.text();
  } catch (e) { r = null; }
  if (!r) return { ok: false, status: 502, code: 'network', message: 'AI 서버에 연결하지 못했어요. 잠시 뒤 다시 시도해 주세요.' };
  if (!r.ok) {
    if (r.status === 429) return { ok: false, status: 429, code: 'quota', message: `${model}의 오늘 사용량을 다 썼어요. 위에서 다른 모델을 고르고 다시 시도하세요. 한도는 한국 시간 오후 5시에 초기화돼요.` };
    if (r.status === 503 || r.status === 500) return { ok: false, status: 503, code: 'busy', message: `지금 ${model}에 사용자가 몰렸어요. 1~2분 뒤 다시 시도하거나 다른 모델을 고르세요.` };
    let detail = '';
    try { detail = JSON.parse(text).error.message; } catch (_) { detail = text.slice(0, 200); }
    return { ok: false, status: 502, code: 'ai_error', message: `AI 응답 오류 (${r.status}): ${detail}` };
  }
  try {
    const j = JSON.parse(text);
    const cand = (j.candidates || [])[0];
    if (!cand || !cand.content) return { ok: false, status: 502, code: 'ai_empty', message: `AI가 결과를 주지 않았어요 (사유: ${cand ? cand.finishReason : '없음'}).` };
    const data = JSON.parse(cand.content.parts.map(p => p.text || '').join(''));
    return { ok: true, data, model };
  } catch (e) {
    return { ok: false, status: 502, code: 'ai_format', message: 'AI 결과의 형식이 올바르지 않아요. 다시 시도해 주세요.' };
  }
}
