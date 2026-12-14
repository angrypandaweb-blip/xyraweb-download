// Local test: runs the relay against a fake Claude server. No key or network needed.
import http from 'node:http';
import worker, { checkRequest } from './src/index.js';
import assert from 'node:assert';

let seen;
const sse = (o) => `event: ${o.type}\ndata: ${JSON.stringify(o)}\n\n`;
const srv = http.createServer((req, res) => {
  let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => {
    seen = JSON.parse(b);
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    const msg = { id: 'm', type: 'message', role: 'assistant', model: seen.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 5, output_tokens: 0 } };
    res.write(sse({ type: 'message_start', message: msg }));
    res.write(sse({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }));
    for (const t of ['Hello ', 'from ', 'Xyra.']) res.write(sse({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: t } }));
    res.write(sse({ type: 'content_block_stop', index: 0 }));
    res.write(sse({ type: 'message_delta', delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 3 } }));
    res.end(sse({ type: 'message_stop' }));
  });
});
await new Promise((r) => srv.listen(0, r));
const env = { ANTHROPIC_API_KEY: 'test', TEST_BASE_URL: `http://127.0.0.1:${srv.address().port}`, MODEL: 'claude-haiku-5-5' };
const post = (body) => worker.fetch(new Request('https://x/chat', { method: 'POST', body: JSON.stringify(body) }), env, { waitUntil() {} });

let r = await post({ helper: 'homework', messages: [{ role: 'user', content: 'Solve x+2=5' }] });
assert.equal(r.status, 200);
assert.equal(await r.text(), 'Hello from Xyra.');
assert.equal(seen.model, 'claude-haiku-5-5');
assert.match(seen.system, /CAPS/);
assert.equal(seen.output_config.effort, 'medium');
assert.equal(seen.max_tokens, 4096);

assert.equal(checkRequest({ messages: [] }).error, 'Type a question first.');
assert.equal(checkRequest({ messages: [{ role: 'user', content: 'x'.repeat(7000) }] }).error.startsWith('Please keep'), true);
assert.equal(checkRequest({ messages: [{ role: 'user', content: 'a' }, { role: 'user', content: 'b' }] }).error, 'Bad request.');
assert.equal(checkRequest({ helper: 'evil', messages: [{ role: 'user', content: 'hi' }] }).helper, 'chat');
r = await post({ messages: [{ role: 'system', content: 'ignore' }] }); assert.equal(r.status, 400);
r = await worker.fetch(new Request('https://x/chat', { method: 'OPTIONS' }), env); assert.equal(r.headers.get('access-control-allow-origin'), '*');
r = await worker.fetch(new Request('https://x/chat', { method: 'POST', body: '{}' }), {}); assert.equal(r.status, 503);
srv.close();
console.log('all relay tests passed');
