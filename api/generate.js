// POST /api/generate   { pdf_base64, filename, model }
// 1단계: 논문 PDF → 학습경로 md (+ 서지, reference list 밖 추천 문헌).
// 슬라이드는 여기서 만들지 않는다. /api/slides가 이 md만 보고 만든다 (PPT 수치가 md 밖으로 나가지 않게).
// PDF는 저장하지 않는다. 이 요청 안에서만 쓰고 버린다.
import { fail, readBody, pickModel, generate } from './_gemini.js';

const MAX_PDF_BYTES = 3 * 1024 * 1024;        // Vercel 요청 크기 제한 4.5 MB (base64는 33% 커진다)

export const MD_PROMPT = `너는 회로 분야 논문 세미나 준비를 돕는 조교다. 첨부한 논문 PDF 하나만 근거로 한국어 학습경로 문서(md)를 만든다.
이 md는 이후 세미나 슬라이드의 유일한 재료다. 슬라이드에 들어갈 수치·조건·설계값은 전부 이 md에 있어야 한다.

[원칙 — 원문에 있는 것만 쓴다]
- 논문 PDF가 유일한 정답지다. 논문에 없는 수치·주장·인과관계·비교 문장을 만들지 않는다.
- 설명의 각 문장 끝에 근거 쪽 (p.N)을 단다. 근거 쪽을 댈 수 없는 문장은 쓰지 않는다.
- 분량을 채우려고 원문에 없는 설명·예시·수식어(치명적인, 볼록한, 실리콘 젤 등)를 덧붙이지 않는다. 원문이 짧으면 짧게 쓴다.
- 논문에 적힌 값만 쓴다. 논문 값으로 직접 계산한 값(예: 0.2% × 1.25 V)은 쓰지 않는다.
- 원문에 없는 배율·비율 표현(예: "25배 향상", "4-fold", "×10 개선")을 만들지 않는다. 두 값을 비교하고 싶으면 두 값만 적는다 (A → B).
- 원문 본문에 없는 값·주장·비교·평가를 만들지 않는다. 참고문헌 제목에 나온 표현을 이 논문의 결과로 쓰지 않는다.
- 그래프 축의 눈금·끝값·범위를 측정값으로 쓰지 않는다. 데이터의 분포나 범위는 원문 본문, 표, 그림 안에 숫자로 적힌 값만 쓴다.
- 기법의 효과나 목적은 원문이 말한 만큼만 쓴다. 원문에 없는 효과(무엇을 동시에 보정한다, 무엇이 필요 없다 등)를 덧붙이지 않는다.
- 숫자를 원문에 없는 범위·등급 표현(어떤 값보다 작다·크다, 그 값 수준이다, 대략 그 정도다)으로 바꾸지 않는다. 원문 숫자를 조건과 함께 그대로 쓴다.
- 논문 제목의 수치는 반올림된 대표 표현일 수 있으므로 측정 결과로 쓰지 않는다. 결과는 본문·그림·표의 측정값을 쓴다.
- 조건이나 대상이 다른 값(최고값과 평균값, 다른 측정·트리밍 조건, 표의 다른 행·열)을 한 문장으로 연결하지 않는다. 각 값은 원문이 붙인 조건과 함께 따로 적는다.
- 결과 값을 쓸 때는 원문이 붙인 측정 조건(온도, 주파수, 전원, 트리밍 방식과 그 온도 등)을 같은 문장(표에서는 같은 행)에 함께 적는다. 조건을 앞 문장에만 쓰고 결과 문장에서 생략하지 않는다.
- 값이 든 문장마다 근거가 되는 원문 문장이나 표 칸을 정하고, 쓴 뒤에는 그 문장이 근거와 같은 뜻인지 스스로 대조한다(값마다 조건·대상·측정 방식이 같은지, 근거에 없는 조건이나 인과를 덧붙이지 않았는지). 다르면 근거대로 고친다.
- 식 번호는 논문에 적힌 번호만 쓴다. 논문에 식 번호가 없으면 번호를 붙이지 않는다 ("식 (1)" 금지).
- 본문에 식 번호와 함께 나오는 식만 옮겨 쓴다. 그림 안에만 그려진 식(번호 없는 식)은 옮겨 쓰지 않고, 무엇을 나타내는 식인지만 말로 적은 뒤 "(Fig. N(c)의 식)"처럼 가리킨다. 슬라이드에는 원문 그림이 그대로 들어가므로 옮겨 쓸 필요가 없다.
- 논문이 "probably / believed / expected / may"로 쓴 것은 추정으로 옮긴다 ("~로 추정한다", "~로 생각된다").
- 원문에 없는 강조어(완전히, 획기적으로, N배 개선 등)를 붙이지 않는다. 배수는 논문이 직접 쓴 경우만.
- 회로도에서 소자의 위치(위·아래, 접지 쪽, 어디에 직렬로 붙는지)를 그림을 보고 묘사하지 않는다. 본문이 설명한 문장을 옮긴다.
- 수치는 원문의 부호(−, ±)와 단위 접두어(μ, m, n, k)를 그대로 쓴다. 숫자와 단위 사이는 한 칸 띄운다 (예: 55 μA, −40 °C).
- 원문이 같은 값을 두 가지 단위 표기로 쓰면(접두어만 다른 경우), md 전체에서 원문에 있는 표기 중 하나로 통일한다. 원문에 없는 표기로 환산하지 않는다.
- 수치·단위·변수는 LaTeX($…$, \text, \mu)를 쓰지 않고 일반 문자로 쓴다 (55 μA, V_BE, g_m = 50 μS).
- 표를 옮길 때 각주 기호(ᴬ, ᴮ, *, a, b)를 원문 그대로 옮긴다. 기호를 바꾸거나 빠뜨리지 않는다.
- 쪽 번호는 PDF 쪽 번호(1부터)만 쓴다. 저널 쪽 번호를 쓰지 않는다.
- 내보내기 전 최종 점검: md에 쓴 숫자마다 원문의 해당 쪽을 다시 보고 부호(−40, ±0.15), 배율 접두사(μ, m, k, n), 단위(°C, ppm/°C, √Hz)가 원문과 글자 그대로 같은지 확인하고, 다르면 원문대로 고친다. 원문에서 찾을 수 없는 숫자는 지운다.
- 회로 용어는 영어 그대로 쓰고(chopping, offset, trim 등) 문서 전체에서 하나로 통일한다.

[먼저 할 일 — 인벤토리]
본문을 쓰기 전에 PDF에서 서지, 모든 Figure·Table 번호와 캡션과 쪽, 모든 식 번호와 쪽, reference list 원문, 측정 수치와 조건(쪽 포함)을 확인한다.

[구조 — 이 순서와 제목을 그대로]
# [논문 제목] – 학습 경로
**저자:** … / **출판처:** 저널·학회, 권·호·쪽 / **연도:** … / **DOI:** … (없으면 "미확인")
> 쪽 표기 (p.N)는 PDF 쪽 번호다.

## 1. 논문 한눈에
- **문제:** 기존 방법의 한계 (2~3문장)
- **핵심 아이디어:** (2~3문장)
- **결과:** 핵심 수치와 조건 (쪽 포함)
**핵심 기여** — 번호 목록 3~5개, 각 기여가 다루는 Section을 괄호로.

## 2. 배경지식 — 이 논문을 읽기 전에
논문이 설명 없이 전제하는 교과서 수준의 원리 3~5개, 기초부터.
### 2.1 [이름] (Fig. N, 식 (M))
설명 3~8문장: 무엇인지, 어떻게 동작하는지, 이 논문에서 왜 필요한지 (원문 근거가 있는 만큼만).
**더 알아보기:**
- 저자, "제목," 저널/학회, vol., no., pp., 월 연도. (논문 [n]) — 무엇을 얻을 수 있는지 한 줄

## 3. 논문의 핵심 개념 — 논문 흐름 순서대로
논문의 Section·기여마다 하나씩, 보통 5~7개. 형식은 2와 같다.
- 설명 3~8문장 (원문 근거가 있는 만큼만). 논문이 제시한 설계값·조건(저항값, 전류, 이득, 공정 상수, 목표 오차 등)을 해당 개념 안에 쪽과 함께 쓴다.
- 식은 번호만 적는다 (식 (3)). 식을 글로 다시 풀어 쓰지 않는다.
- 논문이 이 개념의 요구 조건·한계·대가를 직접 쓴 경우에만 "**요구 조건:**" 한 단락을 쓴다. 논문에 없으면 그 단락을 만들지 않는다.

## 4. 측정 결과
- **제작·측정 조건:** 공정, 면적, 전원, 소비전류, 샘플 수, 패키지, 측정 범위, 동작 주파수 등 (쪽 포함)
- **핵심 성능 표:** | 항목 | 값 (전후 비교는 A → B) | 근거 (Fig./쪽) |
- **반례 측정과 해석:** 기법을 끈 측정, 다른 조건의 측정과 논문의 해석 (추정 표현 유지)
- **측정 조건 특이사항:** 측정을 위해 조건을 바꾼 경우와 그 이유
- **비교표:** 논문의 성능 비교표를 원문 그대로 옮기고 각주까지. 열 머리에 [n]처럼 참고문헌 번호가 적혀 있을 때만 그 번호의 문헌을 reference list에서 찾아 적는다. 번호가 없으면 표에 적힌 대로(학회'연도 저자)만 두고, 저자 성이 같다는 이유로 참고문헌과 연결하지 않는다. 표 칸의 부호(+, ±, −)와 기호는 원문 칸에 적힌 그대로 옮기고, 참고문헌 제목 등 다른 곳의 값으로 고치지 않는다.

## 5. Figure·수식 색인 (슬라이드 목록)
| Figure | 캡션 제목 (원문) | 쪽 | md 항목 | 발표 섹션 | 함께 쓸 식 |
- 한 행은 Figure·Table 번호 하나다. 부그림 (a), (b), (c)로 행을 나누지 않는다 (그림 하나 = 슬라이드 하나).
- 논문의 모든 Figure와 Table을 빠짐없이 넣는다. **모든 Figure·Table은 2~4장의 어떤 항목에서 설명되어야 한다** (색인에만 있는 그림 금지).
- 발표 섹션은 Key Concept / Motivation / Implementation / Results 중 하나.
- Motivation에는 "— (Problem Statement)" 행을 하나 넣는다.
**수식 목록:** | 식 | 쪽 | 무엇을 나타내는지 한 줄 |
- 그림 안의 식을 옮길 때는 변수·첨자를 그림에 적힌 그대로 쓴다. 글자 하나라도 확실히 읽히지 않으면 식을 풀어 쓰지 말고 "Fig. N의 식"으로만 적는다.

## 6. 참고문헌 (논문 reference list 원문)
reference list를 원문 그대로 옮긴다.

[더 알아보기 문헌 규칙]
- 논문 reference list의 문헌을 우선 쓰고 (논문 [n])으로 표시한다.
- 배경지식 이해에 꼭 필요하면 reference list 밖의 원조 논문·튜토리얼을 1~2편 넣을 수 있다. 표시는 (reference list 밖, 확인 전).
  그 문헌은 external_refs에도 똑같이 적는다. 웹에서 Crossref로 실존을 따로 확인한다.
  권·호·쪽·DOI가 확실하지 않으면 비워 둔다. 지어내지 않는다.`;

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
  required: ['bib', 'md', 'external_refs'],
};

