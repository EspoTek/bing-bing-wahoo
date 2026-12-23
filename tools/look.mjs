#!/usr/bin/env node
/**
 * Look at the game in a headless browser, without needing real time (this machine is busy).
 *
 *   node tools/look.mjs <script.mjs> [--hash "tp=0,0,0"] [--size 960x540] [--dpr 2] [--live] [--file [--build dir]]
 *
 * The page is opened with #manual&nosave, so nothing moves until your script moves it.
 * The script's default export gets { page, url, shot, advance, tap, evaluate, log }:
 *
 *   export default async ({ shot, advance, tap, evaluate }) => {
 *     await advance(30, { moveZ: 1 });              // 30 ticks holding forward (world space)
 *     await tap({ jumpPressed: true, jump: true }); // one tick
 *     await shot('jump');                           // shots/<script name>-jump.png
 *     console.log(await evaluate(() => __bbw.sim.player.pos));
 *   };
 *
 * --live runs the real-time loop instead; use page.keyboard / page.mouse there.
 * --file opens the built dist/index.html from disk instead (run `npx vite build` first; --build: another folder than dist, to compare); any request it makes is an error.
 * One browser at a time across all agents: this waits on a lock. Console errors make it exit 1.
 * Without --file it serves from its own Vite dev server on a free port, so unbuilt source is what you see.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const LOCK = resolve(root, 'shots/.browser.lock');

mkdirSync(resolve(root, 'shots'), { recursive: true });
if (!process.env.BBW_LOCKED) {
  // Re-run under flock, so the lock dies with the process however it ends.
  const child = spawn('flock', [LOCK, process.execPath, ...process.argv.slice(1)], { stdio: 'inherit', env: { ...process.env, BBW_LOCKED: '1' } });
  child.on('exit', code => process.exit(code ?? 1));
} else {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { hash: { type: 'string', default: '' }, size: { type: 'string', default: '960x540' }, dpr: { type: 'string', default: '1' }, live: { type: 'boolean', default: false }, file: { type: 'boolean', default: false }, build: { type: 'string', default: 'dist' } },
  });
  const script = resolve(positionals[0] ?? '');
  if (!positionals[0] || !existsSync(script)) throw new Error(`Usage: node tools/look.mjs <script.mjs>; no such script: ${script}`);
  const [width, height] = values.size.split('x').map(Number);

  const { chromium } = await import('playwright-core');
  const started = Date.now();
  const say = message => console.log(`[look ${((Date.now() - started) / 1000).toFixed(1)}s] ${message}`);

  const built = pathToFileURL(resolve(root, values.build, 'index.html')).href;
  const server = values.file ? null : await (await import('vite')).createServer({ root, logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false, watch: null } });
  await server?.listen();
  const url = `${server ? server.resolvedUrls.local[0] : built}#${values.live ? '' : 'manual&'}nosave&${values.hash}`;
  const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', headless: true, timeout: 120_000, args: ['--use-angle=gl-egl', '--mute-audio', '--hide-scrollbars'] });
  let errors = 0;
  // The same thing going wrong every frame is said once, and counted.
  const said = new Map(), complain = message => { errors++; said.set(message, (said.get(message) ?? 0) + 1); if (said.get(message) === 1) say(message); };
  try {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: Number(values.dpr) });
    page.setDefaultTimeout(180_000);
    page.on('console', m => { if (m.type() === 'error') complain(`CONSOLE ERROR ${m.text()}`); else if (m.type() === 'log' || m.type() === 'warning') say(`console.${m.type()} ${m.text()}`); });
    page.on('pageerror', e => complain(`PAGE ERROR ${e.stack ?? e}`));
    if (!server) page.on('request', r => { if (!/^(data|blob):/.test(r.url()) && r.url().split('#')[0] !== built) complain(`NETWORK REQUEST ${r.url()}`); });
    say(`opening ${url}`);
    await page.goto(url, { waitUntil: 'load', timeout: 180_000 });
    await page.waitForFunction(() => '__bbw' in globalThis, null, { timeout: 180_000 });
    say('booted');
    const name = basename(script).replace(/\.m?js$/, '');
    const advance = (ticks, input = {}) => page.evaluate(([t, i]) => globalThis.__bbw.advance(t, i), [ticks, input]);
    const run = (await import(pathToFileURL(script).href)).default;
    await run({
      page, url, advance,
      tap: input => advance(1, input),
      evaluate: page.evaluate.bind(page),
      log: say,
      shot: async label => {
        const path = resolve(root, 'shots', `${name}-${label}.png`);
        await page.screenshot({ path, timeout: 180_000 });
        say(`shot ${path}`);
      },
    });
  } finally {
    await browser.close();
    await server?.close();
  }
  for (const [message, n] of said) if (n > 1) say(`${n} times: ${message.split('\n')[0]}`);
  say(errors ? `FAILED with ${errors} console error(s)` : 'ok');
  process.exit(errors ? 1 : 0);
}
