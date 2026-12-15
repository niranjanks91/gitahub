// GitaHub AI endpoint: finds Gita verses, fixes grammar, writes acknowledgments and roasts.
// Runs on Vercel. Uses free Groq (OpenAI gpt-oss-120b) first, then Gemini, then Vercel AI Gateway (Claude) if configured.
// Verse wording is grounded in the open Gita dataset (github.com/gita/gita, public domain): the AI picks verses,
// then rewrites each one from that verse's actual Sanskrit and word meanings, so references and meanings stay true.
let GITA_INDEX = {};
try { GITA_INDEX = require('./gita.json'); } catch (e) { console.error('gita.json missing'); }
const AIP = {
  verse: (d) => `You are GitaHub's verse finder. GitaHub is a social app where office workers (engineers, PMs, designers, founders, corporate staff) post a short work status and receive a matching Bhagavad Gita verse.

Status: """${d.text}"""
Mode: ${d.mode === 'roast' ? 'ROAST (playful roasting of the situation)' : 'CALM (warm, empathetic)'}

Return ONLY a JSON object, no markdown, with this shape:
{"polished": string, "changed": boolean, "state": string, "verses": [ {"ref": "2.47", "sa": string, "en": string, "short": string, "try": string, "rv": string, "feel": string, "roast": string, "theme": string, "why": string} ]}

Rules:
- "polished": the status with spelling, grammar, capitalisation and punctuation fixed. Keep the writer's voice, meaning and length; change as little as possible. If it starts with a commit prefix like "fix:" or "feat(ui):", keep the prefix lowercase and do not add a final full stop. "changed" is true if you changed anything.
- "verses": exactly 4 different verses from the Bhagavad Gita that best fit this situation, best first. Use real, correctly numbered verses ("chapter.verse"). Prefer less obvious verses when they fit better than 2.47.
- "sa": a short IAST transliteration of the verse's key line (max 12 words).
- "en": a faithful plain-English rendering in your own words (max 30 words).
- "rv": a witty modern-office roast that riffs on this verse (max 30 words). It does not have to be in the Gita: feel free to go beyond it with office life, Mahabharata characters, Krishna-and-Arjuna banter or pop culture. Funny first, faithful second.
- "feel": one empathetic sentence to the writer about their situation, warm and specific, no preaching (max 22 words).
- "roast": one playful roast of the situation (max 26 words). It can use ideas, characters or jokes that are not in the Gita at all.
- "short": "In short", the verse's point as a modern one-liner tied to this status (max 14 words), like "Ship the work. The appraisal isn't yours to write."
- "try": one tiny, concrete thing the writer could do today that applies the verse (max 14 words), like "Block 30 minutes with nothing on it. Defend it."
- "state": the writer's state of mind in 2 to 4 lowercase words, like "anxious about results", "burnt out", "comparing yourself", "proud of the work", "getting angry".
- "theme": 2 to 4 words. "why": max 8 words on why it fits.
Voice: talk like a sharp, kind colleague, not a priest. Use everyday office references where natural (standups, appraisals, notice periods, Jira, Slack, deadlines, chai breaks, WFH). No "dear one", no sermons, no emojis.
Safety: roast situations, never the person. No profanity; nothing about identity, looks, health, money or family. If the status describes real hardship (layoff, grief, illness, harassment), make "roast" and "rv" gentle teasing encouragement instead of mockery.`,
  roast: (d) => `You write one short, playful roast for GitaHub, a workplace social app where people post work moments and get Bhagavad Gita verses. Roast the situation, never the person. No profanity, nothing about identity, looks, health, money or family. If the post describes real hardship (layoff, grief, illness), keep it gentle, more teasing encouragement than mockery.
Post: """${d.text}"""
Verse it was matched with: Bhagavad Gita ${d.ref}${d.en ? ' ("' + d.en + '")' : ''}.
You can riff on that verse, borrow from the wider Mahabharata, or leave the Gita behind entirely, whatever is funnier. Max 28 words. Return ONLY a JSON object: {"roast": string}`
};

const GROUND = (d, items) => `You check and explain Bhagavad Gita verses for GitaHub, a workplace social app.
Writer's status: """${d.text}"""
For each verse below you get its Sanskrit transliteration and word-by-word meanings. Base "en" ONLY on these, not on memory.
${items.map(x => `[${x.ref}] ${x.sa}\nWord meanings: ${x.wm.slice(0, 700)}`).join('\n\n')}

Return ONLY JSON: {"verses": [ {"ref": "2.47", "fits": boolean, "en": string, "short": string, "try": string} ]} with one entry per verse above, same order.
- "fits": true if this verse genuinely speaks to the writer's situation.
- "en": a faithful plain-English rendering of what the verse actually says, in your own words (max 30 words).
- "short": the verse's point as a modern one-liner tied to this status (max 14 words). Sound like a sharp, kind colleague.
- "try": one tiny, concrete thing the writer could do today that applies the verse (max 14 words).
No emojis, no sermons.`;

