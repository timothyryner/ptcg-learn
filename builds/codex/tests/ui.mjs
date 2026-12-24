import { chromium, webkit } from "playwright";
import assert from "node:assert/strict";
for (const engine of [chromium, webkit]) {
  const b = await engine.launch();
  try {
    const page = await b.newPage({
      viewport: { width: 820, height: 1180 },
      hasTouch: true,
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("request", (r) => {
      if (r.url().startsWith("http")) errors.push(r.url());
    });
    await page.context().setOffline(true);
    await page.goto(new URL("../dist/index.html", import.meta.url).href);
    const loc = (s) => page.locator(s).first();
    page.setDefaultTimeout(3000);
    await loc(".lead").waitFor();
    await page.evaluate(async () => {
      const img = new Image();
      img.src = getComputedStyle(
        document.querySelector(".lead .art"),
      ).backgroundImage.slice(5, -2);
      await img.decode();
    });
    await page.waitForTimeout(400);
    await page.screenshot({ path: "/tmp/" + engine.name() + "-ws.png" });
    assert.equal(await page.locator("section").count(), 2);
    assert.equal(
      await page.locator("section:not(.live) .card:enabled").count(),
      0,
    );
    const read = () =>
      page.evaluate(() => JSON.parse(localStorage.getItem("wildspark-1")));
    const drag = async (a, b) => loc(a).dragTo(loc(b));
    await drag(".live .card", ".t1 .lead");
    assert.equal((await read()).attached, false);
    assert.match(await loc(".live .toast").textContent(), /own/);
    await drag(".live .card", ".live .lead");
    assert.equal((await read()).attached, true);
    await page.waitForTimeout(3200);
    assert.equal(
      await loc(".toast").evaluate((e) => getComputedStyle(e).opacity),
      "0",
    );
    const snapshot = await read();
    await page.reload();
    assert.deepEqual(await read(), snapshot);
    await loc(".live [data-end]").tap();
    assert.equal((await read()).seat, 1);
    await loc(".live .card").tap();
    await loc(".live .portrait").tap();
    assert.equal((await read()).attached, true);
    await drag(".live .ready", ".t0 .lead");
    assert.equal((await read()).seat, 0);
    await loc("[data-action=reset]").tap();
    await loc("[data-action=new]").tap();
    assert.equal((await read()).turn, 1);
    await loc(".live .card:nth-child(2)").tap();
    await loc(".live .empty").tap();
    assert.equal((await read()).players[(await read()).seat].field.length, 3);
    for (let turn = 1; turn <= 60; turn++) {
      const state = await read();
      if (state.winner !== null) break;
      assert.equal(state.turn, turn);
      const active = state.players[state.seat];
      if (turn === 3) {
        await loc('.live .card:enabled:has-text("↑")').tap();
        await loc(".live .lead").tap();
        assert.equal(
          (await read()).players[state.seat].field[0].stack.length,
          2,
        );
      }
      const energy = loc(".live .card:enabled:has(.power)");
      if (await energy.count()) {
        await energy.tap();
        await loc(".live .portrait").tap();
      }
      const hits = page.locator(".live .ready");
      if (await hits.count()) await hits.last().tap();
      else await loc(".live [data-end]").tap();
    }
    assert.notEqual((await read()).winner, null);
    assert.match(await loc("dialog").textContent(), /wins/);
    await loc("[data-action=new]").tap();
    assert.equal((await read()).turn, 1);
    assert.deepEqual(errors, []);
    console.log(engine.name(), "offline UI passed");
  } finally {
    await b.close();
  }
}
