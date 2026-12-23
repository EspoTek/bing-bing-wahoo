/**
 * Looper, slider, dancer, swimmer, vibrator and orbiter in the real game with their real behaviour:
 *   REELS="looper looperLife slider dancer swimmer vibrator orbiter flung unhinged cost" node tools/look.mjs tools/people-reel-six.mjs
 * Pictures: shots/people-reel-<name>.png. `cost` prints milliseconds instead. The page imports this file as well, for the camera and the film at the end of it.
 */
const reels = {
  // From the hub, as a player would see him, then closer.
  async looper(R) {
    const { Reel, all, skip, until } = R, r = new Reel(480, 270), [far, e] = all('looper');
    __bbw.sim.teleport({ x: 420, y: 460, z: 3000 }, 2.8); __bbw.advance(40);
    if (globalThis.big3) e.scale = far.scale = Number(globalThis.big3); until(() => e.state === 'walk'); until(() => e.state === 'blj' && e.stateTicks > 10);
    r.from({ x: 420, y: 900, z: 3300 }, { x: 3300, y: 700, z: -2000 }, 55); r.grab(4, `spawn, 60 m: ${e.state}`);
    for (let i = 0; i < 7; i++) r.grab(i < 4 ? 6 : 4, `zoomed ${e.state} ${e.data.speed.toFixed(0)}`, {}, 0.3);
    until(() => far.state === 'walk'); until(() => far.state === 'blj' && far.stateTicks > 14);
    r.from({ x: 420, y: 900, z: 3300 }, { x: 6000, y: 1000, z: -2700 }, 55); for (let i = 0; i < 4; i++) r.grab(i ? 12 : 2, `castle, 80 m, zoomed ${far.state} ${far.data.speed.toFixed(0)}`, {}, 0.3);
    until(() => e.state === 'walk'); until(() => e.state === 'blj');
    const side = { x: 2900, y: 850, z: -1000 };
    r.from(side, { x: 3350, y: 650, z: -1900 }, 60);
    for (let i = 0; i < 16; i++) r.grab(i < 5 ? 4 : 3, `${e.state} ${e.data.speed.toFixed(0)} hop ${e.data.hop.toFixed(2)}`);
    return r.done(4);
  },
  async looperLife(R) {
    const { Reel, all, until } = R, r = new Reel(320, 220), [e] = all('looper');
    __bbw.sim.teleport({ x: 2200, y: 600, z: -2600 }, 0.8); __bbw.advance(30);
    until(() => e.state === 'launch'); r.from({ x: 2600, y: 900, z: -1200 }, e, 60); r.grab(3, 'launch'); r.grab(5, 'launch'); r.grab(20, 'launch'); r.grab(40, 'launch +68');
    until(() => e.state === 'fall'); until(() => e.pos.y < e.spawn.pos.y + 500); r.on(e, 0.7, 6, 2, 1, 50, false);
    r.grab(2, 'fall'); r.grab(4, 'fall'); r.grab(6, 'fall'); until(() => e.state === 'getUp');
    for (const n of [5, 9, 3, 3, 4, 12]) r.grab(n, `getUp ${e.stateTicks}`);
    until(() => e.state === 'walk'); for (const n of [2, 4, 4, 4]) r.grab(n, `walk ${e.stateTicks}`);
    until(() => e.state === 'blj'); r.grab(3, 'blj'); r.grab(6, 'blj'); r.grab(6, 'blj'); r.grab(5, 'blj'); r.grab(5, 'blj'); r.grab(5, 'blj'); r.grab(5, 'blj');
    return r.done(6);
  },
  async slider(R) {
    const { Reel, all, until, skip } = R, r = new Reel(320, 220), es = all('slider'), e = es[0];
    __bbw.sim.teleport({ x: e.pos.x + 900, y: e.pos.y + 50, z: e.pos.z }, 0); __bbw.advance(20);
    r.on(e, 0.7, 5, 1.7, 1); 
    for (let i = 0; i < 5; i++) { until(() => e.state === 'slide' && e.stateTicks > 5); r.on(e, 0.7, 5, 1.7, 1); r.grab(4, `pose ${e.data.pose}`); until(() => e.state === 'snap'); r.grab(1, 'snap'); r.grab(2, 'snap+2'); }
    until(() => e.state === 'slide' && e.stateTicks > 10);
    __bbw.sim.teleport({ x: e.pos.x + Math.sin(e.yaw) * 90, y: e.pos.y + 5, z: e.pos.z + Math.cos(e.yaw) * 90 }, e.yaw + 3.14); r.on(e, 1.9, 6, 1.8, 1, 50, true);
    for (const n of [1, 1, 2, 1, 1, 2, 3, 3, 6, 10]) { r.grab(n, `${e.state} ${e.stateTicks} look ${e.data.look.toFixed(1)}`); }
    return r.done(5);
  },
  async dancer(R) {
    const { Reel, all, until, skip } = R, r = new Reel(320, 220);
    for (const [k, e] of all('dancer').entries()) {
      __bbw.sim.teleport({ x: e.pos.x + Math.sin(e.yaw) * 900, y: e.pos.y + 20, z: e.pos.z + Math.cos(e.yaw) * 900 }, 0); __bbw.advance(24);
      r.clear(e, 0.4, 4.6, 1.5, 1.25, 55); for (let i = 0; i < 6; i++) r.grab(8, `${k}: dance ${e.data.move}`);
      skip(130); for (let i = 0; i < 4; i++) r.grab(8, `${k}: dance ${e.data.move}`);
      __bbw.sim.teleport({ x: e.pos.x + Math.sin(e.yaw + 0.8) * 380, y: e.pos.y + 20, z: e.pos.z + Math.cos(e.yaw + 0.8) * 380 }, e.yaw + 3.9);
      for (const n of [2, 4, 4, 6, 40]) r.grab(n, `${k}: ${e.state} ${e.stateTicks}`, { moveX: 0.02 });
      // He keeps staring as long as somebody fidgets. His foot does not.
      for (let i = 0; i < 9; i++) r.grab(i === 0 ? 92 : 5, `${k}: ${e.state} ${e.stateTicks}`, { moveX: i % 2 ? 0.35 : -0.35 });
      until(() => e.state === 'dance'); r.grab(4, `${k}: ${e.state}`);
    }
    return r.done(8);
  },
  async swimmer(R) {
    const { Reel, all, until, skip } = R, r = new Reel(320, 220);
    for (const [k, e] of all('swimmer').entries()) {
      __bbw.sim.teleport({ x: e.pos.x + 1800, y: 600, z: e.pos.z }, 0); __bbw.advance(24);
      r.on(e, 1.1, 5.5, 0.6, 0.8); for (let i = 0; i < 4; i++) r.grab(9, `${k}: ${e.state} ${e.data.stroke.toFixed(2)}`);
      r.on(e, 0.6, 7, -4, 0.8); r.grab(8, 'from below');
      if (k === 0) {
        // Under her, on whatever is there.
        until(() => { __bbw.sim.teleport({ x: e.pos.x + 200, y: e.pos.y - 500, z: e.pos.z + 200 }, 0); return e.state === 'look'; }, 900);
        r.on(e, 0.6, 5.5, -2, 0.9);
        for (const n of [2, 6, 12, 14, 8, 8, 18, 6, 12]) { r.grab(n, `${e.state} ${e.stateTicks} look ${e.data.look.toFixed(1)}/${e.data.lookPitch.toFixed(1)}`); }
      }
    }
    return r.done(7);
  },
  async vibrator(R) {
    const { Reel, all, until, skip } = R, r = new Reel(320, 220), [e] = all('vibrator');
    until(() => e.state === 'shake'); __bbw.sim.teleport({ x: e.pos.x - Math.sin(e.yaw) * 420, y: e.pos.y + 20, z: e.pos.z - Math.cos(e.yaw) * 420 }, e.yaw); __bbw.advance(24); until(() => e.state === 'fall');
    until(() => e.state === 'shake' && e.stateTicks > 10); r.clear(e, 3.1, 3.4, 1.5, 1.15, 55);
    for (const at of [20, 45, 60, 90, 110, 130, 150, 165, 180, 190, 196, 203, 207]) { until(() => e.stateTicks >= at); r.grab(1, `shake ${e.data.strain.toFixed(2)}`); }
    until(() => e.state === 'pop'); r.grab(1, 'pop'); r.grab(2, 'pop'); r.grab(2, 'pop'); until(() => e.state === 'fly'); r.grab(1, 'fly'); r.on(e, 0.35, 7, 0.5, 1); r.grab(3, 'fly'); r.grab(8, 'fly'); r.grab(10, 'fly'); until(() => e.state === 'fall'); r.grab(6, 'fall'); r.grab(10, 'fall');
    return r.done(8);
  },
  /** Hit them, one after another: flung, lying, coming home. */
  async flung(R) {
    const { Reel, all, until } = R, r = new Reel(260, 180);
    for (const v of ['looper', 'slider', 'dancer', 'swimmer']) {
      const e = all(v)[v === 'looper' ? 1 : 0]; if (v === 'looper') until(() => e.state === 'walk');
      __bbw.sim.teleport({ x: e.pos.x + 150, y: e.pos.y + 20, z: e.pos.z }, 0); __bbw.advance(20);
      const ctx = { rng: { range: (a, b) => (a + b) / 2, next: () => 0.6 }, unhinged: false, emit() {} };
      e.fling(20, v === 'dancer' ? 2.4 : 0.6, ctx); r.on(e, 0.8, 6, 1.5, 1);
      for (const n of [2, 5, 8, 14]) r.grab(n, `${v} ${e.state} ${e.stateTicks}`);
      until(() => e.state === 'flung' && e.pos.y === e.prevPos.y || e.state === 'returning', 400); r.grab(6, `${v} ${e.state}`); r.grab(6, `${v} ${e.state}`);
      until(() => e.state === 'returning', 400); r.grab(12, `${v} ${e.state}`); r.grab(14, `${v} ${e.state}`);
    }
    return r.done(8);
  },
  /** Every star is in. */
  async unhinged(R) {
    const { Reel, all, until } = R, r = new Reel(260, 200);
    for (const s of __bbw.sim.entities) if (s.kind === 'star') { }
    Object.defineProperty(__bbw.sim, 'starCount', { get: () => __bbw.sim.starTotal });
    for (const v of ['looper', 'slider', 'dancer', 'swimmer', 'vibrator', 'orbiter']) {
      const e = all(v)[v === 'looper' ? 1 : 0]; if (v === 'looper') until(() => e.state === 'walk'); if (v === 'vibrator') until(() => e.state === 'fall');
      __bbw.sim.teleport({ x: e.pos.x + 900, y: e.pos.y + 20, z: e.pos.z }, 0); __bbw.advance(12); r.on(e, 0.6, 5.5, 1.5, 1);
      for (let i = 0; i < 6; i++) { r.grab(i === 0 ? 8 : 3, `${v} ${e.state}`); if (v === 'slider') { const p = __bbw.cast.roles.get(e.id).person.act.p; console.log(e.state, e.data.pose, 'squash', p.squash.toFixed(2), p.squashSpeed.toFixed(2), 'limp', p.limp.toFixed(2), 'hips', p.rig.wp[0].toArray().map(v => v.toFixed(2)).join(), 'head', p.partWorld('head').sub(p.object.position).toArray().map(v => v.toFixed(2)).join(), 'puffs', Object.entries(p.puffs).filter(([, q]) => Math.abs(q.value - 1) > 0.01).map(([k, q]) => k + q.value.toFixed(2)).join()); } }
    }
    return r.done(6);
  },
  /** Milliseconds per frame for each of mine, in the game, near. */
  async cost(R) {
    const { all } = R;
    for (const v of ['looper', 'slider', 'dancer', 'swimmer', 'vibrator', 'orbiter']) {
      const e = all(v)[0], role = __bbw.cast.roles.get(e.id); __bbw.sim.teleport({ x: e.pos.x + 400, y: e.pos.y + 20, z: e.pos.z }, 0); new R.Reel(64, 64).on(e, 0.5, 6, 1.5, 1); __bbw.advance(30);
      const p = role.person ?? __bbw.cast.roles.get(e.id).person, real = p.update.bind(p); const ds = []; p.update = (...a) => { const t = performance.now(); real(...a); ds.push(performance.now() - t); };
      __bbw.advance(300); p.update = real; ds.sort((a, b) => a - b); const q = k => ds[Math.floor(ds.length * k)].toFixed(3); console.log(`${v}: median ${q(0.5)} ms, 90% under ${q(0.9)} ms, ${p.act.p.triangles} triangles, ${ds.length} frames`);
    }
    return new R.Reel(64, 64).grab(0, '').done(1);
  },
  async orbiter(R) {
    const { Reel, all, until } = R, r = new Reel(400, 260), [e] = all('orbiter');
    __bbw.sim.teleport({ x: 6500, y: 1900, z: -5400 }, 0); __bbw.advance(30);
    r.on(e, 0.3, 6, 1.6, 1.2); r.grab(5, 'front'); r.grab(25, 'front'); r.on(e, 1.4, 7, 1.6, 1.2); r.grab(3, 'side'); r.on(e, 3.5, 6, 2, 1.2); r.grab(3, 'back');
    r.from({ x: 6900, y: 2000, z: -5200 }, e, 55); for (let i = 0; i < 4; i++) r.grab(60, 'from the courtyard');
    return r.done(4);
  },
};
export default async ({ page, evaluate, log }) => {
  await page.setViewportSize({ width: 960, height: 600 });
  // Without the television: scanlines beat with the pixels of a sheet.
  await evaluate(() => { __bbw.renderer.setOptions({ resolution: 0.5, crt: 0 }); __bbw.advance(150); });
  for (const name of (process.env.REELS ?? 'looper').split(' ')) {
    await page.setViewportSize({ width: 960, height: 600 });
    const [w, h] = await evaluate(async ([code, big]) => { globalThis.big3 = big; document.querySelector('#sheet3')?.remove(); globalThis.R3 ??= await import('/tools/people-reel-six.mjs'); globalThis.keep3 ??= __bbw.shell.update; return await (new Function('R', `return ({ ${code} })[Object.keys({ ${code} })[0]](R)`))(globalThis.R3); }, [reels[name.split('*')[0]].toString(), name.split("*")[1] ?? ""]);
    await page.setViewportSize({ width: w, height: h });
    const path = new URL(`../shots/people-reel-${name.replace('*', '-x')}.png`, import.meta.url).pathname;
    await page.screenshot({ path }); log(`${path} ${w}x${h}`);
  }
};

