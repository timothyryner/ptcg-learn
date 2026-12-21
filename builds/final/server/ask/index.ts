// Supabase Edge Function `ptcg-ask`. The Claude key lives only here, as a secret, never in the game.
import Anthropic from 'npm:@anthropic-ai/sdk@1.24.0';
import { handle } from './handler.ts';

const env = (name: string) => Deno.env.get(name) ?? '';
const client = new Anthropic({ apiKey: env('ANTHROPIC_API_KEY'), timeout: 20_000 });
const model = env('PTCG_MODEL') || 'claude-haiku-5-5';
const daily = Number(env('PTCG_DAILY_LIMIT')) || 100;

Deno.serve((req) => handle(req, {
  familyCode: env('PTCG_FAMILY_CODE'),
  async take() {
    const key = env('SUPABASE_SERVICE_ROLE_KEY');
    const res = await fetch(`${env('SUPABASE_URL')}/rest/v1/rpc/ptcg_ask_take`, {
      method: 'POST', headers: { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: JSON.stringify({ daily }),
    });
    if (!res.ok) throw new Error(`usage count failed: ${res.status}`);
    return (await res.json()) === true;
  },
  async ask(system, message) {
    const res = await client.messages.create({
      model, max_tokens: 400, system,
      thinking: { type: 'disabled' }, output_config: { effort: 'low' },
      messages: [{ role: 'user', content: message }],
    });
    return { refused: res.stop_reason === 'refusal', text: res.content.map((b) => (b.type === 'text' ? b.text : '')).join('') };
  },
}));
