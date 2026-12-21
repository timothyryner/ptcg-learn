import { expect, test, type Page } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import type { GameState } from '../../src/rules/types';
import { playUntil, saveText } from '../midgame';
import { table } from '../table';

// Most tests open the built page straight from the folder, the way a parent would.
const FILE = pathToFileURL(`${process.cwd()}/index.html`).href;
const errors = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => {
  const list: string[] = [];
  errors.set(page, list);
  page.on('pageerror', (e) => list.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') list.push(m.text()); });
  page.on('request', (r) => { if (!/^(file|data|blob):/.test(r.url()) && !r.url().startsWith(process.env.GAME_URL!)) list.push(`network call: ${r.url()}`); });
});
test.afterEach(({ page }) => expect(errors.get(page)).toEqual([]));

async function open(page: Page, match: GameState, query = '?speed=0', solo = false) {
  // Only the first load gets the save, so reloads test the game's own saving.
  await page.addInitScript((v) => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('ptcg-learn/final/match/v1', v); } }, saveText(match, solo));
  await page.goto(FILE + query);
  await page.click('[data-act=resume-game]');
  await expect(page.locator('.board')).toBeVisible();
}
async function drag(page: Page, from: string, to: string) {
  // A hand slides over when a card joins or leaves it. Grab the card where it stops, not where it was.
  await page.locator(from).first().evaluate((el) => Promise.all(el.getAnimations().filter((a) => a instanceof CSSTransition).map((a) => a.finished.catch(() => {}))));
  const a = (await page.locator(from).first().boundingBox())!;
  const b = (await page.locator(to).first().boundingBox())!;
  // Grab the left part: cards in a big hand overlap.
  await page.mouse.move(a.x + Math.min(20, a.width / 2), a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 6 });
  await page.mouse.up();
}
const me = '.half.p0', foe = '.half.p1';
async function endTurn(page: Page, side: string) {
  await page.click(`${side} [data-act=end]`);
  const anyway = page.locator('[data-act=end-anyway]');
  if (await anyway.count()) await anyway.click();
}

test('both sides show, and the far side faces the other way', async ({ page }) => {
  await page.goto(`${FILE}?speed=0&seed=4`);
  await page.click('[data-act=setup]');
  await page.click('[data-act=start]');
  await expect(page.locator('.half')).toHaveCount(2);
  for (const side of [me, foe]) await expect(page.locator(`${side} .hand-card`).first()).toBeVisible();
  expect(await page.locator(foe).evaluate((el) => getComputedStyle(el).transform)).toBe('matrix(-1, 0, 0, -1, 0, 0)');
  expect((await page.locator(foe).boundingBox())!.y).toBeLessThan((await page.locator(me).boundingBox())!.y);
});

test('only the player whose turn it is has playable cards, and the other side is told to wait', async ({ page }) => {
  await open(page, table({ hand: ['Grass Energy', 'Budbun'] }, { hand: ['Fire Energy', 'Puddlepup'] }));
  await expect(page.locator(`${me} [data-playable]`)).not.toHaveCount(0);
  await expect(page.locator(`${foe} [data-playable]`)).toHaveCount(0);
  await drag(page, `${foe} [data-card="Fire Energy"]`, `${foe} .slot-active`);
  await expect(page.locator(`${foe} [data-tip=no]`)).toContainText("turn right now");
  await expect(page.locator(`${foe} .slot-active .pip`)).toHaveCount(0);
  await endTurn(page, me);
  await expect(page.locator(`${foe} [data-playable]`)).not.toHaveCount(0);
  await expect(page.locator(`${me} [data-playable]`)).toHaveCount(0);
});

test('a legal drag works, teaches a tip, and the tip fades', async ({ page }) => {
  await open(page, table({ hand: ['Grass Energy', 'Grass Energy'] }, {}), '?speed=0&tips=0.25');
  await drag(page, `${me} [data-card="Grass Energy"]`, `${me} .slot-active`);
  await expect(page.locator(`${me} .slot-active .pips .pip`)).toHaveCount(1);
  await expect(page.locator(`${me} [data-tip=rule]`)).toContainText('Energy pays for attacks');
  await expect(page.locator(`${me} [data-tip]`)).toHaveCount(0, { timeout: 5000 });
  await page.click(`${me} .again`);
  await expect(page.locator(`${me} [data-tip=rule]`)).toContainText('Energy pays for attacks');
});

