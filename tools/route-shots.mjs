/**
 * Photographs of a route, as the player would see it: ROUTES="clocktower:440,470;shaft:900-960/10" [HANDS=none|mouse] node tools/look.mjs tools/route-shots.mjs --size 640x360
 * Those ticks, or a-b/n: every n of them. The camera is left alone (none), or turned as by a hand on the mouse. Pictures: shots/route-shots-<hands>-<route>-<tick>.png
 */
export default async ({ page, url, shot, evaluate, log }) => {
  const hands = process.env.HANDS ?? 'none';
  const play = (ticks, draw) => page.evaluate(([n, hands, draw]) => {
    const b = globalThis.__bbw, { shell, sim, renderer } = b;
    b.really ??= renderer.render.bind(renderer);
    renderer.render = draw ? b.really : () => {};
    for (let i = 0; i < n; i++) {
      const { vel, forwardVel } = sim.player, s = Math.hypot(vel.x, vel.z);
      if (hands === 'mouse' && s >= 8 && forwardVel >= -20 && !sim.player.action.startsWith('wall')) { const d = Math.atan2(vel.x, vel.z) - shell.camYaw; shell.camera.turn(Math.max(-0.1, Math.min(0.1, Math.atan2(Math.sin(d), Math.cos(d)) * 0.16)), 0); }
      b.advance(1);
    }
  }, [ticks, hands, draw]);
  for (const part of process.env.ROUTES.split(';')) {
    const [name, list] = part.split(':');
    const ticks = list.split(',').flatMap(t => { const m = /^(\d+)-(\d+)\/(\d+)$/.exec(t); if (!m) return [Number(t)]; const out = []; for (let k = +m[1]; k <= +m[2]; k += +m[3]) out.push(k); return out; });
    await page.goto('about:blank');
    await page.goto(`${url}&tas=${name}`, { waitUntil: 'load' });
    await page.waitForFunction(() => '__bbw' in globalThis, null, { timeout: 180_000 });
    let at = 0;
    for (const t of ticks) {
      const gap = t - at; if (gap > 25) await play(gap - 20, false);
      await play(Math.min(gap, 20), true); at = t;
      await shot(`${hands}-${name}-${String(t).padStart(5, '0')}`);
      log(`${name} ${t} ${await evaluate(() => { const p = __bbw.sim.player; return `${p.action} ${[p.pos.x, p.pos.y, p.pos.z].map(Math.round)} f ${Math.round(p.forwardVel)}`; })}`);
    }
  }
};
