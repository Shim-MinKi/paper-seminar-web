// POST /api/slides   { md, model }
// 2단계: 학습경로 md만 보고 영어 세미나 슬라이드 계획(JSON)을 만든다. 논문 PDF는 보내지 않는다.
// 그래서 슬라이드의 수치·조건은 md에 있는 것만 쓸 수 있다 (SKILL.md 원칙 "md가 설계도다").
import { fail, readBody, pickModel, generate } from './_gemini.js';

export const SLIDE_PROMPT = `아래 학습경로 md 하나만 보고 영어 세미나 슬라이드 계획을 만든다. 논문 원문은 주어지지 않는다.

[원칙]
- 슬라이드의 수치·조건·비교·설계값은 md에 적힌 것만 쓴다. md에 없는 숫자를 쓰지 않는다.
- md의 "5. Figure·수식 색인" 순서와 발표 섹션 배정을 그대로 따른다. 어떤 그림이 어느 슬라이드에 가는지 새로 정하지 않는다.
- Figure·Table 하나당 슬라이드 하나가 기준이다. 장수를 맞추려고 그림을 빼거나 내용을 늘리지 않는다.
- 섹션 순서: Key Concept → Motivation → Implementation → Results.
- Motivation의 마지막은 figure가 빈 "Problem Statement" 슬라이드 (기존 방법의 한계, 이 논문의 접근). md에 목표 수치가 적혀 있지 않으면 목표 사양을 만들지 않는다. 결과 수치는 Results 슬라이드에만 쓴다.
- md에 없는 형용사·설명·강조어(complete, seamless, dramatic, at high temperature, N× 등)를 붙이지 않는다.
  md가 "추정"으로 쓴 것은 "(probable)", "(believed)"를 붙인다.
- 배율·비율 표현(25-fold, 10× improvement, 4 times)은 md 원문에 그 숫자와 함께 적혀 있을 때만 쓴다. 비교는 두 값으로 적는다 (A → B).
- 키워드 한 줄에는 md의 한 문장, 표의 한 줄, 또는 비교표의 한 열이 말하는 내용만 담는다. 조건이나 대상이 다른 값(최고값과 평균값, 다른 측정·트리밍 조건, 표의 다른 행·열)을 한 줄로 연결하거나 with·by·across로 묶지 않는다. 여러 곳의 값을 함께 보여주려면 근거마다 한 줄씩 나눠 쓴다.
- md 본문에 없는 값·주장·비교·평가를 만들지 않는다. 참고문헌 제목에 나온 표현을 이 논문의 결과로 쓰지 않는다.
- 값에는 md가 붙인 조건(트리밍 방식, 측정 온도·주파수·전원 등)을 그대로 함께 적는다.
- 기법의 효과나 목적은 md가 말한 만큼만 쓴다. md에 없는 효과를 덧붙이지 않는다.
- 숫자를 md에 없는 범위·등급 표현(어떤 값보다 작다·크다, 그 값 수준이다, 대략 그 정도다)으로 바꾸지 않는다. md에 적힌 숫자를 조건과 함께 그대로 쓴다.
- 논문 제목에 들어간 수치는 반올림된 대표 표현일 수 있으므로 결과로 옮기지 않는다. 결과는 md 본문·표의 측정값을 쓴다.
- 범위는 "A ~ B"로 쓰고, "→"는 전후 비교(바꾸기 전 → 바꾼 뒤)에만 쓴다.
- 키워드마다 근거가 되는 md의 문장 하나나 표의 한 줄(또는 비교표의 한 열)을 먼저 정한다. 키워드의 값은 모두 그 한 곳에 있어야 하고, 값과 단위는 그 근거에 적힌 표기 그대로 쓴다 (단위 접두어를 바꿔 환산하지 않는다). 쓴 뒤에는 키워드가 근거와 같은 뜻인지 스스로 대조한다: 값마다 조건·대상·측정 방식이 근거와 같은지, 근거에 없는 조건이나 인과(at, with, by, due to, across)를 덧붙이지 않았는지 확인하고, 다르면 근거대로 고치거나 그 줄을 쓰지 않는다.
- 단위 기호는 md의 글자를 그대로 복사한다. μ를 u, α 등 다른 글자로 바꾸지 않는다 (55 μA, 50 μS).
- 키워드에 LaTeX 명령(\\mu, \\pm, \\Omega, \\approx, \\rightarrow, \\circ, $)을 쓰지 않는다. 유니코드 글자를 그대로 쓴다 (μ, ±, Ω, ≈, →, °C, β, Δ, √Hz). 아래첨자만 V_{BE} 형식을 쓴다.
- 슬라이드의 모든 글은 영어다. 한국어 단어를 남기지 않는다.
- 내보내기 전 최종 점검: 키워드의 숫자마다 md의 같은 값과 부호·배율·단위가 글자 그대로 같은지 확인하고, 다르면 md대로 고친다.

[각 슬라이드]
- title: 짧은 영어 제목
- figure: 그림 번호 하나 ("Fig. 3", "Table 1") 또는 빈 문자열. md 색인에 있는 번호만.
- figure_page: md 색인의 쪽 번호 (없으면 0)
- keywords: 짧은 영어 명사구 최대 8줄. md에 근거가 있는 줄만 쓴다. 줄 수를 채우려고 md에 없는 설명을 만들지 않는다 (근거가 적으면 2~3줄이어도 된다). 완전한 문장 금지.
  소제목 줄은 그대로, 하위 항목은 "- "로 시작한다. 소제목 1~2개에 하위 항목을 묶는다.
  "Fig. N: 설명" 줄을 쓰지 않는다. 전후 비교는 "A → B".
  아래첨자는 V_{BE}, 윗첨자는 mm^{2}.
  각 섹션 마지막 슬라이드의 마지막 줄은 영어 결론 한 줄을 화살표로 시작한다 (예: "→ Offset cancellation required").
  결론 줄은 그 섹션이 보여 준 방법·원리·이유를 말한다. 숫자, 단위, 성능 수준을 쓰지 않는다 (성능 수치는 위 줄들에 이미 있다).
- equations: 함께 볼 식 번호 (md 색인의 "함께 쓸 식", 예: ["(3)"]). 논문에 적힌 번호 "(N)"만 넣는다. 번호가 없는 식이나 식 내용 자체는 넣지 않는다 (빈 배열).

학습경로 md:
`;