test('an illegal drag snaps back and says why in one line', async ({ page }) => {
  await open(page, table({ hand: ['Grass Energy', 'Grass Energy', 'Hedgehare'] }, {}), '?speed=0&tips=0.25');
  await drag(page, `${me} [data-card="Grass Energy"]`, `${me} .slot-active`);
  await drag(page, `${me} [data-card="Grass Energy"]`, `${me} .slot-active`);
  await expect(page.locator(`${me} [data-tip=no]`)).toHaveText('You can only attach 1 Energy each turn.');
  await expect(page.locator(`${me} .slot-active .pips .pip`)).toHaveCount(1);
  await drag(page, `${me} [data-card=Hedgehare]`, `${me} .slot-active`);
  await expect(page.locator(`${me} [data-tip=no]`)).toHaveText('This card only goes on top of Budbun.');
  await expect(page.locator('.ghost')).toHaveCount(0);
  await expect(page.locator(`${me} [data-tip]`)).toHaveCount(0, { timeout: 5000 });
});

test('drag to play, evolve, retreat and attack', async ({ page }) => {
  await open(page, table({ active: { name: 'Budbun', energy: ['Grass', 'Grass'] }, bench: [{ name: 'Mosshell', energy: ['Grass'] }], hand: ['Cloudlamb', 'Hedgehare'] }, {}));
  await drag(page, `${me} [data-card=Cloudlamb]`, `${me} .row-bench .empty`);
  await expect(page.locator(`${me} .slot-bench`)).toHaveCount(2);
  await drag(page, `${me} [data-card=Hedgehare]`, `${me} .slot-active`);
  await expect(page.locator(`${me} .slot-active .mon-name`)).toHaveText('Hedgehare');
  await drag(page, `${me} .slot-active`, `${me} .slot-bench`);
  await expect(page.locator(`${me} .slot-active .mon-name`)).toHaveText('Mosshell');
  await drag(page, `${me} .slot-active`, `${foe} .slot-active`);
  await expect(page.locator('.whose')).toContainText("Player 2's turn");
  await expect(page.locator(`${foe} .slot-active .conds`)).toContainText('Poisoned');
});

test('the far player can drag too, even though their side is upside down', async ({ page }) => {
  await open(page, table({}, { hand: ['Fire Energy', 'Puddlepup'] }, { current: 1 }));
  await drag(page, `${foe} [data-card="Fire Energy"]`, `${foe} .slot-active`);
  await expect(page.locator(`${foe} .slot-active .pips .pip`)).toHaveCount(1);
  await drag(page, `${foe} [data-card=Puddlepup]`, `${foe} .row-bench .empty`);
  await expect(page.locator(`${foe} .slot-bench`)).toHaveCount(1);
});

test('a second finger cannot steal or break a drag', async ({ page }) => {
  await open(page, table({ hand: ['Grass Energy'] }, { hand: ['Fire Energy'] }));
  await page.evaluate(() => {
    const mid = (sel: string) => { const b = document.querySelector(sel)!.getBoundingClientRect(); return { clientX: b.left + b.width / 2, clientY: b.top + b.height / 2 }; };
    const fire = (sel: string, type: string, pointerId: number, at: string) => document.querySelector(sel)!.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId, pointerType: 'touch', ...mid(at) }));
    const card = '.half.p0 [data-card="Grass Energy"]', far = '.half.p1 [data-card="Fire Energy"]', goal = '.half.p0 .slot-active';
    fire(card, 'pointerdown', 1, card); fire(card, 'pointermove', 1, goal);
    fire(far, 'pointerdown', 2, far); fire(far, 'pointermove', 2, goal); fire(far, 'pointerup', 2, goal);
    fire(card, 'pointerup', 1, goal);
  });
  await expect(page.locator(`${me} .slot-active .pips .pip`)).toHaveCount(1);
  await expect(page.locator('.ghost')).toHaveCount(0);
});

