/**
 * Gulper, thief, screamer, belly and watcher in the real game with their real behaviour, moment by moment: ONLY=thief,belly node tools/look.mjs tools/people-reel.mjs
 * (screamer0 and screamer1 are two of them.) Pictures: shots/people-reel-<name>.png. The other six: people-reel-six.mjs.
 */
import { setup, sheet } from './sheet.mjs';
export default async ({ page, evaluate, log }) => {
  await page.setViewportSize({ width: 960, height: 540 });
  await setup(evaluate);
  const P = n => new URL(`../shots/people-reel-${n}.png`, import.meta.url).pathname;
  await evaluate(() => {
    globalThis.beside = (e, dx, dz, yaw, wait = 200) => { hero(e.pos.x + dx, e.pos.y + 20, e.pos.z + dz, yaw ?? Math.atan2(-dx, -dz)); };
    globalThis.meet = (e) => { for (let i = 0; i < 40; i++) B.advance(1); };
    globalThis.game = () => { delete B.shell.update; };
  });
  const only = process.env.ONLY?.split(',');
  const run = async (name, cells) => { if (!only || only.includes(name)) { await sheet(evaluate, P(name), 5, cells, 480, 270); log(name); } };
  await evaluate(() => {
    /** The hero this far from somebody at an angle to where they face now, looking at them. */
    globalThis.by = (e, d, a = 0) => { const y = e.yaw + a, x = Math.sin(y), z = Math.cos(y); hero(e.pos.x + x * d, e.pos.y + 25, e.pos.z + z * d, y + Math.PI); };
    globalThis.off = (dx, dz) => hero(G.pos.x + dx, G.pos.y + 25, G.pos.z + dz, Math.atan2(-dx, -dz));
    globalThis.walkIn = () => { for (let i = 0; i < 200 && G.state !== 'swallow'; i++) { const p = B.sim.player.pos, x = G.pos.x - p.x, z = G.pos.z - p.z, l = Math.hypot(x, z) || 1; go(1, i > 40 ? { moveX: x / l, moveZ: z / l } : {}); } if (G.state !== 'swallow') throw new Error('never swallowed: ' + G.state + JSON.stringify(B.sim.player.pos) + JSON.stringify(G.pos)); };
    globalThis.until = (state, most = 200, each) => { for (let i = 0; i < most && G.state !== state; i++) { each?.(); go(1); } if (G.state !== state) console.warn('never ' + state + ', still ' + G.state); };
  });
  await run('gulper', [
    ['idle', () => { globalThis.G = of('npc', 'gulper', 2); off(-1900, -300); go(40); look(G, 0.4, 5, 1.8, 1); go(5); }],
    ['idle', () => { go(20); }],
    ['notice', () => { off(-780, -200); go(1); until('notice'); look(G, 0.6, 5, 1.7, 1); go(5); }], ['notice', () => { go(12); }],
    ['his camera', () => { game(); go(30); }],
    ['inhale', () => { off(-370, -120); until('inhale'); look(G, 0.9, 6, 2, 1); go(4); }], ['inhale', () => { go(10); }],
    ['his camera', () => { game(); go(4); }],
    ['swallow', () => { look(G, 0.9, 6, 1.8, 1); walkIn(); }], ['+1', () => go(1)], ['+2', () => go(2)], ['+2', () => go(2)], ['+2', () => go(2)], ['+3', () => go(3)], ['+3', () => go(3)], ['+4', () => go(4)], ['+4', () => go(4)], ['+3', () => go(3)], ['+3', () => go(3)], ['+4', () => go(4)], ['+4', () => go(4)], ['+4', () => go(4)], ['+4', () => go(4)], ['+4', () => go(4)], ['+4', () => go(4)],
    ['spit', () => { until('spit'); }], ['spit +1', () => go(1)], ['+2', () => go(2)], ['+3', () => go(3)], ['+4', () => go(4)], ['sated', () => go(8)], ['burp', () => go(16)], ['sated', () => go(22)],
    ['again, his camera', () => { off(-370, -500); go(60); game(); off(-370, -120); walkIn(); go(1); }], ['+4', () => go(4)], ['+10', () => go(10)], ['+15', () => go(15)], ['+15', () => go(15)], ['spit', () => { until('spit'); go(1); }], ['+4', () => go(4)],
  ]);
  await run('thief', [
    ['plaza', () => { globalThis.G = of('npc', 'thief', 1); off(1900, 1500); go(60); if (G.state !== 'idle') throw new Error(G.state); look(G, 0.4, 5, 1.8, 1); go(5); }], ['idle', () => { go(20); }], ['idle', () => { go(20); }],
    ['notice', () => { off(480, 200); go(1); until('notice'); look({ pos: G.pos, yaw: G.yaw }, 0.7, 6, 2, 1); go(8); }], ['you', () => go(11)], ['star', () => go(8)], ['you', () => { go(8); }],
    ['steal', () => { until('steal'); look({ pos: G.pos, yaw: G.yaw }, 0.7, 6, 2, 1); go(2); }], ['steal', () => go(5)], ['steal, his camera', () => { game(); go(4); }], ['steal', () => { look(G, 0.6, 6, 2, 1); go(8); }],
    ['flee', () => { until('flee'); go(8); }], ['flee', () => { look(G, 1.6, 6, 1.6, 1); go(9); }], ['flee', () => { look(G, 2.8, 5, 1.6, 1); go(7); }], ['his camera', () => { game(); go(3); }],
    ['laugh', () => { by(G, 1200); until('laugh', 500, () => by(G, 1200, 2)); look(G, 0.5, 6, 2, 1.2); go(5); }], ['laugh', () => go(9)], ['laugh', () => go(9)], ['laugh', () => go(9)], ['laugh', () => go(30)],
    ['caught', () => { look({ pos: G.pos, yaw: G.yaw }, 0.8, 6, 2, 1); by(G, 20); until('caught', 90, () => by(G, 20)); go(6); }], ['caught', () => { by(G, 500); go(24); }],
    ['sulk', () => { until('sulk'); go(20); }], ['sulk', () => go(30)], ['sulk, front', () => { look(G, 0.1, 3.4, 1.0, 0.7); go(3); }],
  ]);
  for (const n of [0, 1]) await run('screamer' + n, [
    ['idle', `() => { globalThis.G = of('npc', 'screamer', ${n}); by(G, 1300, Math.PI); go(40); look(G, 2.4, 3.4, 1.6, 0.9); go(5); }`], ['idle', () => go(9)],
    ['notice', () => { by(G, 700, Math.PI); G.sinceScream = 900; go(1); until('notice'); go(16); }], ['notice', () => { go(10); }], ['notice', () => { go(14); }], ['notice, his camera', () => { game(); go(14); }],
    ['rush', () => { until('rush'); go(2); }], ['rush', () => { go(1); }], ['rush', () => { go(1); }], ['scream', () => { until('scream'); go(1); }], ['+3', () => go(3)], ['+5', () => go(5)], ['+8', () => go(8)], ['+12', () => go(12)], ['leave', () => { until('leave'); go(2); }], ['leave', () => { go(5); }], ['leave', () => { go(12); }],
    ['again, side', () => { go(80); by(G, 700, Math.PI); G.sinceScream = 900; go(1); until('scream'); look(G, 1.4, 8, 2, 2); go(4); }], ['x', () => { go(16); }], ['x', () => { look(G, -1.4, 5, 2, 1); until('leave'); go(8); }],
  ]);
  await run('belly', [
    ['rod', () => { const g = globalThis.G = of('npc', 'belly', 3); beside(g, 700, 900); go(60); game(); go(2); }],
    ['asleep', () => { hero(G.pos.x + 1200, G.pos.y, G.pos.z + 900); look(G, 0.9, 5, 2.4, 0.7); go(30); }], ['asleep', () => { look(G, 2.4, 5, 2.4, 0.7); go(12); }],
    ['awake', () => { hero(G.pos.x + 400, G.pos.y, G.pos.z + 200); go(20); }],
    ['jump on', () => { hero(G.pos.x, G.pos.y + 700, G.pos.z); look(G, 0.9, 6, 2.6, 1.2); for (let i = 0; i < 60 && G.state !== 'squash'; i++) go(1); }], ['+2', () => go(2)], ['+2', () => go(2)], ['+3', () => go(3)], ['+5', () => go(5)], ['wobble', () => go(12)],
    ['game cam', () => { game(); hero(G.pos.x, G.pos.y + 900, G.pos.z); for (let i = 0; i < 60 && G.state !== 'squash'; i++) go(1); go(1); }], ['+3', () => go(3)], ['punched', () => { hero(G.pos.x + 170, G.pos.y + 5, G.pos.z, -Math.PI / 2); look(G, 1.6, 9, 3, 1.5); go(10); go(2, { attack: true, attackPressed: true }); go(4); }], ['+8', () => go(8)], ['+20', () => go(20)],
  ]);
  await run('watcher', [
    ['restaurant', () => { const g = globalThis.G = of('npc', 'watcher', 1); hero(g.pos.x + 300, g.pos.y + 20, g.pos.z + 500); go(30); look(g, 0.4, 4, 1.6, 1.1); go(2); }], ['close', () => { look(G, 0.1, 1.4, 1.65, 1.5); go(2); }],
    ['stop', () => { const g = globalThis.G = of('npc', 'watcher', 4); hero(g.pos.x + 200, g.pos.y + 20, g.pos.z + 300); go(30); look(g, 0.4, 4, 1.6, 1.1); go(2); }],
    ['near 3', () => { G.data.near = 3; go(1); }], ['near 3 close', () => { look(G, -0.3, 2.6, 1.3, 0.9); go(1); }], ['his camera', () => { hero(G.pos.x + 200, G.pos.y + 20, G.pos.z + 300); game(); go(20); }],
    ['flung', () => { look(G, 1.6, 10, 3, 1.5); hero(G.pos.x - 130, G.pos.y + 5, G.pos.z, Math.PI / 2); go(8); go(2, { attack: true, attackPressed: true }); go(4); }], ['flung', () => go(8)], ['flung', () => go(30)], ['returning', () => { for (let i = 0; i < 400 && G.state !== 'returning'; i++) go(1); go(10); }],
  ]);
  log(JSON.stringify(await evaluate(() => info())));
};