const GITA = [47,72,43,42,29,47,30,28,34,42,55,20,35,27,20,24,28,78]; // verses per chapter
const realRef = r => { const m = /^(\d{1,2})\.(\d{1,3})$/.exec(String(r || '').trim()); return !!m && +m[1] >= 1 && +m[1] <= 18 && +m[2] >= 1 && +m[2] <= GITA[+m[1] - 1]; };
const hits = new Map();
const parseJSON = t => { const m = String(t || '').match(/\{[\s\S]*\}/); return m ? JSON.parse(m[0]) : null; };

function providers(task){
  const list = [];
  if (process.env.GROQ_API_KEY) list.push({name: 'groq', url: 'https://api.groq.com/openai/v1/chat/completions', key: process.env.GROQ_API_KEY,
    body: {model: process.env.GROQ_MODEL || 'openai/gpt-oss-120b', reasoning_effort: task === 'verse' ? 'medium' : 'low', max_completion_tokens: task === 'verse' ? 3000 : 900, temperature: task === 'verse' ? 0.6 : 0.9, response_format: {type: 'json_object'}}});
  if (process.env.GEMINI_API_KEY) list.push({name: 'gemini', url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', key: process.env.GEMINI_API_KEY,
    body: {model: process.env.GEMINI_MODEL || 'gemini-flash-latest', max_tokens: task === 'verse' ? 2000 : 300, temperature: task === 'verse' ? 0.6 : 0.9, response_format: {type: 'json_object'}}});
  if (process.env.USE_AI_GATEWAY === '1') list.push({name: 'gateway', url: 'https://ai-gateway.vercel.sh/v1/chat/completions', key: 'oidc',
    body: {model: task === 'verse' ? 'anthropic/claude-sonnet-5' : 'anthropic/claude-haiku-5.5', max_tokens: task === 'verse' ? 1400 : 200}});
  return list;
}
async function ask(p, prompt, req){
  const key = p.key === 'oidc' ? (req.headers['x-vercel-oidc-token'] || process.env.VERCEL_OIDC_TOKEN) : p.key;
  const r = await fetch(p.url, {method: 'POST', headers: {'content-type': 'application/json', authorization: 'Bearer ' + key},
    body: JSON.stringify(Object.assign({messages: [{role: 'user', content: prompt}]}, p.body))});
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(p.name + ' ' + r.status + ' ' + JSON.stringify(j).slice(0, 300));
  const out = parseJSON(j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content);
  if (!out) throw new Error(p.name + ' bad output');
  return out;
}

module.exports = async (req, res) => {
  res.setHeader('cache-control', 'no-store');
  if (req.method !== 'POST') { res.status(405).json({error: 'POST only'}); return; }
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0] || 'x', now = Date.now();
  const h = (hits.get(ip) || []).filter(t => now - t < 60000); h.push(now); hits.set(ip, h);
  if (h.length > 12) { res.status(429).json({error: 'slow down'}); return; }
  let b = req.body; if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = {}; } } b = b || {};
  const task = b.task === 'roast' ? 'roast' : 'verse';
  const text = String(b.text || '').slice(0, 400).trim();
  if (!text) { res.status(400).json({error: 'text required'}); return; }
  const data = {text, mode: b.mode === 'roast' ? 'roast' : 'calm', ref: String(b.ref || '').slice(0, 8), en: String(b.en || '').slice(0, 300)};
  const prompt = AIP[task](data);
  for (const p of providers(task)) {
    try {
      const out = await ask(p, prompt, req);
      if (task === 'verse') {
        out.verses = (Array.isArray(out.verses) ? out.verses : []).filter(v => v && realRef(v.ref) && GITA_INDEX[String(v.ref).trim()]).map(v => Object.assign(v, {ref: String(v.ref).trim()}));
        const seen = new Set(); out.verses = out.verses.filter(v => !seen.has(v.ref) && seen.add(v.ref)).slice(0, 4);
        if (!out.verses.length) throw new Error(p.name + ' no valid verses');
        // Ground every verse in the dataset: real transliteration, and a meaning rewritten from the actual word meanings.
        const items = out.verses.map(v => ({ref: v.ref, sa: GITA_INDEX[v.ref][0], wm: GITA_INDEX[v.ref][1]}));
        try {
          const g = await ask(Object.assign({}, p, {body: Object.assign({}, p.body, {reasoning_effort: p.name === 'groq' ? 'low' : undefined, temperature: 0.4})}), GROUND(data, items), req);
          const byRef = {}; (g.verses || []).forEach(x => { if (x && x.ref) byRef[String(x.ref).trim()] = x; });
          out.verses.forEach(v => { const x = byRef[v.ref]; if (x) { if (x.en) v.en = x.en; if (x.short) v.short = x.short; if (x.try) v.try = x.try; v.fits = x.fits !== false; } });
          const fit = out.verses.filter(v => v.fits !== false); if (fit.length) out.verses = fit;
          out.grounded = true;
        } catch (e) { console.error('ground failed', String(e.message || e)); out.grounded = false; }
        out.verses.forEach(v => { v.sa = GITA_INDEX[v.ref][0].split(' ').slice(0, 12).join(' '); delete v.fits; });
        if (!out.grounded) out.verses.forEach(v => { delete v.en; });
      } else if (!out.roast) throw new Error(p.name + ' no roast');
      out.provider = p.name;
      res.status(200).json(out); return;
    } catch (e) { console.error(String(e.message || e)); }
  }
  res.status(502).json({error: 'ai unavailable'});
};