test('an interrupted drag (a call, a swipe from the edge) changes nothing', async ({ page }) => {
  await open(page, table({ hand: ['Grass Energy'] }, {}));
  await page.evaluate(() => {
    const el = document.querySelector('.half.p0 [data-card="Grass Energy"]')!;
    const at = (type: string, clientX: number, clientY: number) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'touch', clientX, clientY }));
    const b = el.getBoundingClientRect();
    at('pointerdown', b.left + 9, b.top + 9); at('pointermove', 384, 560); at('pointercancel', 384, 560);
  });
  await expect(page.locator('.ghost')).toHaveCount(0);
  await expect(page.locator(`${me} .hand-card`)).toHaveCount(1);
  await drag(page, `${me} [data-card="Grass Energy"]`, `${me} .slot-active`);
  await expect(page.locator(`${me} .slot-active .pips .pip`)).toHaveCount(1);
});

test('Undo takes back a slip, but not a card that was drawn', async ({ page }) => {
  await open(page, table({ bench: [{ name: 'Budbun' }], hand: ['Grass Energy', 'Helpful Teacher'] }, {}));
  await drag(page, `${me} [data-card="Grass Energy"]`, `${me} .slot-bench`);
  if (await page.locator('[data-act=do-anyway]').count()) await page.click('[data-act=do-anyway]');
  await page.click(`${me} [data-act=undo]`);
  await expect(page.locator(`${me} [data-card="Grass Energy"]`)).toHaveCount(1);
  await drag(page, `${me} [data-card="Helpful Teacher"]`, `${me} .row-bench .empty`);
  await expect(page.locator(`${me} .hand-card`)).toHaveCount(4);
  await expect(page.locator(`${me} [data-act=undo]`)).toHaveCount(0);
});

test('searching the deck: the picker opens, every tile can be chosen', async ({ page }) => {
  await open(page, table({ hand: ['Friend Finder'] }, {}));
  await page.click(`${me} [data-card="Friend Finder"]`);
  await page.click(`${me} [data-move=trainer]`);
  const tiles = page.locator(`${me} [data-pick]`);
  expect(await tiles.count()).toBeGreaterThan(3);
  await tiles.nth(2).click();
  await expect(page.locator('[data-sheet=search]')).toHaveCount(0);
  await expect(page.locator(`${me} .hand-card`)).toHaveCount(1);
});

test('knockout, Prize, new Active, win, play again', async ({ page }) => {
  await open(page, table({ prizes: 1, active: { name: 'Mosshell', energy: ['Grass', 'Grass'] } }, { prizes: 1, active: { name: 'Kettlecrab', damage: 50 }, bench: [{ name: 'Puddlepup' }] }));
  await page.click(`${me} [data-attack="1"]`);
  await page.click(`${me} .prize.glow`);
  await expect(page.locator(`${me} .win`)).toContainText('You win!');
  await expect(page.locator(`${foe} .win`)).toContainText('Good game!');
  await expect(page.locator(`${foe} .win`)).toContainText('1 Prize card left');
  await page.click(`${me} [data-act=again]`);
  await expect(page.locator('.whose')).toContainText('get ready');
});

test('start over asks first, then deals a new game', async ({ page }) => {
  await open(page, table({ hand: ['Budbun'] }, {}));
  await page.click('[data-act=menu]'); await page.click('[data-act=restart]');
  await page.click('text=No, keep playing'); await page.click('[data-act=resume]');
  await expect(page.locator(`${me} .slot-active`)).toHaveCount(1);
  await page.click('[data-act=menu]'); await page.click('[data-act=restart]'); await page.click('[data-act=restart-yes]');
  await expect(page.locator('.whose')).toContainText('get ready');
  await expect(page.locator('.slot')).toHaveCount(0);
});

test('closing the page mid-game loses nothing', async ({ page }) => {
  await open(page, playUntil(5, (s) => s.phase === 'main' && !s.pending.length && s.current === 0 && s.turn >= 9 && s.players[0].hand.length > 1));
  const look = () => page.evaluate(() => [...document.querySelectorAll('.half [aria-label], .hand-card, .whose')].map((e) => `${e.getAttribute('aria-label') ?? ''}|${(e as HTMLElement).dataset.uid ?? ''}`));
  await endTurn(page, me);
  await expect(page.locator('.whose')).toContainText('Theo');
  const before = await look();
  await page.reload();
  await page.click('[data-act=resume-game]');
  expect(await look()).toEqual(before);
});

