import { describe, expect, it, vi } from 'vitest';
import { handle, type Deps } from '../../server/ask/handler';
import { boardText } from '../../src/learn/board';
import { table } from '../table';

const deps = (o: Partial<Deps> = {}): Deps => ({ familyCode: 'Red Kite Soup', take: async () => true, ask: vi.fn(async () => ({ text: 'Tap your deck.', refused: false })), ...o });
const req = (body: unknown = { question: 'What now?', board: 'table' }, h: Record<string, string> = {}, method = 'POST') =>
  new Request('https://x.test/ptcg-ask', { method, headers: { origin: 'https://timothyryner.github.io', 'x-family-code': 'red%20kite%20soup', ...h }, body: method === 'POST' ? JSON.stringify(body) : undefined });

describe('question helper server', () => {
  it('answers the family, and tells Claude the table', async () => {
    const d = deps();
    const res = await handle(req(), d);
    expect(await res.json()).toEqual({ answer: 'Tap your deck.' });
    expect(res.headers.get('access-control-allow-origin')).toBe('https://timothyryner.github.io');
    expect(vi.mocked(d.ask).mock.calls[0][1]).toContain('<table>\ntable\n</table>');
  });
  it('spends nothing on strangers, other sites, long input or a used-up day', async () => {
    const cases: [Request, Partial<Deps>, number][] = [
      [req(undefined, { 'x-family-code': 'guess' }), {}, 401],
      [req(), { familyCode: '' }, 401],
      [req(undefined, { origin: 'https://elsewhere.example' }), {}, 403],
      [req({ question: 'x'.repeat(301), board: '' }), {}, 413],
      [req({ question: ' ', board: '' }), {}, 400],
      [req(), { take: async () => false }, 429],
    ];
    for (const [r, o, status] of cases) {
      const d = deps(o);
      expect((await handle(r, d)).status).toBe(status);
      expect(d.ask).not.toHaveBeenCalled();
    }
  });
  it('turns a refusal or a failure into something kind', async () => {
    const refused = await handle(req(), deps({ ask: async () => ({ text: '', refused: true }) }));
    expect((await refused.json()).answer).toContain('only help with the game');
    vi.spyOn(console, 'error').mockImplementationOnce(() => {});
    expect((await handle(req(), deps({ ask: async () => { throw new Error('down'); } }))).status).toBe(502);
  });
});

describe('the table in words', () => {
  const s = table({ hand: ['Snack Berry', 'Grass Energy'] }, { hand: ['Helpful Teacher', 'Tidehound'] });
  s.players[0].name = 'Zelda'; s.players[1].name = 'Mortimer';
  const text = boardText(s, 0);
  it('has what the asking player can see', () => {
    for (const x of ['Snack Berry', 'Grass Energy', 'Joltoad', 'Snoozeal', 'Cards in hand (hidden): 2', 'suggestion']) expect(text).toContain(x);
  });
  it('has no hidden cards and no names', () => {
    for (const x of ['Helpful Teacher', 'Tidehound', 'Zelda', 'Mortimer']) expect(text).not.toContain(x);
    expect(text.length).toBeLessThan(6000);
  });
});
