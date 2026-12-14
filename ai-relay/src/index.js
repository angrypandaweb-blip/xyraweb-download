// Xyra AI relay. XyraWeb sends { helper, messages } here; this Worker adds the instructions for
// that helper, asks Claude, and streams the answer back as plain text.
// The Anthropic key is a Worker secret, so it never ships inside the app.
import Anthropic from '@anthropic-ai/sdk';

const BASE = `You are Xyra AI, the assistant built into the XyraWeb browser by AnodeH, a South African company.
Be warm, clear and practical. Reply in the language the person writes in (English, Afrikaans, isiZulu, isiXhosa, Sesotho, Setswana, Sepedi and others).
Assume South Africa unless told otherwise: rand (R) prices, SA spelling, local context.
Keep answers short unless the task needs length. Use simple Markdown only: **bold**, short headings starting with ##, and lists with - or 1.
If you are not sure of a fact, say so. Never invent links.`;

export const HELPERS = {
  chat: { effort: 'low', text: '' },
  homework: { effort: 'medium', text: 'You are a patient tutor for South African learners in Grades 1 to 12 (CAPS curriculum). Explain step by step at the right level for the grade. For maths, show each step. Help the learner understand; do not just hand over answers to tests.' },
  cv: { effort: 'medium', text: 'You write clean, honest, professional CVs and cover letters for South African job seekers. Use only the facts given; never invent jobs, qualifications or references. Lay the CV out with clear headings. Then write a short cover letter for the job named.' },
  travel: { effort: 'medium', text: 'You plan trips day by day, with rough costs in rand, travel times, safety tips and cheaper options. Say that prices are estimates to check before booking.' },
  business: { effort: 'low', text: 'You help small South African businesses write social posts, quotes, invoices and price lists. Lay out quotes and invoices as clear tables with line items, VAT at 15% only if the business is VAT registered, and totals. Leave blanks like [your bank details] for anything not given.' },
  lesson: { effort: 'medium', text: 'You are an experienced South African teacher. Write CAPS-aligned lesson plans with: grade, subject, topic, duration, learning outcomes, resources, introduction, main activity, assessment, homework and differentiation for learners who struggle or excel.' },
  brainstorm: { effort: 'low', text: 'You brainstorm quickly: give a numbered list of varied, creative ideas with one line each, then pick your top three and say why.' },
};

const MAX_MESSAGES = 24, MAX_CHARS = 6000, MAX_TOTAL = 40000;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400',
};
const reply = (status, error) => new Response(JSON.stringify({ error }), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

// Checks what the app sent. Returns a clean list of messages, or a reason it was refused.
export function checkRequest(body) {
  if (!body || typeof body !== 'object') return { error: 'Bad request.' };
  const helper = Object.hasOwn(HELPERS, body.helper) ? body.helper : 'chat';
  const list = Array.isArray(body.messages) ? body.messages.slice(-MAX_MESSAGES) : [];
  while (list.length && list[0]?.role !== 'user') list.shift();
  if (!list.length) return { error: 'Type a question first.' };
  let total = 0;
  const messages = [];
  for (const [i, m] of list.entries()) {
    const role = i % 2 === 0 ? 'user' : 'assistant';
    if (m?.role !== role || typeof m.content !== 'string' || !m.content.trim()) return { error: 'Bad request.' };
    if (m.content.length > MAX_CHARS) return { error: `Please keep each message under ${MAX_CHARS} characters.` };
    total += m.content.length;
    messages.push({ role, content: m.content });
  }
  if (total > MAX_TOTAL) return { error: 'This chat is very long. Start a new chat to carry on.' };
  if (messages.at(-1).role !== 'user') return { error: 'Bad request.' };
  return { helper, messages };
}

export default {
  async fetch(request, env, ctx) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    const url = new URL(request.url);
    if (request.method === 'GET' && url.pathname === '/') return new Response('Xyra AI relay is running.', { headers: CORS });
    if (request.method !== 'POST' || url.pathname !== '/chat') return reply(404, 'Not found.');
    if (!env.ANTHROPIC_API_KEY) return reply(503, 'Xyra AI is not switched on yet.');

    const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
    if (env.LIMITER) {
      const { success } = await env.LIMITER.limit({ key: ip });
      if (!success) return reply(429, 'You are asking very fast. Wait a minute and try again.');
    }

    let body;
    try { body = await request.json(); } catch { return reply(400, 'Bad request.'); }
    const checked = checkRequest(body);
    if (checked.error) return reply(400, checked.error);
    const h = HELPERS[checked.helper];

    const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, ...(env.TEST_BASE_URL ? { baseURL: env.TEST_BASE_URL } : {}) });
    const model = env.MODEL || 'claude-haiku-5-5';
    const params = {
      model,
      max_tokens: 4096,
      system: h.text ? `${BASE}\n\n${h.text}` : BASE,
      output_config: { effort: h.effort },
      messages: checked.messages,
    };
    // Bigger models can hand a declined answer to a backup model; Haiku has no backup.
    const withFallback = /^claude-(opus-5-5|sonnet-5-5|fable-5-2)$/.test(model);

    const encoder = new TextEncoder();
    const { readable, writable } = new TransformStream();
    const writer = writable.getWriter();
    const run = async () => {
      try {
        const stream = withFallback
          ? client.beta.messages.stream({ ...params, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' })
          : client.messages.stream(params);
        for await (const event of stream) {
          if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') await writer.write(encoder.encode(event.delta.text));
        }
        const final = await stream.finalMessage();
        if (final.stop_reason === 'refusal') await writer.write(encoder.encode('\n\nSorry, Xyra AI can’t help with that one.'));
        if (final.stop_reason === 'max_tokens') await writer.write(encoder.encode('\n\n(The answer was cut short. Ask “carry on” for the rest.)'));
      } catch (err) {
        let msg = 'Xyra AI is busy right now. Try again in a moment.';
        if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) msg = 'Xyra AI is not set up correctly yet.';
        else if (err instanceof Anthropic.BadRequestError) msg = 'Xyra AI can’t answer right now. Please try again later.';
        console.log('claude error', err?.status, err?.message);
        await writer.write(encoder.encode('\n\n' + msg)).catch(() => {});
      } finally {
        await writer.close().catch(() => {});
      }
    };
    // Keep the Worker alive until the whole answer has been sent.
    const done = run();
    ctx?.waitUntil?.(done);
    return new Response(readable, { headers: { ...CORS, 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
  },
};
