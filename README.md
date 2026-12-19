# Paper → Seminar (v0.4)

논문 PDF 한 편을 올리면 **학습경로 md**와 **세미나 PPTX**를 만들어 주는 웹앱.
AI+X: 연구자를 위한 생성형 AI (2026-2) 기말 프로젝트. 원본 workflow는 Claude 스킬 `paper-seminar-ppt`.

## 구조
| 파일 | 역할 |
|---|---|
| `index.html` | 화면 (업로드·진행 상태·다운로드) |
| `app.js` | 업로드 검사, 서버 호출, 다운로드 |
| `ppt.js` | 슬라이드 계획 → PPTX (pptxgenjs, SKILL.md 4장 형식) |
| `api/generate.js` | 1단계 Vercel 함수: PDF + 지침 → Gemini → 학습경로 md (+서지, reference list 밖 추천 문헌) |
| `api/slides.js` | 2단계 Vercel 함수: md만 → Gemini → 슬라이드 계획(JSON). 논문 PDF는 보내지 않는다 |
| `api/_gemini.js` | 공통: 모델 확인, Gemini 호출(한 번만), 실패 안내 문구 |

## 배포 설정 (Vercel)
환경 변수 두 개가 필요하다. 코드에는 키를 넣지 않는다.
- `GEMINI_API_KEY` — Google AI Studio에서 발급한 키
- `GEMINI_MODEL` — 화면에서 모델을 고르지 않았을 때 쓸 기본 모델 ID

## 아직 없는 것 (다음 단계)
그림 추출, 추천 논문 실존 검증(Crossref), 수치 검수, 상세 사용 안내.

## 변경 기록
- v0.1: 한 번의 요청으로 md와 슬라이드를 함께 생성
- v0.2: Claude 결과와 비교(Ge 2011)해 지침 보강, md와 슬라이드 생성을 2단계로 분리
  (PPT 수치 17개가 md에 없던 문제를 구조로 막음)
- v0.3: 자동 재시도·모델 전환을 없애고 사용자가 모델을 고르게 함 (기본값 gemini-3.8-flash, 대안 helium·hydrogen).
  실패한 요청도 무료 한도를 쓰므로 한 번만 요청하고, 실패 원인(한도·사용자 폭주·시간 초과)별로 다음 행동을 안내.
  md 첫머리에 생성 모델·날짜를 적음
- v0.4: 지시문 보강 — 원문에 있는 것만 쓰기. 문장마다 근거 쪽, 계산값·수식어·그림 위치 묘사 금지,
  "대가" 단락은 논문이 직접 쓴 경우만, 표 각주 그대로, LaTeX 금지. 슬라이드는 단위 글자 그대로·영어만
