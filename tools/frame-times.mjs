/**
 * How long starting takes, and frame times with the real loop and real keys, by who spends them (median / 95% / 99% / worst, milliseconds; GPU time where the driver tells: `gpu` is all of a frame,
 * `post` everything after the world: colours, counters, glow, tube. They are measured in turn, a frame each):
 *   [PLACES=spawn,castle,chaos] [SECS=8] [BOOTS=5] [CRT=0..1] node tools/look.mjs tools/frame-times.mjs --live --file --size 1920x1080
 * The machine is rarely idle: compare two builds in the same minute, and look at the medians.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { loadavg } from 'node:os';
/** An Intel graphics card at half the clock takes twice as long, and it goes no faster than it must: MHz now, and at most. '' for other cards. */
const clock = () => { const at = '/sys/class/drm', card = readdirSync(at).find(c => { try { readFileSync(`${at}/${c}/gt_act_freq_mhz`); return true; } catch { return false; } }); if (!card) return ''; const read = n => readFileSync(`${at}/${card}/gt_${n}_freq_mhz`, 'utf8').trim(); return `at ${read('act')} of ${read('max')} MHz`; };
const install = () => {
  const B = __bbw, P = globalThis.PERF = { frames: [], cur: null, on: false, gpu: [], pending: [] };
  const wrap = (o, k, n) => { const f = o[k]; o[k] = function (...a) { if (!P.cur) return f.apply(this, a); const t = performance.now(); try { return f.apply(this, a); } finally { P.cur[n] = (P.cur[n] ?? 0) + performance.now() - t; } }; };
  wrap(B.sim, 'step', 'sim'); wrap(B.character, 'update', 'hero'); wrap(B.character, 'onEvents', 'events'); wrap(B.cast, 'update', 'npc'); wrap(B.cast, 'onEvents', 'events');
  wrap(B.renderer, 'onEvents', 'events'); wrap(B.audio, 'onEvents', 'events'); wrap(B.shell, 'onEvents', 'events'); wrap(B.shell, 'update', 'shell'); wrap(B.shell, 'poll', 'shell'); wrap(B.audio, 'update', 'audio');
  const gl = B.renderer.gl.getContext(), T = gl.getExtension('EXT_disjoint_timer_query_webgl2'); P.timer = !!T;
  const info = gl.getExtension('WEBGL_debug_renderer_info'); P.gl = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'unknown';
  const timed = (key, work) => {
    if (!T || !P.cur || P.pending.length >= 8) return work();
    const q = gl.createQuery(); gl.beginQuery(T.TIME_ELAPSED_EXT, q); work(); gl.endQuery(T.TIME_ELAPSED_EXT); P.pending.push([q, P.cur, key]);
  };
  const { post } = B.renderer, render = B.renderer.render, present = post.present;
  let odd = false;
  post.present = function (...a) { if (odd) timed('post', () => present.apply(this, a)); else present.apply(this, a); };
  B.renderer.render = function (f) {
    if (!P.cur) return render.call(this, f);
    const t = performance.now(), work = () => render.call(this, f); odd = !odd;
    if (odd) work(); else timed('gpu', work);
    P.cur.render = performance.now() - t; P.cur.calls = this.gl.info.render.calls; P.cur.tris = this.gl.info.render.triangles;
    while (P.pending.length && gl.getQueryParameter(P.pending[0][0], gl.QUERY_RESULT_AVAILABLE)) { const [r, fr, key] = P.pending.shift(); fr[key] = gl.getQueryParameter(r, gl.QUERY_RESULT) / 1e6; gl.deleteQuery(r); }
  };
  const raf = globalThis.requestAnimationFrame.bind(globalThis); let last = 0;
  globalThis.requestAnimationFrame = cb => raf(t => {
    if (!P.on) return cb(t);
    const a = performance.now(), frame = P.cur = { at: a }; cb(t); P.cur = null;
    // The game's own loop is the callback that polls the shell: in a built file it has no name to know it by.
    if (frame.shell === undefined) return;
    frame.cpu = performance.now() - a; frame.gap = last ? a - last : 0; last = a; P.frames.push(frame);
  });
  P.start = () => { P.frames = []; last = 0; P.on = true; };
  P.stop = () => { P.on = false; const F = P.frames; const keys = ['cpu', 'sim', 'hero', 'npc', 'shell', 'audio', 'events', 'render', 'gpu', 'post', 'gap', 'calls', 'tris'];
    const q = (k, p) => { const v = F.map(f => f[k]).filter(v => v !== undefined).sort((a, b) => a - b); return v.length ? v[Math.min(v.length - 1, Math.floor(v.length * p))] : null; };
    return { n: F.length, table: Object.fromEntries(keys.map(k => [k, [0.5, 0.95, 0.99, 1].map(p => q(k, p))])), long: F.filter(f => f.cpu > 25 || f.gap > 40).map(f => ({ ...f, at: Math.round(f.at) })) }; };
};
const KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD'];
/** name: [x, y, z, yaw, universe dx] */
export const PLACES = { spawn: null, castle: [6200, -5600], village: [9000, 500], lake: [7000, 4500], construct: [0, 6500], guts: [7300, 7100], mountain: [-600, -8200], cave: [-8300, -6400], surf: [-13000, 4000], high: [0, 6000], chaos: [0, 2500], universe: [32768, 2500] };
/** From opening the page to the second picture, and what the main thread worked for it. */
async function boot(page, url, log) {
  const c = await page.context().newCDPSession(page);
  await c.send('Performance.enable', { timeDomain: 'threadTicks' });
  for (let i = 0; i < Number(process.env.BOOTS ?? 3); i++) {
    await page.goto('about:blank');
    await page.goto(url, { waitUntil: 'commit' });
    const t = await page.evaluate(() => new Promise(done => { const look = () => { if ('__bbw' in globalThis && __bbw.renderer.gl.info.render.frame > 3) { const a = performance.now(); requestAnimationFrame(() => requestAnimationFrame(() => done(a))); } else setTimeout(look, 4); }; look(); }));
    const m = Object.fromEntries((await c.send('Performance.getMetrics')).metrics.map(x => [x.name, x.value]));
    await page.waitForFunction(() => __bbw.audio.bank.finishedAfter !== null, null, { timeout: 120000 });
    log(`load ${loadavg()[0].toFixed(0)}: first picture after ${t.toFixed(0)} ms, script ${(m.ScriptDuration * 1000).toFixed(0)} ms; the last sound ${await page.evaluate(() => Math.round(__bbw.audio.bank.finishedAfter))} ms after the first line`);
  }
}
export default async ({ page, url, evaluate, log, shot }) => {
  await boot(page, url, log);
  await evaluate(install);
  log(`load ${loadavg().map(v => v.toFixed(1)).join(' ')}; ${await evaluate(() => `${PERF.gl}; timer ${PERF.timer}; canvas ${document.querySelector('#game').width}x${document.querySelector('#game').height}, picture ${__bbw.renderer.post.target.width}x${__bbw.renderer.post.target.height}`)}`);
  if (process.env.CRT) await evaluate(crt => __bbw.renderer.setOptions({ resolution: 0.5, crt }), Number(process.env.CRT));
  const secs = Number(process.env.SECS ?? 8), names = (process.env.PLACES ?? Object.keys(PLACES).join(',')).split(',');
  await page.mouse.click(900, 500); await page.waitForTimeout(300);
  if (await evaluate(() => __bbw.shell.paused)) await page.keyboard.press('KeyP');
  for (const name of names) {
    const at = PLACES[name];
    if (at) await evaluate(([x, z, high]) => {
      const lv = __bbw.level, wx = x - 32768 * Math.floor((x + 16384) / 32768); let best = -1e9;
      for (const t of lv.tris) { if (t.invisible) continue; const { a, b, c } = t; const d = (b.z-c.z)*(a.x-c.x)+(c.x-b.x)*(a.z-c.z); if (Math.abs(d) < 1e-6) continue; const u = ((b.z-c.z)*(wx-c.x)+(c.x-b.x)*(z-c.z))/d, v = ((c.z-a.z)*(wx-c.x)+(a.x-c.x)*(z-c.z))/d; if (u < 0 || v < 0 || u + v > 1) continue; best = Math.max(best, u*a.y+v*b.y+(1-u-v)*c.y); }
      if (best < -1e8) best = 0;
      __bbw.sim.teleport({ x, y: high ? 9000 : best + 20, z }, 0);
    }, [at[0], at[1], name === 'high']);
    await page.waitForTimeout(700);
    await evaluate(() => PERF.start());
    const end = Date.now() + secs * 1000, clocks = []; let i = 0;
    // Run about: forward most of the time, a turn, a jump, long jumps, the camera swinging.
    while (Date.now() < end) {
      const k = KEYS[i % 5 === 3 ? 1 : i % 7 === 5 ? 3 : 0]; await page.keyboard.down(k); if (i % 3 === 1) await page.keyboard.down('KeyE');
      if (name === 'high' && i % 4 === 0) await evaluate(() => __bbw.sim.teleport({ x: 0, y: 9000, z: 6000 }, 0));
      if (name === 'chaos') { await evaluate(() => { const p = __bbw.sim.player; const f = { sim: __bbw.sim, playerPos: { x: p.pos.x / 100, y: p.pos.y / 100, z: p.pos.z / 100 }, playerYaw: 0, camYaw: 0, universe: { x: 0, z: 0 }, dt: 0, time: 0, alpha: 1, paused: false }; const ids = ['blj', 'airSwim', 'npcStorage', 'cornerPop', 'overflow', 'cloneCrate', 'pauseBuffer', 'airStrafe', 'tposeGlide', 'surfBoost']; __bbw.renderer.onEvents(ids.map(id => ({ type: 'glitch', id, power: 500, pos: p.pos })), f); }); for (let j = 0; j < 4; j++) { await page.keyboard.down('ShiftLeft'); await page.keyboard.press('Space'); await page.keyboard.up('ShiftLeft'); } }
      await page.waitForTimeout(350); if (i % 2) { await page.keyboard.press('Space'); await page.waitForTimeout(200); await page.keyboard.press('Space'); }
      await page.waitForTimeout(250); await page.keyboard.up(k); await page.keyboard.up('KeyE'); i++; clocks.push(clock());
    }
    const r = await evaluate(() => PERF.stop());
    const f = v => v === null ? '-' : v >= 1000 ? String(Math.round(v)) : v.toFixed(1);
    log(`${name.padEnd(9)} ${r.n} frames, graphics card ${clocks.toSorted()[clocks.length >> 1]}  ` + Object.entries(r.table).map(([k, v]) => `${k} ${v.map(f).join('/')}`).join('  '));
    for (const l of r.long.slice(0, 12)) log('   LONG ' + JSON.stringify(Object.fromEntries(Object.entries(l).map(([k, v]) => [k, +v.toFixed(1)]))));
    if (process.env.SHOTS) await shot(name);
  }
  log(`load ${loadavg().map(v => v.toFixed(1)).join(' ')}`);
};