// ---------------------------------------------------------------- in the page
// Film somebody in the real game; the frames go on one sheet. (In Node, which only runs the default export above, there is no __bbw.)
const { sim, shell } = globalThis.__bbw ?? {};
export const NO = { moveX: 0, moveZ: 0, jump: false, crouch: false, attack: false, jumpPressed: false, crouchPressed: false, attackPressed: false, camYaw: 0, resumed: false };
export const all = v => sim.entities.filter(e => e.kind === 'npc' && e.variant === v);
export const skip = (n, input = {}) => { for (let i = 0; i < n; i++) sim.step({ ...NO, ...input }); };
/** Step without drawing until it is so. */
export const until = (ok, most = 3000) => { for (let i = 0; i < most; i++) { if (ok()) return i; sim.step({ ...NO }); } throw new Error('never happened: ' + ok); };
export const wrap = v => v - 32768 * Math.floor((v + 16384) / 32768);
export class Reel {
  shots = []; labels = [];
  constructor(w = 320, h = 200) { this.w = w; this.h = h; this.game = document.querySelector('#game'); }
  /** Camera round an npc: yaw relative to the body (0 = in front), metres away, height above the feet, aim height. */
  on(e, yaw, dist, high = 1.5, aim = 1.1, fov = 45, fixed = false) {
    const y0 = e.yaw, p0 = { ...e.pos };
    shell.update = (f, c) => { const p = fixed ? p0 : e.pos, y = (fixed ? y0 : e.yaw) + yaw; c.fov = fov; c.position.set(wrap(p.x) / 100 + Math.sin(y) * dist, p.y / 100 + high, wrap(p.z) / 100 + Math.cos(y) * dist); c.lookAt(wrap(p.x) / 100, p.y / 100 + aim, wrap(p.z) / 100); c.updateProjectionMatrix(); };
    return this;
  }
  /** Same, from a side that has nothing in the way: the clear yaw nearest to the wanted one. */
  clear(e, yaw, dist, high = 1.5, aim = 1.1, fov = 50, fixed = true) {
    const eye = { x: e.pos.x, y: e.pos.y + aim * 100, z: e.pos.z };
    for (const d of [dist, dist * 0.8, dist * 0.6, dist * 0.45]) for (const off of [0, 0.25, -0.25, 0.5, -0.5, 0.75, -0.75, 1, -1, 1.4, -1.4, 1.8, -1.8, 2.3, -2.3, 3.1]) {
      const y = e.yaw + yaw + off, to = { x: e.pos.x + Math.sin(y) * d * 100, y: e.pos.y + high * 100, z: e.pos.z + Math.cos(y) * d * 100 };
      if (sim.raycast(eye, to) === null && sim.raycast(to, eye) === null) return this.on(e, yaw + off, d * 0.94, high, aim, fov, fixed);
    }
    throw new Error('no clear side');
  }
  /** Camera at a place (sim units), looking at an npc or a place. */
  from(pos, at, fov = 50, aim = 1.1) { shell.update = (f, c) => { const t = at.pos ?? at; c.fov = fov; c.position.set(pos.x / 100, pos.y / 100, pos.z / 100); c.lookAt(wrap(t.x) / 100, t.y / 100 + aim, wrap(t.z) / 100); c.updateProjectionMatrix(); }; return this; }
  grab(ticks, label, input = {}, crop = null) {
    if (ticks) __bbw.advance(ticks, input); else __bbw.advance(0);
    const k = document.createElement('canvas'); k.width = this.w; k.height = this.h; const x = k.getContext('2d'); x.imageSmoothingEnabled = false;
    const g = this.game;
    if (crop) x.drawImage(g, g.width * (0.5 - crop / 2), g.height * (0.5 - crop / 2), g.width * crop, g.height * crop, 0, 0, this.w, this.h); else x.drawImage(g, 0, 0, this.w, this.h);
    x.font = '12px monospace'; x.fillStyle = '#000'; x.fillText(label, 5, 13); x.fillStyle = '#fff'; x.fillText(label, 4, 12);
    this.shots.push(k); return this;
  }
  done(cols) {
    document.querySelector('#sheet3')?.remove();
    const s = document.createElement('canvas'); s.id = 'sheet3'; s.width = cols * this.w; s.height = Math.ceil(this.shots.length / cols) * this.h; s.style.cssText = 'position:fixed;left:0;top:0;z-index:99999';
    const c = s.getContext('2d'); this.shots.forEach((k, i) => c.drawImage(k, (i % cols) * this.w, Math.floor(i / cols) * this.h));
    document.body.append(s); return [s.width, s.height];
  }
}
