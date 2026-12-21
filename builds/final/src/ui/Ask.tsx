// "Ask a question": the one part of the game that needs the internet.
import { useEffect, useRef, useState } from 'preact/hooks';
import { ASK_URL } from '../learn/askUrl';
import { boardText } from '../learn/board';
import { speaker } from '../learn/speech';
import type { PlayerId } from '../rules/types';
import { store } from './store';

const CODE = 'ptcg-learn/final/ask-code';
export const askUrl = () => (window as { PTCG_ASK_URL?: string }).PTCG_ASK_URL ?? ASK_URL; // tests point this elsewhere
const read = () => { try { return localStorage.getItem(CODE) ?? ''; } catch { return ''; } };
const keep = (v: string) => { try { localStorage.setItem(CODE, v); } catch { /* ask again next time */ } };
const QUICK = ['What can I do now?', 'What do the three kinds of cards do?', 'How do I win?'];
const SORRY: Record<string, string> = {
  code: 'That family code did not work. Ask a grown-up to type it again.',
  limit: 'That is all the questions for today. Try again tomorrow!',
  offline: 'I need the internet to answer. The game still works without it.',
  other: 'I could not answer just now. Please try again.',
};

export function Ask({ p, close }: { p: PlayerId; close: () => void }) {
  const [code, setCode] = useState(read);
  const [typed, setTyped] = useState('');
  const [text, setText] = useState('');
  const [answer, setAnswer] = useState('');
  const [busy, setBusy] = useState(false);
  const stop = useRef<AbortController | null>(null);
  useEffect(() => () => { stop.current?.abort(); speaker.stop(); }, []);

  const ask = async (question: string) => {
    if (!question.trim() || busy || !store.view) return;
    setBusy(true); setAnswer('');
    stop.current = new AbortController();
    const timer = window.setTimeout(() => stop.current?.abort(), 25_000);
    let said: string;
    try {
      const res = await fetch(askUrl(), {
        method: 'POST', signal: stop.current.signal,
        headers: { 'content-type': 'application/json', 'x-family-code': encodeURIComponent(code) },
        body: JSON.stringify({ question, board: boardText(store.view, p) }),
      });
      const body = (await res.json().catch(() => ({}))) as { answer?: string; error?: string };
      if (res.status === 401) { keep(''); setCode(''); }
      said = res.ok && body.answer ? body.answer : SORRY[body.error ?? ''] ?? SORRY.other;
    } catch { said = navigator.onLine === false ? SORRY.offline : SORRY.other; }
    clearTimeout(timer);
    setBusy(false); setAnswer(said);
    speaker.say(said, p);
  };

  return (
    <div class="veil ask-veil" onClick={(e) => e.target === e.currentTarget && close()}>
      <div class={`panel askbox ${p === 1 && !store.solo ? 'turned-text' : ''}`} role="dialog" aria-label="Ask a question">
        <h2>Ask me about the game</h2>
        {!code ? (
          <form onSubmit={(e) => { e.preventDefault(); const v = typed.trim(); if (v) { keep(v); setCode(v); setAnswer(''); } }}>
            <p>{answer || 'A grown-up types the family code, just once.'}</p>
            <input type="password" data-ask="code" aria-label="Family code" autocomplete="off" value={typed} onInput={(e) => setTyped(e.currentTarget.value)} />
            <button class="btn ready" data-act="ask-code">Save</button>
          </form>
        ) : <>
          {QUICK.map((q) => <button key={q} type="button" class="btn" data-ask="quick" disabled={busy} onClick={() => ask(q)}>{q}</button>)}
          <form onSubmit={(e) => { e.preventDefault(); void ask(text); }}>
            <input type="text" data-ask="text" aria-label="Your question" placeholder="Type, or tap the keyboard's microphone" maxLength={300} enterkeyhint="send" value={text} onInput={(e) => setText(e.currentTarget.value)} />
            <button class="btn ready" data-act="ask-send" disabled={busy}>Ask</button>
          </form>
          <p class="answer" role="status">{busy ? 'Thinking…' : answer}</p>
        </>}
        <button type="button" class="btn" data-act="ask-close" onClick={close}>Back to the game</button>
      </div>
    </div>
  );
}