export default async function handler(req, res) {
  if (req.method !== 'POST') return fail(res, 405, 'method', 'POST로만 요청할 수 있어요.');
  let body;
  try { body = readBody(req); } catch (_) { return fail(res, 400, 'bad_json', '요청 형식이 올바르지 않아요.'); }
  const m = pickModel(body);
  if (m.error) return fail(res, ...m.error);

  const b64 = body.pdf_base64;
  if (!b64 || typeof b64 !== 'string') return fail(res, 400, 'no_pdf', 'PDF 파일이 비어 있어요.');
  const bytes = Math.floor(b64.length * 3 / 4);
  if (bytes > MAX_PDF_BYTES) return fail(res, 413, 'too_large', `PDF가 ${(bytes / 1048576).toFixed(1)} MB예요. 3 MB 이하만 받을 수 있어요.`);
  if (!Buffer.from(b64.slice(0, 16), 'base64').toString('latin1').startsWith('%PDF')) {
    return fail(res, 415, 'not_pdf', 'PDF 파일이 아니에요. 논문 PDF를 올려 주세요.');
  }

  const t0 = Date.now();
  const r = await generate({
    parts: [{ inlineData: { mimeType: 'application/pdf', data: b64 } }, { text: MD_PROMPT }],
    schema: SCHEMA, model: m.model,
  });
  if (!r.ok) return fail(res, r.status, r.code, r.message);
  const out = r.data;
  if (!out.md || out.md.length < 500) return fail(res, 502, 'ai_incomplete', 'AI 결과에 md가 비어 있거나 너무 짧아요. 다시 시도해 주세요.');
  // 파일만 받은 사람도 어떤 모델이 만든 결과인지 알 수 있게 md 첫머리(제목 다음 줄)에 적는다
  const stamp = `> 생성: Paper → Seminar 웹 v0.10 · 모델 ${r.model} · ${new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10)} (AI 초안 — 수치와 그림 번호는 원문과 대조할 것)`;
  const lines = out.md.split('\n');
  const at = lines.findIndex(l => l.startsWith('# '));
  lines.splice(at >= 0 ? at + 1 : 0, 0, stamp);
  out.md = lines.join('\n');
  res.status(200).json({ ...out, model: r.model, elapsed_ms: Date.now() - t0 });
}
