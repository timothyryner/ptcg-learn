import { expect, test, type Page } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import type { GameState } from '../../src/rules/types';
import { playUntil, saveText } from '../midgame';
import { table } from '../table';
import { TEST_PACK } from '../pack';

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

async function open(page: Page, match: GameState, query = '?speed=0', solo = false, guide = false) {
  // Only the first load gets the save, so reloads test the game's own saving.
  await page.addInitScript((v) => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('ptcg-learn/final/match/v1', v.match); localStorage.setItem('ptcg-learn/final/settings/v1', JSON.stringify({ guide: v.guide })); } }, { match: saveText(match, solo), guide });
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
  await expect(page.locator(`${foe} .slot-active .pips .pip`)).toHaveCount(0);
  await page.click(`${me} [data-act=end]`);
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
  await page.click(`${me} [data-act=end]`);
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
});

/** Finish a match by tapping only what the screen offers. */
async function playByTapping(page: Page, seats: string) {
  return page.evaluate(async (scope) => {
    const q = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)].find((e) => e.closest(scope));
    const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
    for (let taps = 0; taps < 4000; taps++) {
      await nap(0);
      for (const b of document.querySelectorAll<HTMLElement>('.bubble')) if (b.offsetHeight > b.parentElement!.offsetHeight + 1) throw new Error(`does not fit: ${b.textContent}`);
      if (document.querySelector('.win')) return taps;
      const next = q('[data-act=anyway]') ?? q('[data-pick]') ?? q('.prize.glow') ?? q('.slot-bench.glow') ?? q('.deck.glow') ?? q('.detail-moves [data-move]:not([data-move=retreat])') ?? q('[data-act=close]')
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

test('home: shuffle changes both teams and both player modes stay available', async ({ page }) => {
  await page.goto(FILE);
  await page.click('[data-act=shuffle]');
  const teams = await page.locator('.matchup > div > b').allTextContents();
  expect(new Set(teams).size).toBe(2);
  expect(teams).not.toContain('Team Sun');
  expect(teams).not.toContain('Team Sea');
  await expect(page.locator('.home .play').nth(0)).toContainText('1 Player');
  await expect(page.locator('.home .play').nth(1)).toContainText('2 Players');
  await expect(page.locator('[data-act=guide]')).toBeChecked();
  await page.click('[data-act=setup]');
  await expect(page.locator('text=Full game')).toBeVisible();
  await expect(page.locator('.deck-pick').first()).toBeVisible();
});
const busyHand = () => table({ hand: ['Grass Energy', 'Budbun', 'Helpful Teacher', 'Hedgehare'] }, { hand: ['Fire Energy', 'Puddlepup'] });
test('walkthrough: names the next move, lights it up, and lists every option with a reason', async ({ page }) => {
  await open(page, busyHand(), '?speed=0', false, true);
  await expect(page.locator(`${me} .bubble`)).not.toContainText('End turn');
  await expect(page.locator(`${me} .hand-card.next`)).toHaveCount(1);
  await page.click(`${me} [data-act=moves]`);
  const list = page.locator('[data-sheet=moves]');
  for (const kind of ['bench', 'evolve', 'trainer', 'energy', 'attack', 'retreat', 'end']) await expect(list.locator(`[data-choice=${kind}]`).first()).toBeVisible();
  await expect(list.locator('[data-rating=best]')).toHaveCount(1);
  await expect(list.locator('[data-choice=attack]')).toContainText('Lightning Energy');
  await list.locator('[data-choice=energy]').click();
  await expect(list).toHaveCount(0);
  await expect(page.locator(`${me} [data-card="Grass Energy"].glow`)).toHaveCount(1);
  await expect(page.locator(`${me} [data-tip=hint]`)).toContainText('Drag Grass Energy onto');
});
test('walkthrough: ending early asks first, facing whoever is playing, and either answer works', async ({ page }) => {
  await open(page, busyHand(), '?speed=0', false, true);
  for (const [side, name] of [[me, "Player 1's"], [foe, "Player 2's"]]) {
    if (side === foe) await page.click(`${foe} .deck`);
    await page.click(`${side} [data-act=end]`);
    await expect(page.locator(`${side} [data-sheet=ask] li`)).not.toHaveCount(0);
    await page.click(`${side} [data-act=go-back]`);
    await expect(page.locator('[data-sheet=ask]')).toHaveCount(0);
    await expect(page.locator('.whose')).toContainText(name);
    await page.click(`${side} [data-act=end]`);
    await page.click(`${side} [data-act=anyway]`);
    await expect(page.locator('.whose')).not.toContainText(name);
  }
});
test('walkthrough: attacking too early asks too, because it also ends the turn', async ({ page }) => {
  await open(page, table({ active: { name: 'Joltoad', energy: ['Lightning'] }, hand: ['Budbun'] }, { bench: [{ name: 'Puddlepup' }] }), '?speed=0', false, true);
  await page.click(`${me} [data-attack="0"]`);
  await expect(page.locator(`${me} [data-sheet=ask]`)).toContainText('Put Budbun on your Bench');
  await page.click(`${me} [data-act=go-back]`);
  await drag(page, `${me} [data-card=Budbun]`, `${me} .row-bench .empty`);
  await page.click(`${me} [data-attack="0"]`);
  await expect(page.locator('.whose')).toContainText("Player 2's turn");
});
test('walkthrough can be switched off mid-game, and stays off', async ({ page }) => {
  await open(page, busyHand(), '?speed=0', false, true);
  await page.click('[data-act=menu]'); await page.click('[data-act=guide]'); await page.click('[data-act=resume]');
  await expect(page.locator('.next')).toHaveCount(0);
  await page.click(`${me} [data-act=end]`);
  await expect(page.locator('.whose')).toContainText("Player 2's turn");
  await page.reload();
  await expect(page.locator('[data-act=guide]')).not.toBeChecked();
});
test('the turn list ticks off draw, play, Energy, attack', async ({ page }) => {
  await open(page, table({ bench: [{ name: 'Budbun' }, { name: 'Mosshell' }, { name: 'Dizzymoth' }], hand: ['Lightning Energy', 'Cloudlamb'] }, {}, { phase: 'draw' }));
  const step = (id: string, state: string) => expect(page.locator(`[data-step=${id}]`)).toHaveAttribute('data-state', state);
  await step('draw', 'now'); await step('attack', 'later');
  await page.click(`${me} .deck`);
  await step('draw', 'done'); await step('play', 'now');
  await drag(page, `${me} [data-card=Cloudlamb]`, `${me} .row-bench .empty`);
  await drag(page, `${me} [data-card="Lightning Energy"]`, `${me} .slot-active`);
  await step('energy', 'done');
});
test('1 Player: the computer says what and why, carries its card over, and waits while you read', async ({ page }) => {
  await open(page, table({}, { hand: ['Water Energy', 'Puddlepup'] }, { current: 1 }), '?speed=1', true, true);
  const says = page.locator(`${foe} [data-plan]`);
  await expect(says).toHaveAttribute('data-plan', 'playBasic');
  await expect(says).toContainText('backup');
  await expect(page.locator(`${foe} [data-card=Puddlepup].next`)).toHaveCount(1);
  // Reading a card pauses it, even past the time it would have moved.
  await page.click(`${me} .slot-active`);
  await page.waitForTimeout(8500);
  await expect(page.locator(`${foe} .slot-bench`)).toHaveCount(0);
  await expect(page.locator('[data-sheet=card]')).toHaveCount(1);
  await page.click('[data-act=close]');
  await expect(page.locator('.carried')).toHaveCount(1);
  await expect(page.locator(`${foe} .slot-bench`)).toHaveCount(1);
  await expect(says).toHaveAttribute('data-plan', 'attach');
  await page.click('[data-act=forward]');
  await expect(page.locator('.carried')).toHaveCount(1, { timeout: 1000 });
  await expect(page.locator(`${foe} .slot-active .pips .pip`)).toHaveCount(1);
  await expect(page.locator('.carried')).toHaveCount(0);
});
const botTurn = () => table({ hand: ['Grass Energy'] }, { bench: [{ name: 'Puddlepup' }], hand: ['Water Energy', 'Helpful Teacher', 'Tidehound', 'Cindercub'] }, { current: 1 });
const tableNow = (page: Page) => page.evaluate(() => [...document.querySelectorAll('.half [aria-label], .hand-card, .pips .pip')].filter((e) => !e.closest('.row-coach')).map((e) => `${e.getAttribute('aria-label') ?? ''}|${(e as HTMLElement).dataset.uid ?? ''}`).join());
const savedNow = (page: Page) => page.evaluate(() => localStorage.getItem('ptcg-learn/final/match/v1'));
test('paused, Forward moves the computer exactly one message and stays paused', async ({ page }) => {
  await open(page, botTurn(), '?speed=0.15', true, true);
  await page.click('[data-act=pause]');
  const says = page.locator(`${foe} [data-plan]`);
  await expect(page.locator('[data-act=pause]')).toHaveAttribute('aria-label', 'Play');
  for (let i = 0; i < 3; i++) {
    await expect(says).toHaveAttribute('data-at', `${i}`);
    await page.click('[data-act=forward]');
    await expect(says).toHaveAttribute('data-at', `${i + 1}`);
    const now = await says.textContent(), board = await tableNow(page), saved = await savedNow(page);
    await page.waitForTimeout(2500); // far longer than its own pause at this speed
    await expect(says).toHaveAttribute('data-at', `${i + 1}`);
    expect(await says.textContent()).toBe(now);
    expect(await tableNow(page)).toBe(board);
    expect(await savedNow(page)).toBe(saved);
    await expect(page.locator('[data-act=pause]')).toHaveAttribute('aria-label', 'Play');
  }
  await page.click('[data-act=pause]');
  await expect(page.locator('.whose')).toContainText("Player 1's turn", { timeout: 20_000 });
});
test('Rewind shows earlier moves without touching the match, and Forward or Play returns to it', async ({ page }) => {
  await open(page, botTurn(), '?speed=0', true, true);
  await expect(page.locator('.whose')).toContainText("Player 1's turn");
  const end = await tableNow(page), saved = await savedNow(page);
  const says = page.locator(`${foe} .row-coach p`);
  const back: string[] = [];
  while (await page.locator('[data-act=rewind]').isEnabled()) { await page.click('[data-act=rewind]'); back.push(`${await says.textContent()} ${await tableNow(page)}`); }
  expect(back.length).toBeGreaterThan(3);
  expect(new Set(back).size).toBe(back.length);
  // Nothing can be played in the past.
  await expect(page.locator('[data-playable]')).toHaveCount(0);
  await drag(page, `${me} [data-card="Grass Energy"]`, `${me} .slot-active`);
  await expect(page.locator(`${me} [data-tip=no]`)).toContainText('looking back');
  expect(await savedNow(page)).toBe(saved);
  // Forward tells the same story in the other direction.
  for (const was of back.slice(0, -1).reverse()) { await page.click('[data-act=forward]'); await expect.poll(async () => `${await says.textContent()} ${await tableNow(page)}`).toBe(was); }
  await page.click('[data-act=forward]');
  await expect(page.locator('[data-act=forward]')).toBeDisabled();
  await expect.poll(() => tableNow(page)).toBe(end);
  await page.click('[data-act=rewind]'); await page.click('[data-act=rewind]');
  await page.click('[data-act=pause]');
  await expect.poll(() => tableNow(page)).toBe(end);
  expect(await savedNow(page)).toBe(saved);
  await page.click(`${me} .deck.glow`);
  await expect(page.locator('[data-act=rewind]')).toBeDisabled();
});
test('Rewind and Forward in the middle of a moving card leave nothing behind', async ({ page }) => {
  await open(page, botTurn(), '?speed=1', true, true);
  await page.click('[data-act=pause]');
  const says = page.locator(`${foe} .row-coach p`);
  const first = await says.textContent(), board = await tableNow(page);
  await page.click('[data-act=forward]');
  await expect(page.locator('.carried')).toHaveCount(1);
  await page.click('[data-act=rewind]');
  await expect(page.locator('.carried')).toHaveCount(0);
  await expect(says).toHaveText(first!);
  expect(await tableNow(page)).toBe(board);
  for (const c of await page.locator(`${foe} .hand-card`).all()) await expect(c).toBeVisible();
  await page.click('[data-act=forward]');
  await expect(page.locator('.carried')).toHaveCount(1);
  await page.click('[data-act=forward]'); // skips to the end of the same move
  await expect(page.locator('.carried')).toHaveCount(0);
  await expect(says).not.toHaveText(first!);
  const second = await says.textContent();
  await page.waitForTimeout(1500);
  await expect(says).toHaveText(second!);
});
const handNow = (page: Page, side = me) => page.locator(`${side} .hand-card`).evaluateAll((es) => es.map((e) => (e as HTMLElement).dataset.card));
test('the hand is grouped by kind, labelled, and can be rearranged by dragging', async ({ page }) => {
  await open(page, table({ hand: ['Grass Energy', 'Helpful Teacher', 'Hedgehare', 'Snack Berry', 'Budbun', 'Lightning Energy', 'Budbun'] }, {}, { phase: 'draw' }), '?speed=0');
  expect(await handNow(page)).toEqual(['Budbun', 'Budbun', 'Hedgehare', 'Snack Berry', 'Helpful Teacher', 'Grass Energy', 'Lightning Energy']);
  await expect(page.locator(`${me} .hand-kind`)).toHaveText(['Pokémon', 'Trainers', 'Energy']);
  // Drop the last Energy on the far left of the hand.
  const to = (await page.locator(`${me} .hand-card`).first().boundingBox())!;
  const from = (await page.locator(`${me} .hand-card`).last().boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + 40); await page.mouse.down();
  await page.mouse.move(from.x, from.y + 30, { steps: 4 }); await page.mouse.move(to.x + 4, to.y + 40, { steps: 10 }); await page.mouse.up();
  await expect.poll(() => handNow(page)).toEqual(['Lightning Energy', 'Budbun', 'Budbun', 'Hedgehare', 'Snack Berry', 'Helpful Teacher', 'Grass Energy']);
  // A new card joins its own kind, and the player's order stays.
  await page.click(`${me} .deck`);
  const now = await handNow(page);
  expect(now.slice(0, 3)).toEqual(['Lightning Energy', 'Budbun', 'Budbun']);
  expect(now).toHaveLength(8);
});
test('Read aloud says the tips and the computer\'s words, and the Menu switch turns it off', async ({ page }) => {
  await page.addInitScript(() => {
    const said: string[] = ((window as unknown as { said: string[] }).said = []);
    class U { text: string; volume = 1; rate = 1; lang = ''; voice = null; constructor(t: string) { this.text = t; } }
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: U, configurable: true });
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { getVoices: () => [], addEventListener() {}, cancel() {}, speak: (u: U) => { if (u.volume) said.push(u.text); } } });
  });
  const said = () => page.evaluate(() => (window as unknown as { said: string[] }).said);
  await open(page, botTurn(), '?speed=0.15', true, true);
  await page.click('[data-act=pause]');
  await page.click('[data-act=forward]');
  const words = page.locator(`${foe} .row-coach p`);
  await expect.poll(said).toContain((await words.textContent())!.replace(/\bHP\b/g, 'H P'));
  await page.click('[data-act=menu]');
  await page.click('[data-act=voice]');
  await page.click('[data-act=resume]');
  const before = (await said()).length;
  await page.click('[data-act=forward]');
  await page.waitForTimeout(600);
  expect((await said()).length).toBe(before);
});
test('Ask sends the question and the table, reads the answer, and keeps the computer waiting', async ({ page }) => {
  const sent: { code: string; body: { question: string; board: string } }[] = [];
  await page.addInitScript(() => { (window as unknown as { PTCG_ASK_URL: string }).PTCG_ASK_URL = 'https://ask.test/ptcg-ask'; });
  await page.route('https://ask.test/**', async (route) => {
    const r = route.request();
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (r.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const code = r.headers()['x-family-code'];
    sent.push({ code, body: r.postDataJSON() });
    return code === 'kite' ? route.fulfill({ headers, json: { answer: 'Drag the Energy onto Joltoad.' } }) : route.fulfill({ status: 401, headers, json: { error: 'code' } });
  });
  await open(page, botTurn(), '?speed=0.3', true, true);
  const says = page.locator(`${foe} [data-plan]`);
  await page.click('[data-act=ask]');
  const at = await says.getAttribute('data-at');
  await page.fill('[data-ask=code]', 'wrong'); await page.click('[data-act=ask-code]');
  await page.click('[data-ask=quick] >> nth=0');
  await expect(page.locator('.askbox')).toContainText('did not work');
  await page.fill('[data-ask=code]', 'kite'); await page.click('[data-act=ask-code]');
  await page.fill('[data-ask=text]', 'What is Energy for?'); await page.click('[data-act=ask-send]');
  await expect(page.locator('.askbox .answer')).toHaveText('Drag the Energy onto Joltoad.');
  expect(sent[sent.length - 1].body.question).toBe('What is Energy for?');
  expect(sent[sent.length - 1].body.board).toContain('YOUR SIDE');
  await page.waitForTimeout(2500);
  expect(await says.getAttribute('data-at')).toBe(at);
  await page.click('[data-act=ask-close]');
  await expect(says).not.toHaveAttribute('data-at', at!);
  // This test is the one place the game may use the network, and only for the helper.
  expect(errors.get(page)!.filter((e) => e !== 'network call: https://ask.test/ptcg-ask' && !e.includes('status of 401'))).toEqual([]);
  errors.get(page)!.length = 0;
});
test('with no helper set up, there is no Ask button', async ({ page }) => {
  await page.addInitScript(() => { (window as unknown as { PTCG_ASK_URL: string }).PTCG_ASK_URL = ''; });
  await open(page, table({}, {}), '?speed=0');
  await expect(page.locator('[data-act=ask]')).toHaveCount(0);
});
test('the most natural voice reads by default, joke voices are hidden, and the Menu choice sticks', async ({ page }) => {
  await page.addInitScript(() => {
    const used: string[] = ((window as unknown as { used: string[] }).used = []);
    class U { volume = 1; rate = 1; lang = ''; voice: { name: string } | null = null; constructor(public text: string) {} }
    const v = (name: string, uri = name) => ({ name, voiceURI: uri, lang: 'en-US', localService: true });
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: U, configurable: true });
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { getVoices: () => [v('Zarvox'), v('Samantha', 'compact.Samantha'), v('Evan (Enhanced)'), v('Karen')], addEventListener() {}, cancel() {}, speak: (u: U) => { if (u.volume) used.push(u.voice!.name); } } });
  });
  const last = () => page.evaluate(() => (window as unknown as { used: string[] }).used.slice(-1)[0]);
  await open(page, table({}, {}), '?speed=0');
  await page.click('[data-act=menu]');
  await expect(page.locator('[data-act=voice-name] option')).toHaveText(['Best available', 'Evan (Enhanced)', 'Samantha', 'Karen']);
  await page.selectOption('[data-act=voice-name]', 'Karen');
  expect(await last()).toBe('Karen');
  await page.selectOption('[data-act=voice-name]', '');
  expect(await last()).toBe('Evan (Enhanced)');
});
test('the waiting player\'s buttons are greyed out and off', async ({ page }) => {
  await open(page, table({ hand: ['Grass Energy'] }, {}), '?speed=0');
  for (const b of await page.locator(`${foe} .attack, ${foe} .retreat`).all()) {
    await expect(b).toBeDisabled();
    await expect(b).toHaveCSS('filter', 'grayscale(1)');
  }
  await expect(page.locator(`${me} .retreat`)).toBeEnabled();
  await expect(page.locator(`${me} .retreat`)).toHaveCSS('filter', 'none');
  await page.click(`${me} [data-act=end]`);
  if (await page.locator('[data-act=anyway]').count()) await page.click('[data-act=anyway]');
  await expect(page.locator(`${me} .retreat`)).toBeDisabled();
  await expect(page.locator(`${foe} .retreat`)).toBeEnabled();
});
test('the screen lock is asked for again after a refusal or a loss, and dropped at Home', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { asked: number; held: EventTarget | null; refuse: boolean };
    w.asked = 0; w.held = null; w.refuse = true;
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: async () => {
      w.asked++;
      if (w.refuse) throw new DOMException('no', 'NotAllowedError');
      const l = Object.assign(new EventTarget(), { release: async () => { w.held = null; l.dispatchEvent(new Event('release')); } });
      return (w.held = l);
    } } });
  });
  await open(page, busyHand(), '?speed=0', false, true);
  const held = () => page.evaluate(() => !!(window as unknown as { held: unknown }).held);
  expect(await held()).toBe(false);
  await page.evaluate(() => { (window as unknown as { refuse: boolean }).refuse = false; });
  await page.locator(`${me} .bubble`).click();
  await expect.poll(held).toBe(true);
  await page.evaluate(() => (window as unknown as { held: { release(): void } }).held.release()); // the iPad takes it back
  await page.locator(`${me} .bubble`).click();
  await expect.poll(held).toBe(true);
  // The screen goes dark: it is noted, and the Menu can say so.
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.click('[data-act=menu]');
  await expect(page.locator('[data-screen]')).toContainText(/Keeping the screen on\. Went dark or switched away 1 time, last time \d+ s after a tap \(screen lock on\)/);
  await page.click('[data-act=home]');
  await expect.poll(held).toBe(false);
});

