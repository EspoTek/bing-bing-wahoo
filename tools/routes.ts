/**
 * Plays routes headless and says what happened: node tools/routes.ts [name,name|all] [seeds=1 | 3,7] [trace every n ticks]
 * Every glitch on the way, fumbles, and with a trace what he is doing, where and how fast. `node tests/tas/sweep.ts` makes a table of many hands.
 */
import { buildLevel } from '../src/level/index.ts';
import { ROUTES } from '../src/tas/index.ts';
import { play } from '../src/tas/play.ts';

const [names = 'all', seeds = '1', every = '0'] = process.argv.slice(2), level = buildLevel(), n = Number(every);
const hands = seeds.includes(',') ? seeds.split(',').filter(Boolean).map(Number) : Array.from({ length: Number(seeds) }, (_, i) => i + 1);
for (const name of names === 'all' ? Object.keys(ROUTES) : names.split(',')) for (const seed of hands) {
  const route = ROUTES[name], began = performance.now();
  if (!route) throw new Error(`No route called "${name}"; there are ${Object.keys(ROUTES).join(' ')}`);
  let last = '', at = [0, 0, 0];
  const r = play(level, name, route, seed, n === 0 ? {} : { watch(sim, input) {
    const p = sim.player, { x, y, z } = p.pos;
    if (p.action === last && (sim.tick % n !== 0 || Math.hypot(x - at[0]!, y - at[1]!, z - at[2]!) < 12)) return;
    at = [x, y, z]; last = p.action;
    console.log(`  ${sim.tick} ${p.action}/${p.actionArg} ${at.map(Math.round)} v ${[p.vel.x, p.vel.y, p.vel.z].map(v => v.toFixed(0))} f ${p.forwardVel.toFixed(0)} ${input.jump ? 'J' : ''}${input.crouch ? 'C' : ''}${input.attack ? 'A' : ''} ${[...p.glitches]}`);
  } });
  const glitches = [...r.glitches].map(([id, g]) => `${id} x${g.times} p${g.power.toFixed(1)} t${g.first}-${g.last}`).join(', ');
  console.log(`${r.got ? 'YES' : 'NO '} ${name}#${seed} ${r.ticks} ticks (${(r.ticks / 30).toFixed(0)} s) [${glitches}]${r.also.length ? ` also ${r.also}` : ''}${r.respawns ? ` respawns ${r.respawns}` : ''} ${r.why} (${((performance.now() - began) / 1000).toFixed(1)} s)`);
  for (const f of r.fumbles.slice(0, 5)) console.log(`      ${f}`);
  if (r.fumbles.length > 5) console.log(`      ... ${r.fumbles.length} in all`);
}
