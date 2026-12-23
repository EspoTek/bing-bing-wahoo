/**
 * What only a browser can show about starting and stopping, in the built game: node tools/look.mjs tools/shell-check.mjs --live --file
 * A damaged save (a line of text and a button, twice), LEAVE and Q with and without a launcher, another window, forbidden gamepads, a pad with two axes, a window without a size.
 * It ends in "FAILED with 2 console error(s)": those are the two damaged saves, which are errors.
 */
export default async ({ page, url, log, shot, evaluate }) => {
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  const bare = url.replace('nosave&', '');
  const boot = async u => { await page.goto('about:blank'); await page.goto(u, { waitUntil: 'load' }); };
  const ready = () => page.waitForFunction(() => '__bbw' in globalThis && __bbw.sim.tick > 3, null, { timeout: 90000 });
  // damaged save
  for (const save of ['{"version":1,"sta', '{"version":9,"stars":[],"options":{}}']) {
    await boot(bare); await ready();
    await evaluate(s => localStorage.setItem('bing-bing-wahoo', s), save);
    await boot(bare); await page.waitForSelector('#failure', { timeout: 60000 });
    log('failure page: ' + await page.textContent('#failure p'));
    await shot(`broken-save-${save.length}`);
    await Promise.all([page.waitForNavigation(), page.click('#failure button')]);
    await ready();
    log('after the button: save is ' + await evaluate(() => localStorage.getItem('bing-bing-wahoo')) + ', failure page: ' + await evaluate(() => document.querySelector('#failure') !== null));
  }
  log('errors so far (expected 2 broken saves): ' + JSON.stringify(errors.map(e => e.slice(0, 90))));
  // LEAVE
  const rows = async () => { await page.keyboard.press('KeyP'); await page.waitForTimeout(200); const r = await evaluate(() => [...document.querySelectorAll('.bbw-row')].map(e => e.getAttribute('aria-label'))); return r.join(','); };
  await boot(url); await ready(); log('menu in a tab with history ' + await evaluate(() => history.length) + ': ' + await rows());
  await page.keyboard.press('KeyQ'); await page.waitForTimeout(300); log('after Q the page is ' + (await page.url()).slice(0, 30) + ', paused ' + await evaluate(() => __bbw.shell.paused));
  await boot(url + '&palette=abc'); await ready(); log('menu with palette: ' + await rows());
  await page.keyboard.press('KeyQ'); await page.waitForTimeout(800); log('after Q the page is ' + (await page.url()).slice(0, 30));
  // blur
  await boot(url); await ready(); await evaluate(() => dispatchEvent(new Event('blur'))); await page.waitForTimeout(200);
  log('after blur paused: ' + await evaluate(() => __bbw.shell.paused)); await shot('blur');
  await boot(url.replace('#', '#manual&')); await page.waitForFunction(() => '__bbw' in globalThis); await evaluate(() => dispatchEvent(new Event('blur')));
  log('with the manual clock, after blur paused: ' + await evaluate(() => __bbw.shell.paused));
  // no pads allowed, and a pad with two axes
  await page.addInitScript(() => { if (location.hash.includes('nopads')) navigator.getGamepads = () => { throw new DOMException('not allowed here', 'SecurityError'); };
    if (location.hash.includes('snes')) navigator.getGamepads = () => [{ index: 0, id: 'iBuffalo', mapping: 'standard', axes: [0, -1], buttons: Array.from({ length: 16 }, () => ({ value: 0 })) }]; });
  await boot(url + '&nopads'); await ready(); await page.waitForTimeout(500); log('no pads: tick ' + await evaluate(() => __bbw.sim.tick));
  await boot(url + '&snes'); await ready(); await page.waitForTimeout(3500); log('two axes held forward: tick ' + await evaluate(() => __bbw.sim.tick) + ' action ' + await evaluate(() => __bbw.sim.player.action));
  // no size
  await page.addInitScript(() => { if (location.hash.includes('small')) { let w = 0; Object.defineProperty(window, 'innerWidth', { get: () => w, configurable: true }); Object.defineProperty(window, 'innerHeight', { get: () => w, configurable: true }); setTimeout(() => { w = 540; dispatchEvent(new Event('resize')); }, 6000); } });
  await boot(url + '&small'); await page.waitForFunction(() => '__bbw' in globalThis); await page.waitForTimeout(500); log('0 x 0: tick ' + await evaluate(() => __bbw.sim.tick));
  await page.waitForTimeout(6500); log('given a size: tick ' + await evaluate(() => __bbw.sim.tick) + ', camera ' + JSON.stringify(await evaluate(() => __bbw.renderer.camera.position.toArray().map(v => +v.toFixed(1)))));
  log('page errors: ' + JSON.stringify(errors.map(e => e.slice(0, 60))));
};