for (const [name, width, height] of [['iPad mini', 744, 1026], ['iPad 9.7', 768, 928], ['iPad Air', 820, 1106], ['iPad Pro 13', 1032, 1300], ['iPad on its side', 1024, 700], ['iPad Air landscape', 1180, 820], ['iPad Pro landscape', 1366, 1024]] as const)
  test(`everything fits and is big enough to touch: ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const full = table({ active: { name: 'Briarhart', energy: ['Grass', 'Grass', 'Grass', 'Lightning'] }, bench: [{ name: 'Mosshell' }, { name: 'Joltoad' }, { name: 'Fizzfinch' }, { name: 'Cloudlamb' }, { name: 'Dizzymoth' }],
      hand: ['Grass Energy', 'Grass Energy', 'Snack Berry', 'Snack Berry', 'Friend Finder', 'Growth Album', 'Switcheroo', 'Helpful Teacher', 'Fresh Start', 'Budbun', 'Hedgehare', 'Stormcrest'] }, { bench: [{ name: 'Puddlepup' }], hand: ['Fire Energy'] });
    await open(page, full, '?speed=0', false, true);
    const check = () => page.evaluate(() => {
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
        if (!portrait) {
          const zones = ['.prizes', '.row-coach', '.active-zone', '.attacks', '.side', '.piles', '.row-bench', '.row-hand'];
          const boxes = zones.map(sel => h.querySelector(sel)!.getBoundingClientRect());
          for (const [i, a] of boxes.entries()) for (const [j, b] of boxes.slice(0, i).entries()) {
            if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1)
              out.push(`${zones[i]} overlaps ${zones[j]}`);
          }
          if (h.clientWidth < innerWidth * .94) out.push('unused space beside landscape mat');
        }
        const kids = [...h.children].filter((c) => /^row/.test(c.className)).map((c) => c.getBoundingClientRect()).sort((a, b) => a.top - b.top);
        kids.forEach((k, i) => { if (portrait && i && k.top < kids[i - 1].bottom - 1) out.push('rows overlap'); });
      });
      if (document.documentElement.scrollWidth > innerWidth) out.push('the page scrolls sideways');
      return out;
    });
    expect(await check()).toEqual([]);
    // The same table against the computer, with its words and playback buttons.
    await page.evaluate(() => { const k = 'ptcg-learn/final/match/v1', m = JSON.parse(localStorage.getItem(k)!); m.solo = true; localStorage.setItem(k, JSON.stringify(m)); });
    await page.reload();
    await page.click('[data-act=resume-game]');
    await expect(page.locator('.playback .btn')).toHaveCount(3);
    expect(await check()).toEqual([]);
  });

test('installed copy opens with no internet', async ({ page, context, browserName }) => {
  test.skip(browserName === 'webkit', 'Playwright WebKit cannot go offline with a service worker; on the iPad checklist instead');
  await page.goto(process.env.GAME_URL!);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(async () => (await caches.keys()).length)).toBe(1);
  // Poison the offline copy. A normal online reload must replace it before going offline.
  await page.evaluate(async () => {
    const cache = await caches.open((await caches.keys())[0]);
    for (const path of ['./', './index.html']) await cache.put(path, new Response('Old game'));
  });
  await page.reload();
  await expect(page.locator('h1')).toHaveText('Learn Pokémon');
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('h1')).toHaveText('Learn Pokémon');
  await page.click('[data-act=play]');
  await expect(page.locator('.board')).toBeVisible();
});

test('a family adds its own cards, plays them, and they are still there after a reload', async ({ page }) => {
  await page.goto(`${FILE}?speed=0&seed=5`);
  await page.click('[data-act=setup]');
  await page.setInputFiles('[data-act=add-cards]', { name: 'our-cards.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(TEST_PACK)) });
  await page.click('[data-act=back]');
  await page.click('[data-act=ours-1]');
  await expect(page.locator(`${me} .slot-active`)).toHaveAttribute('aria-label', /Test Dino/);
  await expect(page.locator(`${foe} .slot-active`)).toHaveAttribute('aria-label', /Test Knight/);
  await expect(page.locator(`${me} .slot-active .printed img`)).toBeVisible();
  await page.reload();
  await expect(page.locator('[data-act=ours-0]')).toBeVisible();
  await page.click('[data-act=resume-game]');
  await expect(page.locator(`${me} [data-ability]`)).toContainText('Test Flex');
});

test('rotate during a turn, attach Energy on the wide mat and return to portrait', async ({page}) => {
  await open(page, table({ hand: ['Grass Energy', 'Grass Energy'] }, {}));
  await page.setViewportSize({width: 1024, height: 768});
  await expect(page.locator('html')).toHaveClass(/wide/);
  await drag(page, `${me} [data-card="Grass Energy"]`, `${me} .slot-active`);
  const attached = page.locator(`${me} .slot-active .pips .pip`);
  await expect(attached).toHaveCount(1);
  await page.setViewportSize({width: 768, height: 1024});
  await expect(page.locator('html')).not.toHaveClass(/wide/);
  await expect(attached).toHaveCount(1);
  await expect(page.locator(`${me} .hand-card`)).toHaveCount(1);
});

test('computer level starts on Easy and survives a change during a family game', async ({page}) => {
  await page.goto(FILE+'?speed=0&seed=5');
  await expect(page.locator('[data-level=easy]')).toHaveAttribute('aria-pressed','true');
  await page.click('[data-level=normal]');
  await page.setInputFiles('.add-cards input', { name: 'our-cards.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(TEST_PACK)) });
  await page.click('[data-act=ours-1]');
  await page.click('[data-act=menu]');
  await expect(page.locator('[data-level=normal]')).toHaveAttribute('aria-pressed','true');
  await page.click('[data-level=hard]');
  await page.reload();
  await expect(page.locator('[data-level=hard]')).toHaveAttribute('aria-pressed','true');
  await page.click('[data-act=resume-game]');
  await expect(page.locator('.slot-active .printed img')).toHaveCount(2);
});

test('a charged attack reaches the other card, then clears its effects', async ({ page }) => {
  await open(page, table({active:{name:'Mosshell', energy:['Grass']}}, {active:{name:'Kettlecrab'}}), '?speed=1');
  await page.click(`${me} [data-attack="0"]`);
  const fx = page.locator('#fx canvas[data-strike=spore]');
  await expect(fx).toBeVisible();
  await expect(fx).toHaveCount(0);
  await expect(page.locator(`${foe} .deck.glow`)).toBeVisible();
});
