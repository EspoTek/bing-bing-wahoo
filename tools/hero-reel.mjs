/**
 * The hero in the real game as film strips, one row per move, 8 pictures at 15 a second. The moves are in ROWS below.
 *   ROWS="run jump punch" VIEW=chase|side|front|back [OUT=name] node tools/look.mjs tools/hero-reel.mjs --size 1280x720
 * CRT=0.6 with the television in front of it (0, bare pixels, if left out). JS="..." runs before everything, with B (the game), R (this file's helpers) and S (the sim).
 * chase: what the player sees, pixel for pixel. side, front, back: a camera of its own, close by. Pictures: shots/hero-reel-<name>.png
 */
import { writeFileSync } from 'node:fs';
const F = { moveZ: 1 }, J = { jump: true }, JP = { jump: true, jumpPressed: true }, C = { crouch: true }, CP = { crouch: true, crouchPressed: true }, A = { attack: true }, AP = { attack: true, attackPressed: true };
const OPEN = [-1600, 345, 7000, Math.PI / 2];
/** [name, [step...]]: a number of ticks and what is held; film: n pictures, every k ticks. */
const g = (n, i = {}) => ['go', n, i], f = (n, k, i = {}) => ['film', n, k, i], at = (...p) => ['at', ...p], js = s => ['js', s], mash = (n, k, every, i) => ['mash', n, k, every, 'jump', i];
const run = [at(...OPEN), g(20), g(34, F)];
const ROWS = {
  idle: [at(...OPEN), g(30), f(16, 3)],
  start: [at(...OPEN), g(40), f(8, 2, F)],
  run: [...run, f(16, 2, F)],
  walk: [at(...OPEN), g(20), g(20, { moveZ: 0.4 }), f(8, 2, { moveZ: 0.4 })],
  turn: [...run, f(8, 2, { moveZ: -1 })],
  stop: [...run, f(8, 2)],
  jump: [...run, g(1, { ...F, ...JP }), f(12, 2, { ...F, ...J })],
  jumpStill: [at(...OPEN), g(30), g(1, JP), f(12, 2, J)],
  double: [...run, g(1, { ...F, ...JP }), g(18, { ...F, ...J }), ['ground', { ...F }], g(1, { ...F, ...JP }), f(14, 2, { ...F, ...J })],
  triple: [...run, g(1, { ...F, ...JP }), g(18, { ...F, ...J }), ['ground', { ...F }], g(1, { ...F, ...JP }), g(10, { ...F, ...J }), ['ground', { ...F }], g(1, { ...F, ...JP }), f(20, 2, { ...F, ...J })],
  land: [...run, g(1, { ...F, ...JP }), g(5, { ...F, ...J }), ['ground', {}], f(8, 1)],
  landHard: [at(OPEN[0], 1400, OPEN[2], 0), ['ground', {}], f(8, 2)],
  long: [...run, g(1, { ...F, ...CP }), g(1, { ...F, ...C, ...JP }), f(16, 2, { ...F, ...J })],
  dive: [...run, g(1, { ...F, ...AP }), f(8, 2, F), f(8, 2, F)],
  slide: [...run, g(1, { ...F, ...CP }), f(8, 2, { ...F, ...C })],
  slideKick: [...run, g(2, { ...F, ...CP }), g(1, { ...F, ...C, ...AP }), f(8, 2, { ...F, ...C })],
  rollout: [...run, g(1, { ...F, ...AP }), g(12, F), ['ground', F], g(3, F), g(1, { ...F, ...JP }), f(8, 2, F)],
  sideflip: [...run, g(4, { moveZ: -1 }), g(1, { moveZ: -1, ...JP }), f(12, 2, { moveZ: -1, ...J })],
  backflip: [at(...OPEN), g(30), g(4, CP), g(1, { ...C, ...JP }), f(16, 2, J)],
  crouch: [at(...OPEN), g(30), g(1, CP), f(4, 2, C), f(4, 6, C)],
  crawl: [at(...OPEN), g(30), g(4, CP), f(8, 2, { ...C, ...F })],
  pound: [...run, g(1, { ...F, ...JP }), g(10, { ...F, ...J }), g(1, CP), f(16, 1, C), f(8, 2)],
  punch1: [at(...OPEN), g(40), g(1, AP), f(8, 1, {})],
  punch: [at(...OPEN), g(40), g(1, AP), f(4, 1, {}), g(1, AP), f(5, 1, {}), g(1, AP), f(7, 1, {})],
  punch15: [at(...OPEN), g(40), g(1, AP), f(3, 2, {}), g(1, AP), f(3, 2, {}), g(1, AP), f(2, 2, {}), f(8, 2)],
  sweep: [at(...OPEN), g(30), g(4, CP), g(1, { ...C, ...AP }), f(8, 2, C)],
  jumpKick: [at(...OPEN), g(30), g(1, JP), g(4, J), g(1, AP), f(8, 2, {})],
  wallKick: [['kick'], f(8, 2), f(8, 2)],
  swim: [at(-6200, 430, 5200, 0), g(50), f(4, 3), g(1, JP), f(12, 2, F)],
  swimUnder: [at(-6200, 200, 5200, 0), g(30), g(1, { ...F, ...JP }), f(8, 2, F), g(1, { ...F, ...AP }), f(8, 2, F)],
  blj: [at(...OPEN), g(20), g(26, F), g(1, { ...F, ...CP }), f(16, 1, {})],
  sprint: [at(...OPEN), g(20), g(20, F), js('__bbw.sim.player.setForward(80)'), f(16, 2, F)],
  fast4: [at(...OPEN), g(20), g(20, F), js('__bbw.sim.player.setForward(450)'), f(16, 1, F)],
  fast12: [at(...OPEN), g(20), g(20, F), js('__bbw.sim.player.setForward(1500)'), f(8, 1, F)],
  wheel: [at(...OPEN), g(20), g(20, F), js('__bbw.sim.player.setForward(170)'), f(16, 1, F)],
  ragdoll: [at(...OPEN), g(20), js('const p=__bbw.sim.player; p.setForward(75); p.vel.y=40; p.grounded=false; p.ragdollSpeed=75; p.setAction("ragdoll")'), f(24, 3), f(8, 2)],
  bonk: [at(...OPEN), g(20), js('const p=__bbw.sim.player; p.setForward(-20); p.vel.y=20; p.grounded=false; p.setAction("bonk"); '), f(16, 2)],
  tpose: [at(-1600, 800, 7000, Math.PI / 2), g(1), js('__bbw.sim.player.setForward(40)'), g(1, { ...F, ...JP, ...CP, ...AP }), f(8, 3, F)],
  fall: [at(-1600, 3400, 7000, Math.PI / 2), f(24, 4)],
  carry: [['crate'], f(8, 4), f(8, 2, F), g(1, { ...F, ...JP }), f(8, 2, { ...F, ...J })],
  ride: [['crate'], g(1, JP), g(6, J), g(1, CP), g(3, A), f(8, 4, A), g(150, A), g(80, A), f(8, 2, A), g(20, A), f(8, 3, A)],
  hang: [['ledge'], f(8, 3), g(1, JP), f(8, 1)],
  star: [js('window.R.hero(260, 700, 1300, 0)'), g(30, F), f(16, 3)],
  // ---- one per GlitchId, done with real hands where a field is enough for it, reported to the real sim where it takes a building
  gBlj: [at(...OPEN), g(20), js('const p=S.player; p.setForward(-50); p.setAction("longJump"); p.vel.y=12; p.grounded=false'), mash(24, 1, 4, C)],
  gStairs: [at(3000 + Math.sin(0.9) * 130, 500, -2150 + Math.cos(0.9) * 130, 0.9 + Math.PI), g(20), mash(32, 1, 3, { ...C, moveZ: -1 })],
  gPinned: [at(...OPEN), g(20), js('R.pin(-600)'), f(8, 2, C), js('R.pin(-9000)'), f(8, 2, C)],
  gTunnel: [at(6550, 900, 1500, Math.PI / 2), g(30), js('S.player.setForward(330); S.player.setAction("walk")'), f(16, 1, F)],
  gParallel: [at(0, 345, 9000, 0), g(10), js('const p=S.player; p.setForward(-13500); p.setAction("longJump"); p.vel.y=30; p.grounded=false'), f(16, 1, C)],
  gArrive: [at(-1600 + 32768, 345, 7000, Math.PI / 2), g(20), js('R.say("parallel", 3)'), f(8, 7)],
  gUpwarp: [...run, js('S.player.setForward(120); R.say("upwarp", 3)'), f(8, 1, F)],
  gMagnet: [['ledge'], js('R.say("ledgeMagnet", 3)'), f(16, 1)],
  gFirstie: [['kick'], js('S.player.setForward(90); R.say("firstie", 2)'), f(16, 1)],
  gFlip: [...run, js('const p=S.player; p.setForward(-160); p.setAction("longJump"); p.vel.y=25; p.grounded=false'), f(3, 1, C), g(1, AP), f(13, 1, {})],
  gStorage: [...run, g(1, { ...F, ...JP }), g(9, { ...F, ...J }), g(1, CP), g(1, AP), f(4, 1, {}), g(1, CP), g(1, AP), f(4, 1, {}), g(1, CP), g(1, AP), f(4, 1, {}), ['ground', {}], g(12), f(4, 3), g(1, JP), f(8, 1, J)],
  gFull: [at(...OPEN), g(30), js('S.player.poundStored = 20'), f(4, 3), js('S.player.poundStored = 60'), f(4, 3), js('S.player.poundStored = 200'), f(4, 3), js('S.player.poundStored = 900'), f(8, 3), g(1, JP), f(4, 1, J)],
  gSwim: [at(-1600, 900, 7000, Math.PI / 2), js('const p=S.player; p.swimming=true; p.grounded=false; p.setAction("swim"); R.say("airSwim", 2)'), f(8, 3, { ...F, ...J }), g(1, { ...F, ...AP, ...J }), f(8, 2, { ...F, ...J }), f(8, 3, {})],
  gClone: [['crate'], ['mash', 16, 1, 5, 'attack', {}]],
  gPause: [...run, g(1, { ...F, ...JP }), g(14, { ...F, ...J }), ['paused'], f(1, 1, { ...F, resumed: true }), f(6, 2, F), g(1, { ...F, ...JP }), f(8, 1, { ...F, ...J })],
  gCorner: [at(-6300 + Math.sin(-0.42) * 420, 800, -8350 + Math.cos(-0.42) * 420, -0.42 + Math.PI), g(20), g(10, F), f(24, 2, F)],
  gSlope: [...run, js('S.player.setForward(60); S.player.setAction("crouchSlide")'), ['held', 8, 2, 'slopeInvert', C]],
  gCancel: [at(...OPEN), g(20), js('const p=S.player; p.setForward(75); p.vel.y=40; p.grounded=false; p.ragdollSpeed=75; p.setAction("ragdoll")'), g(14), f(4, 1), js('S.player.sinceBounce=0'), g(1, JP), f(11, 1, J)],
  gTpose: [at(-1600, 800, 7000, Math.PI / 2), g(1), js('S.player.setForward(40)'), g(1, { ...F, ...JP, ...CP, ...AP }), f(8, 1, F), f(8, 4, F)],
  gStrafe: [...run, js('const p=S.player; p.setForward(80); p.setAction("jump"); p.vel.y=40; p.grounded=false'), ['held', 16, 1, 'airStrafe', { moveZ: 1, moveX: 1 }]],
  gBhop: [...run, js('S.player.setForward(70)'), g(1, { ...F, ...JP }), js('R.say("bhop", 2)'), f(8, 1, { ...F, ...J }), ['ground', F], g(1, { ...F, ...JP }), js('R.say("bhop", 3)'), f(7, 1, { ...F, ...J })],
  gSurf: [at(...OPEN), g(20), js('const p=S.player; p.setForward(110); p.setAction("surf")'), ['held', 8, 1, null, F, 'surf'], js('const p=S.player; p.setAction("freefall"); p.vel.y=50; p.grounded=false; R.say("surfBoost", 3)'), f(8, 1, F)],
  gLaunch: [at(-1600, 700, 7000, Math.PI / 2), js('const p=S.player; p.grounded=false; p.setForward(300); p.vel.y=70; p.setAction("freefall", 2); R.say("npcStorage", 5)'), f(16, 1)],
  gOverflow: [at(-1600, 900, 7000, Math.PI / 2), js('const p=S.player; p.grounded=false; p.setForward(60); p.setAction("freefall"); R.say("overflow", 20)'), f(32, 2)],
  // ---- how fast is he, and where
  v300: [at(...OPEN), g(20), g(20, F), js('S.player.setForward(300)'), f(8, 1, F)],
  v1000: [at(...OPEN), g(20), g(20, F), js('S.player.setForward(1000)'), f(8, 1, F)],
  air1000: [at(-9000, 3000, 7000, Math.PI / 2), js('const p=S.player; p.grounded=false; p.setForward(1000); p.vel.y=60; p.setAction("jump")'), f(8, 1, F)],
  air4000: [at(-9000, 3000, 7000, Math.PI / 2), js('const p=S.player; p.grounded=false; p.setForward(4000); p.vel.y=160; p.setAction("jump")'), f(8, 1, F)],
  air12000: [at(-9000, 6000, 7000, Math.PI / 2), js('const p=S.player; p.grounded=false; p.setForward(12000); p.vel.y=300; p.setAction("jump")'), f(8, 1, F)],
  air30000: [at(-9000, 9000, 7000, Math.PI / 2), js('const p=S.player; p.grounded=false; p.setForward(30000); p.vel.y=300; p.setAction("jump")'), f(8, 1, F)],
  back30000: [at(-9000, 9000, 7000, Math.PI / 2), js('const p=S.player; p.grounded=false; p.setForward(-30000); p.vel.y=300; p.setAction("longJump")'), f(8, 1, C)],
  up8000: [at(-9000, 9000, 7000, Math.PI / 2), js('const p=S.player; p.grounded=false; p.setForward(30); p.vel.y=8000; p.setAction("jump")'), f(8, 1, F)],
  far: [at(-1600 + 32768 * 3, 345, 7000 + 32768 * 2, Math.PI / 2), g(20), f(4, 5), g(20, F), f(8, 2, F), g(1, { ...F, ...JP }), f(4, 4, { ...F, ...J })],
};
export default async ({ page, evaluate, log }) => {
  const names = (process.env.ROWS ?? 'run').split(' '), view = process.env.VIEW ?? 'chase', out = process.env.OUT ?? names.join('_'), size = Number(process.env.SIZE ?? 240), cols = Number(process.env.COLS ?? 8);
  await evaluate(([view, size, cols]) => {
    const B = globalThis.__bbw, R = globalThis.R = { cells: [], crate: null };
    B.advance(5);
    R.V = { side: [Math.PI / 2, 3.6, 0.9, 0.75], front: [0.35, 3.4, 1.1, 0.8], corner: [0.7, 4.4, 1.9, 0.9], back: [Math.PI + 0.3, 3.4, 1.3, 0.8], back0: [Math.PI, 3.6, 1.5, 0.85], three: [Math.PI * 0.72, 3.6, 1.2, 0.8] }[view];
    if (view !== 'chase' && !R.V) throw new Error('no view ' + view);
    const real = B.shell.update;
    if (R.V) B.shell.update = (fr, c, ...more) => {
      real.call(B.shell, fr, c, ...more);
      const [a, d, up, lookAt] = R.V, y = (R.yaw ?? fr.playerYaw) + a, p = fr.playerPos;
      c.position.set(p.x + Math.sin(y) * d, p.y + up, p.z + Math.cos(y) * d); c.lookAt(p.x, p.y + lookAt, p.z); c.fov = 50; c.updateProjectionMatrix();
    };
    R.hero = (x, y, z, yaw = 0) => { B.sim.teleport({ x, y, z }, yaw); R.yaw = yaw; };
    R.snap = () => {
      const c = document.querySelector('#game'), k = 1280 / c.width, s = size, src = s / k, p = B.sim.player, v = B.character.object.position.clone(); v.y += 0.85; v.project(B.renderer.camera);
      const x = R.V ? c.width / 2 : (v.x * 0.5 + 0.5) * c.width, y = R.V ? c.height / 2 : (0.5 - v.y * 0.5) * c.height;
      const o = document.createElement('canvas'); o.width = o.height = s; const g = o.getContext('2d'); g.imageSmoothingEnabled = false;
      const want = R.V ? c.height : src;
      g.drawImage(c, x - want / 2, y - want / 2, want, want, 0, 0, s, s);
      g.font = '11px sans-serif'; const t = `${p.action} ${p.actionTicks} v${Math.round(p.forwardVel)}`; g.fillStyle = '#000c'; g.fillRect(0, 0, g.measureText(t).width + 6, 14); g.fillStyle = '#fff'; g.fillText(t, 3, 11);
      return o;
    };
    R.row = (name, steps) => {
      if (R.stay) { delete B.sim.player.update; R.stay = null; }
      const row = [], S = B.sim, turn = i => { if (i?.raw) { const { raw, ...rest } = i; return rest; } const f = i?.moveZ ?? 0, y = R.yaw ?? 0; return i && f ? { ...i, moveX: Math.sin(y) * f, moveZ: Math.cos(y) * f } : i; };
      for (const [what, ...a] of steps) {
        if (what === 'go') B.advance(a[0], turn(a[1]));
        else if (what === 'at') R.hero(...a);
        else if (what === 'js') new Function('B', 'R', 'S', a[0])(B, R, S);
        else if (what === 'film') for (let i = 0; i < a[0]; i++) { B.advance(a[1], turn(a[2])); row.push(R.snap()); }
        else if (what === 'mash') { let t = 0; for (let i = 0; i < a[0]; i++) { for (let j = 0; j < a[1]; j++) B.advance(1, { ...turn(a[4]), ...(t++ % a[2] === 0 ? { [a[3]]: true, [a[3] + 'Pressed']: true } : {}) }); row.push(R.snap()); } }
        // Something the sim would go on reporting, or an action it would leave at once, held on to.
        else if (what === 'held') for (let i = 0; i < a[0]; i++) { for (let j = 0; j < a[1]; j++) { if (a[2]) R.say(a[2], 2); if (a[4] && S.player.action !== a[4]) S.player.action = a[4]; B.advance(1, turn(a[3])); } row.push(R.snap()); }
        else if (what === 'ground') { for (let i = 0; i < 200 && !S.player.grounded; i++) B.advance(1, turn(a[0])); }
        // Time stands still for everybody but the picture.
        else if (what === 'paused') B.character.wasPaused = true;
        else if (what === 'crate') {
          const c = R.crate ??= S.entities.find(e => e.kind === 'crate' && e.active);
          R.hero(-1600, 345, 7000, Math.PI / 2); B.advance(15); const q = S.player.pos;
          c.put({ x: q.x + 115, y: q.y + 5, z: q.z }, 0, 0, 0); c.jumpTo(c.pos); B.advance(6); B.advance(1, { attack: true, attackPressed: true });
          if (S.player.heldId === null) throw new Error('no crate in hand'); B.advance(15); }
        else if (what === 'ledge') { R.ledge(); }
        else if (what === 'kick') {
          R.hero(3160, 345, 9300, 0); B.advance(10);
          for (let i = 0; i < 60; i++) { B.advance(1, { moveZ: 1, ...(i === 6 ? { jump: true, jumpPressed: true } : i > 6 ? { jump: true } : {}) }); if (S.player.wallNormal && !S.player.grounded && i > 10) break; }
          B.advance(2, { moveZ: 1 }); B.advance(1, { moveZ: -1, jump: true, jumpPressed: true });
          if (S.player.action !== 'wallKick') throw new Error('no wall kick but ' + S.player.action);
        }
        else throw new Error('step ' + what);
      }
      for (let i = 0; i < row.length; i += cols) R.cells.push([i ? '' : name, row.slice(i, i + cols)]);
    };
    /** Report a glitch as if the sim had: the first time, and again after a while, with an event. */
    const step = B.sim.step, late = [], told = new Map();
    B.sim.step = i => [...step.call(B.sim, i), ...late.splice(0)];
    R.say = (id, power) => { const { player, tick } = B.sim; player.glitch(id, power); if (tick - (told.get(id) ?? -99) > 45) late.push({ type: 'glitch', id, power, pos: { ...player.pos } }); told.set(id, tick); };
    /** All that speed backwards, and something solid behind: he stays where he is. */
    R.pin = v => { const S = B.sim, p = S.player; p.setForward(v); p.setAction('crouchSlide'); if (R.stay) return; R.stay = p.update; p.update = function (i) { const { x, y, z } = this.pos, was = this.forwardVel; R.stay.call(this, i); Object.assign(this.pos, { x, y, z }); Object.assign(this.prevPos, { x, y, z }); this.setForward(was); }; };
    /** Any wall with an edge to hang from: the mushroom nearest to the start, from all sides. */
    R.ledge = () => {
      const S = B.sim;
      for (const [x, y, z, yaw] of [[8890, 690, 200, Math.PI], [2140, 900, 2090, 0], [1500, 420, -600, Math.PI], [3160, 345, 9900, 0], [700, 345, 9000, 0]]) for (const back of [100, 200, 300, 400]) {
        R.hero(x - Math.sin(yaw) * back, y, z - Math.cos(yaw) * back, yaw); B.advance(5);
        B.advance(1, { moveX: Math.sin(yaw), moveZ: Math.cos(yaw), jump: true, jumpPressed: true });
        for (let i = 0; i < 40; i++) { B.advance(1, { moveX: Math.sin(yaw), moveZ: Math.cos(yaw), jump: true }); if (S.player.action === 'ledgeHang') return; }
      }
      throw new Error('no ledge');
    };
    R.sheet = () => { const cells = R.cells.splice(0, Math.max(1, Math.floor(1920 / size)));
      const o = document.createElement('canvas'); o.width = cols * size; o.height = cells.length * size; const g = o.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, o.width, o.height);
      cells.forEach(([name, row], j) => { row.forEach((c, i) => g.drawImage(c, i * size, j * size)); g.font = 'bold 16px sans-serif'; if (name) { g.fillStyle = '#ff0'; g.fillRect(0, j * size + 16, g.measureText(name).width + 8, 20); g.fillStyle = '#000'; g.fillText(name, 4, j * size + 31); } });
      return o.toDataURL('image/png');
    };
  }, [view, size, cols]);
  await evaluate(crt => globalThis.__bbw.renderer.setOptions({ resolution: 0.5, crt }), Number(process.env.CRT ?? 0));
  if (process.env.JS) await evaluate(js => { new Function('B', 'R', 'S', js)(globalThis.__bbw, globalThis.R, globalThis.__bbw.sim); }, process.env.JS);
  for (const n of names) { if (!ROWS[n]) throw new Error('no row ' + n); try { await evaluate(([n, s]) => { R.row(n, s); return 0; }, [n, ROWS[n]]); } catch (e) { log(`${n}: ${e.message.split('\n')[0]}`); } }
  for (let i = 0; await evaluate(() => R.cells.length); i++) {
    const url = await evaluate(() => R.sheet()), path = new URL(`../shots/hero-reel-${out}${i || ''}.png`, import.meta.url).pathname;
    writeFileSync(path, Buffer.from(url.split(',')[1], 'base64'));
    log(path);
  }
};
