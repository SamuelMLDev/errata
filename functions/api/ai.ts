import { messages, OUT, PROMPTS, SCHEMA, tidy, validAnswer, validRequest } from '../../src/ai/tasks'
import { json, type Env } from './env'
interface Reply { choices?: { message?: { content?: string | null }; finish_reason?: string }[]; response?: unknown; usage?: { prompt_tokens?: number; completion_tokens?: number } }
const read = (r: Reply): unknown => {
  const t = r.choices?.[0]?.message?.content ?? r.response; if (t && typeof t === 'object') return t
  if (typeof t !== 'string') return null; const s = t.replace(/<think>[\s\S]*?<\/think>/g, ''), a = s.indexOf('{'), b = s.lastIndexOf('}'); if (a < 0 || b < a) return null
  try { return JSON.parse(s.slice(a, b + 1)) } catch { return null }
}
/** Fixed jobs only. Nothing from the paper is logged or kept. */
export async function ai(req: Request, env: Env): Promise<Response> {
  if (Number(req.headers.get('content-length') ?? 0) > 40000) return json({ error: 'too-large' }, 413)
  let body: unknown; try { const bytes=await req.arrayBuffer()
    if(bytes.byteLength>40000) return json({error:'too-large'},413)
    body=JSON.parse(new TextDecoder().decode(bytes)) } catch { return json({ error: 'shape' }, 400) }
  const r = validRequest(body); if (!r) return json({ error: 'shape' }, 400)
  let input = 0, output = 0
  for (let go = 0; go < (r.task==='section'||r.task==='defence'?1:2); go++) {
    let out: Reply
    try { out = (await env.AI.run(env.MODEL, { messages: messages(r), max_completion_tokens: OUT[r.task], temperature: 0, response_format: { type: 'json_schema', json_schema: { name: r.task, strict: true, schema: SCHEMA[r.task] } }, chat_template_kwargs: { enable_thinking: false } })) as Reply } catch (e) {
      const m = String((e as Error)?.message ?? e); if (/3036|4006|daily free allocation|neurons/i.test(m)) return json({ error: 'used-up' }, 429); if (go || r.task==='section'||r.task==='defence') return json({ error: 'failed' }, 502); continue
    }
    input += out.usage?.prompt_tokens ?? 0; output += out.usage?.completion_tokens ?? 0; const x = tidy(read(out), r)
    if (validAnswer(r.task, x, r)) return json({ answer: x, usage: { input, output }, model: env.MODEL, prompts: PROMPTS })
  }
  return json({ error: 'unreadable', usage: { input, output } }, 502)
}