test('a damaged save is ignored and the game still opens', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('ptcg-learn/final/match/v1', '{"match":{"version":1,"players":[{}]}}'));
  await page.goto(FILE);
  await expect(page.locator('[data-act=resume-game]')).toHaveCount(0);
  await expect(page.locator('[data-act=play]')).toContainText('2 Players');
  await expect(page.locator('[data-act=play-solo]')).toContainText('1 Player');
});

/** Finish a match by tapping only what the screen offers. */
async function playByTapping(page: Page, seats: string) {
  return page.evaluate(async (scope) => {
    const q = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)].find((e) => e.closest(scope));
    const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
    for (let taps = 0; taps < 4000; taps++) {
      await nap(0);
      if (document.querySelector('.win')) return taps;
      const next = q('[data-act=end-anyway]') ?? q('[data-act=do-anyway]') ?? q('[data-pick]') ?? q('.prize.glow') ?? q('.slot-bench.glow') ?? q('.deck.glow') ?? q('.detail-moves [data-move]:not([data-move=retreat])') ?? q('[data-act=close]')
        ?? q('.hand-card[data-playable]') ?? q('.attack.ready') ?? q('.btn.end');
      next?.click();
      if (!next) await nap(5);
    }
    return -1;
  }, seats);
}
test('a whole 6-Prize game can be finished by tapping what lights up', async ({ page }) => {
  await page.goto(`${FILE}?speed=0&seed=12`);
  await page.click('[data-act=setup]');
  await page.click('text=Full game');
  await page.click('[data-act=start]');
  expect(await playByTapping(page, '.half')).toBeGreaterThan(20);
  await expect(page.locator('.win')).toHaveCount(2);
});
test('solo: the computer sets up, plays its own turns and the game finishes', async ({ page }) => {
  await page.goto(`${FILE}?speed=0&seed=21`);
  await page.click('[data-act=setup]');
  await page.click('[data-act=solo]');
  await page.click('[data-act=start]');
  expect(await playByTapping(page, '.half.p0')).toBeGreaterThan(10);
});
test('Play now: one tap and both teams are out, painted and ready for the first draw', async ({ page }) => {
  await page.goto(`${FILE}?speed=0&seed=5`);
  await page.click('[data-act=play]');
  for (const side of [me, foe]) {
    await expect(page.locator(`${side} .slot-active .paint`)).toBeVisible();
    await expect(page.locator(`${side} .slot-bench`)).toHaveCount(1);
  }
  await expect(page.locator('.deck.glow')).toHaveCount(1);
  // The painting really loads, and every frame is filled from edge to edge.
  expect(await page.evaluate(async () => {
    const url = getComputedStyle(document.querySelector('.paint')!).backgroundImage.slice(5, -2);
    const img = new Image(); img.src = url; await img.decode();
    return img.naturalWidth;
  })).toBe(1254);
  await page.click('.deck.glow');
  await page.locator('.half.on .slot-active').click();
  const gaps = await page.evaluate(() => [...document.querySelectorAll('.paint')].flatMap((el) => {
    const a = el.getBoundingClientRect(), b = el.parentElement!.getBoundingClientRect();
    return a.top > b.top + 1 || a.bottom < b.bottom - 1 || a.left > b.left + 1 || a.right < b.right - 1 ? [el.closest('[class]')!.parentElement!.className] : [];
  }));
  expect(gaps).toEqual([]);
});
test('Play now: a whole game by tapping, then Play again is one tap too', async ({ page }) => {
  await page.goto(`${FILE}?speed=0&seed=8`);
  await page.click('[data-act=play]');
  expect(await playByTapping(page, '.half')).toBeGreaterThan(10);
  await page.click(`${me} [data-act=again]`);
  await expect(page.locator('.half .slot-active')).toHaveCount(2);
  await expect(page.locator('.deck.glow')).toHaveCount(1);
});
test('Just me: one tap, and the computer plays to the end', async ({ page }) => {
  await page.goto(`${FILE}?speed=0&seed=9`);
  await page.click('[data-act=play-solo]');
  expect(await playByTapping(page, '.half.p0')).toBeGreaterThan(5);
});
test('at normal speed, animations never leave the game stuck', async ({ page }) => {
  await open(page, table({ active: { name: 'Mosshell', energy: ['Grass'] }, bench: [{ name: 'Budbun' }] }, { active: { name: 'Kettlecrab', damage: 60, cond: { burned: true, rotated: 'asleep' } }, bench: [{ name: 'Puddlepup' }] }), '?speed=1');
  await page.click(`${me} [data-attack="0"]`);
  await page.click(`${me} .prize.glow`, { timeout: 20_000 });
  await page.click(`${foe} .slot-bench.glow`, { timeout: 10_000 });
  await page.click(`${foe} .deck.glow`, { timeout: 10_000 });
  await expect(page.locator(`${foe} [data-playable]`)).not.toHaveCount(0);
});

