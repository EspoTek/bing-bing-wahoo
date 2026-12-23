/**
 * Does the picture flash? A stretch of a route, a frame a tick (half of what a player sees, so the jumps are at their biggest): how much the brightness changes from one to the next, and
 * how many times a second a part of the picture goes up and down by a tenth or more (the guidelines for photosensitive people allow three, over a quarter of the picture). And the frames.
 *   ROUTE=plaza-east FROM=560 N=48 [RAW=1] node tools/look.mjs tools/flash-meter.mjs --size 1280x720     Picture: shots/flash-meter.png      RAW: without render/rush.ts, to compare.
 */
import { writeFileSync } from 'node:fs';
export default async ({ page, url, evaluate, log }) => {
  const { ROUTE = 'plaza-east', FROM = 560, N = 48, RAW } = process.env;
  await page.goto('about:blank'); await page.goto(`${url}&tas=${ROUTE}`, { waitUntil: 'load' }); await page.waitForFunction(() => '__bbw' in globalThis, null, { timeout: 180_000 });
  const { png, text } = await evaluate(([from, n, raw]) => {
    const B = globalThis.__bbw, R = B.renderer, real = R.render.bind(R), game = document.querySelector('#game'); R.setOptions({ resolution: 0.5, crt: 0 });
    if (raw) R.speed.update = () => ({ ...R.speed.now, middle: 0, edge: 0 });
    R.render = () => {}; B.advance(from - 12); R.render = real; B.advance(11);
    const cols = 6, w = 426, h = 240, sheet = document.createElement('canvas'), g = sheet.getContext('2d'); sheet.width = cols * w; sheet.height = Math.ceil(n / cols) * h;
    const small = document.createElement('canvas'), q = small.getContext('2d', { willReadFrequently: true }), W = 32, H = 18, light = []; small.width = W; small.height = H;
    const lin = v => ((v / 255 + 0.055) / 1.055) ** 2.4;
    for (let i = 0; i < n; i++) {
      B.advance(1);
      const { player: p, tick } = B.sim, x = (i % cols) * w, y = Math.floor(i / cols) * h; g.drawImage(game, x, y, w, h); g.fillStyle = '#fff'; g.font = '13px sans-serif'; g.fillText(`${tick} ${p.action} ${Math.round(Math.hypot(p.vel.x, p.vel.y, p.vel.z))}`, x + 4, y + 13);
      q.drawImage(game, 0, 0, W, H); const d = q.getImageData(0, 0, W, H).data; light.push(Array.from({ length: W * H }, (_, j) => 0.2126 * lin(d[j * 4]) + 0.7152 * lin(d[j * 4 + 1]) + 0.0722 * lin(d[j * 4 + 2])));
    }
    let mean = 0, worst = 0, cell = 0;
    const turns = new Array(W * H).fill(0), way = new Array(W * H).fill(0), peak = light[0].slice();
    for (let i = 1; i < n; i++) {
      const a = light[i - 1], b = light[i], all = Math.abs(b.reduce((s, v, j) => s + v - a[j], 0)) / a.length; mean += all; worst = Math.max(worst, all); cell += b.reduce((s, v, j) => s + Math.abs(v - a[j]), 0) / a.length;
      b.forEach((v, j) => { if (way[j] * (v - peak[j]) > 0) peak[j] = v; else if (Math.abs(v - peak[j]) >= 0.1) { way[j] = Math.sign(v - peak[j]); turns[j]++; peak[j] = v; } });
    }
    turns.sort((a, b) => a - b); const rate = share => (turns[Math.floor(turns.length * share)] / 2 / (n / 30)).toFixed(1);
    return { png: sheet.toDataURL('image/png'), text: `brightness (0..1) from frame to frame: the whole picture ${(mean / (n - 1)).toFixed(4)}, at worst ${worst.toFixed(3)}; one spot ${(cell / (n - 1)).toFixed(4)}. Flashes a second: half of the picture up to ${rate(0.5)}, three quarters of it up to ${rate(0.75)}` };
  }, [Number(FROM), Number(N), RAW]);
  log(text);
  const path = new URL('../shots/flash-meter.png', import.meta.url).pathname;
  writeFileSync(path, Buffer.from(png.split(',')[1], 'base64')); log(path);
};