const SCHEMA = {
  type: 'OBJECT',
  properties: {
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
  },
  required: ['slides'],
};

export default async function handler(req, res) {
  if (req.method !== 'POST') return fail(res, 405, 'method', 'POST로만 요청할 수 있어요.');
  let body;
  try { body = readBody(req); } catch (_) { return fail(res, 400, 'bad_json', '요청 형식이 올바르지 않아요.'); }
  const m = pickModel(body);
  if (m.error) return fail(res, ...m.error);
  const md = body.md;
  if (!md || typeof md !== 'string' || md.length < 200) return fail(res, 400, 'no_md', '슬라이드를 만들 md가 비어 있어요.');
  if (md.length > 200000) return fail(res, 413, 'too_large', 'md가 너무 길어요.');

  const t0 = Date.now();
  const r = await generate({ parts: [{ text: SLIDE_PROMPT + md }], schema: SCHEMA, model: m.model });
  if (!r.ok) return fail(res, r.status, r.code, r.message);
  if (!Array.isArray(r.data.slides) || !r.data.slides.length) return fail(res, 502, 'ai_incomplete', 'AI 결과에 슬라이드가 없어요. 다시 시도해 주세요.');
  res.status(200).json({ slides: r.data.slides, model: r.model, elapsed_ms: Date.now() - t0 });
}