for (const [name, width, height] of [['iPad mini', 744, 1026], ['iPad 9.7', 768, 928], ['iPad Air', 820, 1106], ['iPad Pro 13', 1032, 1300], ['iPad on its side', 1024, 700]] as const)
  test(`everything fits and is big enough to touch: ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const full = table({ active: { name: 'Briarhart', energy: ['Grass', 'Grass', 'Grass', 'Lightning'] }, bench: [{ name: 'Mosshell' }, { name: 'Joltoad' }, { name: 'Fizzfinch' }, { name: 'Cloudlamb' }, { name: 'Dizzymoth' }],
      hand: ['Grass Energy', 'Grass Energy', 'Snack Berry', 'Snack Berry', 'Friend Finder', 'Growth Album', 'Switcheroo', 'Helpful Teacher', 'Fresh Start', 'Budbun', 'Hedgehare', 'Stormcrest'] }, { bench: [{ name: 'Puddlepup' }], hand: ['Fire Energy'] });
    await open(page, full);
    const problems = await page.evaluate(() => {
      const out: string[] = [];
      const portrait = innerHeight > innerWidth;
      document.querySelectorAll<HTMLElement>('.half button, .strip button, .half .prize').forEach((el) => {
        const b = el.getBoundingClientRect();
        const who = el.className || el.textContent;
        if (b.left < -1 || b.top < -1 || b.right > innerWidth + 1 || b.bottom > innerHeight + 1) out.push(`${who} is off the screen`);
        if (portrait && !el.classList.contains('hand-card') && Math.min(b.width, b.height) < 42) out.push(`${who} is only ${Math.round(b.width)}x${Math.round(b.height)}`);
      });
      const cards = [...document.querySelectorAll('.half.p0 .hand-card')].map((e) => e.getBoundingClientRect().left);
      if (portrait && cards.some((x, i) => i && x - cards[i - 1] < 42)) out.push('cards in a 12-card hand are packed too tightly');
      document.querySelectorAll<HTMLElement>('.half').forEach((h) => {
        const kids = [...h.children].filter((c) => /^row/.test(c.className)).map((c) => c.getBoundingClientRect()).sort((a, b) => a.top - b.top);
        kids.forEach((k, i) => { if (i && k.top < kids[i - 1].bottom - 1) out.push('rows overlap'); });
      });
      if (document.documentElement.scrollWidth > innerWidth) out.push('the page scrolls sideways');
      return out;
    });
    expect(problems).toEqual([]);
  });

test('home screen starts with 1 Player and 2 Players', async ({ page }) => {
  await page.goto(FILE);
  await expect(page.locator('[data-act=play-solo]')).toContainText('1 Player');
  await expect(page.locator('[data-act=play]')).toContainText('2 Players');
  await expect(page.locator('[data-act=walkthrough]')).toBeVisible();
  await expect(page.locator('text=Quick game')).toBeVisible();
  await expect(page.locator('[data-act=setup]')).toContainText('More options');
  await page.click('[data-act=play-solo]');
  await expect(page.locator('.board')).toBeVisible();
  await expect(page.locator('.half.p1 .bubble')).toContainText(/computer|drawing|thinking|Bench|Energy|turn/i);
});

test('walkthrough lists options and asks before ending a turn too early', async ({ page }) => {
  await open(page, table({ hand: ['Grass Energy', 'Budbun', 'Helpful Teacher'] }, {}));
  await expect(page.locator(`${me} .hand-card.walk`)).not.toHaveCount(0);
  await page.click(`${me} [data-act=options]`);
  await expect(page.locator('[data-sheet=options]')).toContainText('What are my options?');
  await expect(page.locator('[data-option=energy]')).toContainText('Attach');
  await expect(page.locator('[data-option=trainer]')).toContainText('Trainer');
  await expect(page.locator('[data-option=bench]')).toContainText('Bench');
  await page.click('[data-sheet=options] [data-act=close]');
  await page.click(`${me} [data-act=end]`);
  await expect(page.locator('[data-ask=endTurn]')).toContainText('Are you sure?');
  await expect(page.locator('[data-ask=endTurn]')).toContainText(/Energy|Bench|Trainer|Budbun|Helpful/i);
  await page.click('[data-act=stay]');
  await expect(page.locator('[data-ask]')).toHaveCount(0);
  await expect(page.locator(`${me} [data-playable]`)).not.toHaveCount(0);
  await page.click(`${me} [data-act=end]`);
  await page.click('[data-act=end-anyway]');
  await expect(page.locator('.whose')).toContainText("Player 2's turn");
});

test('turn checklist ticks through draw, play, energy and attack', async ({ page }) => {
  await open(page, table({ hand: ['Grass Energy', 'Cloudlamb'] }, {}, { phase: 'draw' }));
  await expect(page.locator('[data-check=draw]')).toHaveAttribute('data-state', 'now');
  await page.click(`${me} .deck`);
  await expect(page.locator('[data-check=draw]')).toHaveAttribute('data-state', 'done');
  await expect(page.locator('[data-check=play]')).toHaveAttribute('data-state', 'now');
  await drag(page, `${me} [data-card=Cloudlamb]`, `${me} .row-bench .empty`);
  await expect(page.locator('[data-check=energy]')).toHaveAttribute('data-state', 'now');
  await drag(page, `${me} [data-card="Grass Energy"]`, `${me} .slot-active`);
  await expect(page.locator('[data-check=energy]')).toHaveAttribute('data-state', 'done');
  await expect(page.locator('[data-check=attack]')).toHaveAttribute('data-state', 'now');
});

test('solo computer narrates each move, and ?speed=0 skips the wait', async ({ page }) => {
  await open(page, table({}, { hand: ['Fire Energy', 'Puddlepup'] }, { current: 1, phase: 'draw' }), '?speed=0', true);
  await expect.poll(async () => (await page.locator(`${foe} .slot-bench`).count()) + (await page.locator(`${foe} .pips .pip`).count()), { timeout: 8000 }).toBeGreaterThan(0);
});

test('at normal speed the computer turn shows a thought and a moving card', async ({ page }) => {
  await open(page, table({}, { hand: ['Fire Energy'] }, { current: 1, phase: 'draw' }), '?speed=1', true);
  await expect(page.locator('[data-thought]')).toContainText(/drawing a card/i, { timeout: 4000 });
  await expect.poll(async () => page.locator('[data-flying]').count(), { timeout: 8000 }).toBeGreaterThan(0);
});

test('768×954 keeps the checklist and walkthrough on screen', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 954 });
  await open(page, table({ hand: ['Grass Energy', 'Budbun', 'Helpful Teacher'] }, {}));
  await expect(page.locator('[data-checklist]')).toBeVisible();
  await expect(page.locator(`${me} [data-act=options]`)).toBeVisible();
  await page.click(`${me} [data-act=options]`);
  await expect(page.locator('[data-sheet=options]')).toBeVisible();
  const problems = await page.evaluate(() => {
    const out: string[] = [];
    const box = (el: Element) => el.getBoundingClientRect();
    for (const el of document.querySelectorAll('[data-checklist], [data-act=options], [data-sheet=options], .half.p0 .hand-card, .half.p0 .slot-active')) {
      const b = box(el);
      if (b.bottom > innerHeight + 1 || b.top < -1 || b.right > innerWidth + 1 || b.left < -1) out.push(`${(el as HTMLElement).className || el.tagName} is clipped`);
    }
    if (document.documentElement.scrollWidth > innerWidth) out.push('the page scrolls sideways');
    return out;
  });
  expect(problems).toEqual([]);
});

test('installed copy opens with no internet', async ({ page, context, browserName }) => {
  test.skip(browserName === 'webkit', 'Playwright WebKit cannot go offline with a service worker; on the iPad checklist instead');
  await page.goto(process.env.GAME_URL!);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(async () => (await caches.keys()).length)).toBe(1);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('h1')).toHaveText('PTCG Learn');
  await page.click('[data-act=play]');
  await expect(page.locator('.board')).toBeVisible();
});
