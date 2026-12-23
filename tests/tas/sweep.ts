/** Every route with several pairs of hands. node tests/tas/sweep.ts [seeds=5] [name,name]. Exits 1 when an honest star fails once, or another more than two times in five. */
import { buildLevel } from '../../src/level/index.ts';
import { ROUTES } from '../../src/tas/index.ts';
import { play } from '../../src/tas/play.ts';
import { HONEST } from '../../src/tas/routes/honest.ts';

const [seeds = '5', names] = process.argv.slice(2), level = buildLevel();
let bad = 0;
console.log('| star | got | seconds, middle (best to worst) | tries | glitches |\n|---|---|---|---|---|');
for (const name of names ? names.split(',') : Object.keys(ROUTES)) {
  const runs = Array.from({ length: Number(seeds) }, (_, i) => play(level, name, ROUTES[name]!, i + 1)), won = runs.filter(r => r.got), times = won.map(r => r.ticks / 30).sort((a, b) => a - b);
  const seen = new Map<string, number>(); for (const r of runs) for (const id of r.glitches.keys()) seen.set(id, (seen.get(id) ?? 0) + 1);
  console.log(`| ${name} | ${won.length}/${runs.length} | ${times.length ? `${times[times.length >> 1]!.toFixed(0)} (${times[0]!.toFixed(0)} to ${times.at(-1)!.toFixed(0)})` : ''} | ${(runs.reduce((s, r) => s + r.fumbles.length + 1, 0) / runs.length).toFixed(1)} | ${[...seen].sort((a, b) => b[1] - a[1]).map(([id, n]) => `${id} ${n}`).join(', ')} |`);
  for (const r of runs) if (!r.got) console.error(`   ${name}: ${r.why}`);
  if (won.length < runs.length * (name in HONEST ? 1 : 0.6)) bad++;
}
process.exitCode = bad > 0 ? 1 : 0;
