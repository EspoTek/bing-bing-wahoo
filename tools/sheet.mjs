/** For look scripts (tools/look.mjs): helpers inside the page for placing camera, hero and people, and many pictures on one labelled sheet. Used by fx-sheet.mjs and people-reel.mjs. */
import { writeFileSync } from 'node:fs';
export const setup = evaluate => evaluate(() => {
  const B = globalThis.B = globalThis.__bbw;
  // Without the television: scanlines beat with the pixels of a sheet.
  B.renderer.setOptions({ resolution: 0.5, crt: 0 });
  B.advance(5);
  globalThis.of = (kind, variant, n = 0) => { const e = B.sim.entities.filter(e => e.kind === kind && (!variant || e.variant === variant))[n]; if (!e) throw new Error('no ' + kind + ' ' + variant); return e; };
  globalThis.star = id => { const i = B.level.entities.findIndex(e => e.kind === 'star' && e.id === id); return B.sim.entities[i]; };
  /** Camera in front of something: angle from its yaw, distance, height above its feet, look-at height; metres. */
  globalThis.look = (e, a, d, up, at = 1, yaw = true) => { B.shell.update = (f, c) => { const p = e.pos ?? { x: f.playerPos.x * 100, y: f.playerPos.y * 100, z: f.playerPos.z * 100 }, y = (yaw ? (e.yaw ?? f.playerYaw) : 0) + a; const x = p.x / 100, h = p.y / 100, z = p.z / 100; c.position.set(x + Math.sin(y) * d, h + up, z + Math.cos(y) * d); c.lookAt(x, h + at, z); }; };
  /** Fixed camera, metres. */
  globalThis.fix = (x, y, z, tx, ty, tz) => { B.shell.update = (f, c) => { c.position.set(x, y, z); c.lookAt(tx, ty, tz); }; };
  globalThis.hero = (x, y, z, yaw = 0) => B.sim.teleport({ x, y, z }, yaw);
  globalThis.go = (n, i = {}) => B.advance(n, i);
  globalThis.force = (e, state, data = {}, t = 0) => { e.state = state; e.stateTicks = t; Object.assign(e.data, { look: 0, lookPitch: 0 }, data); };
  globalThis.info = () => { const i = B.renderer.gl.info; return { calls: i.render.calls, tris: i.render.triangles }; };
});
/** cells: [label, function that sets the picture up, run in the page]. Writes a png. */
export async function sheet(evaluate, path, cols, cells, w = 480, h = 270) {
  await evaluate(([cols, n, w, h]) => { const c = globalThis.SH = document.createElement('canvas'); c.width = cols * w; c.height = Math.ceil(n / cols) * h; c.getContext('2d').imageSmoothingEnabled = false; }, [cols, cells.length, w, h]);
  for (let i = 0; i < cells.length; i++) await evaluate(([i, cols, w, h, label, src]) => {
    (0, eval)('(' + src + ')')(); if (globalThis.G) label += '  [' + G.state + ' ' + G.stateTicks + ']';
    const g = globalThis.SH.getContext('2d'), x = (i % cols) * w, y = Math.floor(i / cols) * h;
    g.drawImage(document.querySelector('#game'), x, y, w, h);
    g.font = '13px sans-serif'; g.fillStyle = '#000'; g.fillRect(x, y, g.measureText(label).width + 8, 17); g.fillStyle = '#fff'; g.fillText(label, x + 4, y + 13);
  }, [i, cols, w, h, cells[i][0], cells[i][1].toString()]);
  const url = await evaluate(() => globalThis.SH.toDataURL('image/png'));
  writeFileSync(path, Buffer.from(url.split(',')[1], 'base64'));
}
