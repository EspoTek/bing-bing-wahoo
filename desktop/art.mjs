/**
 * Pictures for the Steam library, taken from the running game: node tools/look.mjs desktop/art.mjs   -> shots/steam
 * The lettering is the game's own (src/shell/pixels.ts), so this needs the dev server and not --file.
 */
import { mkdirSync } from 'node:fs';
const out = new URL('../shots/steam/', import.meta.url).pathname;
mkdirSync(out, { recursive: true });

export default async ({ page, evaluate, advance, log }) => {
  /** Lines of lettering, u screen pixels per art pixel, with its top left corner at x, y. */
  const letter = (lines, u, x, y) => evaluate(async ([lines, u, x, y]) => {
    const { drawText, textWidth, PALETTE } = await import('/src/shell/pixels.ts');
    document.querySelector('#logo')?.remove();
    const c = document.createElement('canvas'), width = Math.max(...lines.map(l => textWidth(l, true)));
    c.id = 'logo'; c.width = width + 14; c.height = lines.length * 18 + 10;
    const g = c.getContext('2d'), fills = [PALETTE.yellow, PALETTE.orange, PALETTE.teal], sides = [PALETTE.amber, PALETTE.rust, PALETTE.deep];
    lines.forEach((line, n) => drawText(g, line, 5 + (width - textWidth(line, true)) / 2, 4 + n * 18, { fill: fills[n % 3], side: sides[n % 3], line: PALETTE.line, depth: 3, big: true, shift: i => ({ x: 0, y: [0, -2, 1, -1, 2][(i + n * 2) % 5] }) }));
    c.style.cssText = `position:fixed; left:${x ?? (innerWidth - c.width * u) / 2}px; top:${y}px; width:${c.width * u}px; height:${c.height * u}px; image-rendering:pixelated`;
    document.body.append(c);
  }, [lines, u, x, y]);
  /** The hero at x, y, z with the camera `away` metres off, `turn` round him from the front, `up` over his feet and looking at `at` over them, `aside` to his side. */
  const pose = async (width, height, [x, y, z, yaw], { away, turn, up, at, aside = 0, fov = 50, ticks = 40 }) => {
    await page.setViewportSize({ width, height });
    await evaluate(([x, y, z, yaw, away, turn, up, at, aside, fov]) => {
      const B = globalThis.__bbw;
      B.renderer.setOptions({ resolution: 1, crt: 0 });
      B.sim.teleport({ x, y, z }, yaw);
      B.shell.update = (frame, c) => {
        const p = frame.playerPos, a = yaw + turn, sx = Math.cos(a) * aside, sz = -Math.sin(a) * aside;
        c.position.set(p.x + Math.sin(a) * away + sx, p.y + up, p.z + Math.cos(a) * away + sz);
        c.up.set(0, 1, 0); c.lookAt(p.x + sx, p.y + at, p.z + sz); c.fov = fov; c.updateProjectionMatrix();
      };
    }, [x, y, z, yaw, away, turn, up, at, aside, fov]);
    await advance(ticks);
  };
  const shoot = async name => { await page.screenshot({ path: `${out}${name}.png` }); log(`${out}${name}.png`); };

  // He stands where the game begins, with the castle or the mountain behind him.
  const START = [130, 500, 2900, Math.PI * 0.12];
  await pose(600, 900, START, { away: 2.7, turn: 0.1, up: 0.8, at: 1.72, fov: 66 });
  await letter(['BING', 'BING', 'WAHOO'], 6, null, 20);
  await shoot('cover');
  await pose(920, 430, START, { away: 2.6, turn: 0.1, up: 0.7, at: 0.95, aside: -1.1, fov: 46 });
  await letter(['BING', 'BING', 'WAHOO'], 5, 40, 60);
  await shoot('wide');
  await evaluate(() => document.querySelector('#logo').remove());
  await pose(1920, 620, START, { away: 3.4, turn: 0.1, up: 0.8, at: 1.1, aside: -1.8, fov: 42 });
  await shoot('hero');
  await letter(['BING', 'BING', 'WAHOO'], 10, 0, 0);
  await evaluate(() => { document.querySelector('#game').style.display = 'none'; document.documentElement.style.background = document.body.style.background = 'transparent'; });
  await page.locator('#logo').screenshot({ path: `${out}logo.png`, omitBackground: true });
};
