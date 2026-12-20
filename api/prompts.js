// api/prompts.js — 사이트 "자료" 탭에서 지침(프롬프트) 원문을 보여 주기 위한 읽기 전용 엔드포인트.
// 실제로 Gemini에 보내는 문자열을 그대로 돌려주므로, 화면의 지침과 실행 지침이 항상 같다. 비밀값은 담지 않는다.
import { MD_PROMPT } from './generate.js';
import { SLIDE_PROMPT } from './slides.js';
import { readFileSync } from 'fs';
import { join } from 'path';

// Vercel은 맨 위의 README.md를 사이트 파일로 내보내지 않아(주소가 404) 여기서 읽어 같이 보낸다.
// vercel.json의 includeFiles로 함수에 README.md를 포함한다.
let README = null;
try { README = readFileSync(join(process.cwd(), 'README.md'), 'utf8'); } catch (_) { README = null; }

export default function handler(req, res) {
  if (req.method !== 'GET') { res.status(405).json({ error: { code: 'method', message: 'GET만 받아요.' } }); return; }
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.status(200).json({ md: MD_PROMPT, slides: SLIDE_PROMPT, readme: README });
}
