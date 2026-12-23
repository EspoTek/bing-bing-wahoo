/**
 * The real mix, in a real browser:   node tools/look.mjs tests/audio/listen.mjs --live
 * (`LISTEN=live` or `LISTEN=calm,blj` in the environment picks parts of it.)
 *
 * 1. live: clicks, and checks that the engine starts, that every kind of event plays, that no nodes pile up, and that the band is always written out ahead of the clock.
 * 2. Plays invented scenes through the whole audio graph into an OfflineAudioContext and saves shots/audio/scene-*.wav.
 * 3. steady: the same minute twice, once with a backwards long jump, an overflow, a T-pose, universes and blows in it and once standing still. The band alone must come
 *    out the same to the last sample, and in the whole mix it must be found where it is when nothing happens, second by second.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const OUT = new URL('../../shots/audio/', import.meta.url).pathname;
const want = process.env.LISTEN?.split(',');
const wanted = name => !want || want.includes(name);

/** Runs in the page. */
async function prepare() {
  const { audio } = globalThis.__bbw;
  const t0 = performance.now();
  const seen = {};
  while (audio.bank.finishedAfter === null) {
    for (const [name, here] of Object.entries({ 'first bing': audio.bank.has('hero.bing'), music: audio.live?.show.begun })) if (here && !seen[name]) seen[name] = (performance.now() / 1000).toFixed(1);
    if (performance.now() - t0 > 170_000) throw new Error(`sounds only ${(audio.bank.progress * 100).toFixed(0)}% ready after 170 s`);
    await new Promise(r => setTimeout(r, 50));
  }
  return `every sound rendered ${(audio.bank.finishedAfter / 1000).toFixed(1)} s after the start; first bing ${seen['first bing']} s and music ${seen.music} s after the page was opened`;
}

/** Runs in the page: a stand-in for the game. */
function installStage() {
  const REGIONS = ['meadow', 'village', 'castle', 'lake', 'construct', 'mountain', 'guts', 'cave', 'surf', 'sky'];
  const VARIANTS = ['gulper', 'thief', 'slider', 'screamer', 'belly', 'looper', 'dancer', 'watcher', 'swimmer', 'vibrator', 'orbiter'];
  const at = { x: 0, y: 0, z: 0 };
  globalThis.__stage = {
    REGIONS, VARIANTS,
    frame() {
      const player = {
        pos: { ...at }, prevPos: { ...at }, yaw: 0, prevYaw: 0, forwardVel: 0, vel: { x: 0, y: 0, z: 0 }, action: 'walk', actionTicks: 0, actionArg: 0, prevAction: 'idle', grounded: true, inWater: false,
        floorY: 0, floorNormal: { x: 0, y: 1, z: 0 }, floorSurface: 'default', wallNormal: null, heldId: null, holderId: null, storedSpeed: 0, glitches: new Set(), chaos: 0, moveX: 0, moveZ: 0,
      };
      const everywhere = id => ({ id, min: { x: -1e6, y: -1e6, z: -1e6 }, max: { x: 1e6, y: 1e6, z: 1e6 } });
      return {
        sim: { tick: 0, player, entities: [], starCount: 0, starTotal: 30, collected: new Set(), coins: 0, level: { regions: [everywhere('meadow')], waters: [] }, region(id) { this.level.regions = [everywhere(id)]; } },
        dt: 1 / 30, time: 0, alpha: 1, playerPos: { ...at }, playerYaw: 0, camYaw: 0, universe: { x: 0, z: 0 }, paused: false,
      };
    },
    npc: (id, variant, x = 300, z = 300) => ({ id, kind: 'npc', variant, pos: { x, y: 0, z }, prevPos: { x, y: 0, z }, yaw: 0, prevYaw: 0, scale: 1, state: 'idle', stateTicks: 0, active: true, data: {} }),
    async play(seconds, script, volumes) {
      const { Show } = await import('/src/audio/show.ts');
      this.lines = (await import('/src/audio/clips.ts')).CLIP_IDS;
      const ctx = new OfflineAudioContext(2, seconds * 32000, 32000);
      const show = new Show(ctx, globalThis.__bbw.audio.bank, 5);
      show.mixer.setVolumes({ master: 1, music: 1, sound: 1, ...volumes });
      const frame = this.frame();
      let tick = 0;
      let busiest = 0;
      const step = () => {
        frame.time = tick / 30;
        const events = script(tick, frame) ?? [];
        if (events.length) show.onEvents(events, frame);
        show.update(frame);
        const c = show.counts;
        busiest = Math.max(busiest, c.voices + c.loops + c.notes);
        tick++;
        if (tick / 30 < seconds - 0.05) ctx.suspend(tick / 30).then(() => { step(); return ctx.resume(); }).catch(fail);
      };
      let fail;
      const failed = new Promise((_, reject) => { fail = reject; });
      step();
      const t0 = performance.now();
      const buffer = await Promise.race([ctx.startRendering(), failed]);
      const spent = performance.now() - t0;
      const l = buffer.getChannelData(0), r = buffer.getChannelData(1);
      const pcm = new Int16Array(l.length * 2);
      let peak = 0;
      for (let i = 0; i < l.length; i++) { peak = Math.max(peak, Math.abs(l[i]), Math.abs(r[i])); pcm[2 * i] = l[i] * 32767; pcm[2 * i + 1] = r[i] * 32767; }
      const bytes = new Uint8Array(pcm.buffer);
      let text = '';
      for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
      return { pcm: btoa(text), peak, spent, busiest };
    },
  };
}

const at = { x: 0, y: 0, z: 0 };
/** [seconds, (tick, frame) => events]. Each is sent to the page as source text, so they use nothing from outside but `at`. */
const SCENES = {
  // Running about in the first field.
  calm: [24, (t, f) => {
    const p = f.sim.player;
    p.vel.z = 32; p.forwardVel = 32;
    const e = [];
    const k = t % 90;
    if (k < 40 && k % 8 === 0) e.push({ type: 'step', surface: 'default', speed: 32 });
    if (k === 40) e.push({ type: 'jump', action: 'jump', speed: 32 });
    if (k === 56) e.push({ type: 'land', impact: 40, surface: 'default' }, { type: 'jump', action: 'doubleJump', speed: 32 });
    if (k === 76) e.push({ type: 'land', impact: 50, surface: 'default' }, { type: 'jump', action: 'tripleJump', speed: 32 });
    if (t > 200 && t < 260 && t % 10 === 0) e.push({ type: 'coin', pos: at, total: 1 });
    if (t === 500) e.push({ type: 'star', starId: 's', index: 0, count: 1, total: 30, pos: at });
    return e;
  }],
  // Up the stairs backwards: a jump every fifth of a second, speed times 1.25 each.
  blj: [14, (t, f) => {
    const p = f.sim.player;
    p.action = 'longJump'; p.grounded = false;
    if (t < 300 && t % 6 === 0) { p.forwardVel = -30 * 1.25 ** (t / 6); p.glitches.add('blj'); p.chaos = Math.min(8, t / 40); }
    p.vel.z = p.forwardVel;
    if (t >= 300) { p.forwardVel *= 0.97; p.glitches.clear(); p.chaos *= 0.985; }
    return t < 300 && t % 6 === 0 ? [{ type: 'jump', action: 'longJump', speed: Math.abs(p.forwardVel) }] : [];
  }],
  // Home, one universe out, two, four, home. The band must not notice.
  parallel: [22, (t, f) => {
    const u = [0, 1, 2, 4, 0][Math.floor(t / 132)] ?? 0;
    const e = [];
    if (f.universe.x !== u) e.push({ type: 'universe', x: u, z: 0 });
    f.universe.x = u;
    f.sim.player.vel.z = u ? 400 : 32;
    if (t % 12 === 0) e.push({ type: 'step', surface: 'default', speed: 32 });
    if (t % 45 === 20) e.push({ type: 'jump', action: 'jump', speed: 32 });
    return e;
  }],
  glitches: [40, (t, f) => {
    const ids = ['tunnel', 'upwarp', 'ledgeMagnet', 'firstie', 'signFlip', 'poundStorage', 'airSwim', 'propFly', 'cloneCrate', 'pauseBuffer', 'cornerPop', 'slopeInvert', 'ragdollCancel', 'airStrafe', 'bhop', 'surfBoost', 'npcStorage', 'overflow'];
    const p = f.sim.player;
    const id = ids[Math.floor(t / 60)];
    p.chaos = t / 60;
    // Held for a second and let go; everything else happens at once.
    p.holderId = id === 'npcStorage' && t % 60 < 30 ? 1 : null;
    p.storedSpeed = p.holderId ? 60 + 40 * (t % 60) : 0;
    if (!id || t % 60) return [];
    p.glitches.clear();
    if (id === 'firstie' || id === 'bhop') { p.glitches.add(id); return [{ type: 'jump', action: id === 'bhop' ? 'jump' : 'wallKick', speed: 80 }]; }
    return [{ type: 'glitch', id, power: 3, pos: at }];
  }],
  // Ten places, four seconds each, the band following.
  tour: [48, (t, f) => { f.sim.region(globalThis.__stage.REGIONS[Math.min(9, Math.floor(t / 144))]); return []; }],
  // T-pose, pause, water, somebody's stomach.
  odd: [24, (t, f) => {
    const p = f.sim.player;
    const e = [];
    if (t === 90) e.push({ type: 'glitch', id: 'tposeGlide', power: 2, pos: at });
    p.action = t > 90 && t < 210 ? 'tpose' : t > 300 && t < 420 ? 'swim' : t > 420 && t < 540 ? 'swallowed' : 'walk';
    p.inWater = t > 300 && t < 420;
    p.grounded = p.action === 'walk';
    p.actionTicks = t - 90;
    f.sim.level.waters = p.inWater ? [{ minX: -1e4, maxX: 1e4, minZ: -1e4, maxZ: 1e4, surfaceY: 900, floorY: -100 }] : [];
    f.paused = t > 570 && t < 660;
    if (t === 300) e.push({ type: 'splash', speed: 60, pos: at, entering: true });
    return e;
  }],
  // Falls for eight seconds, hits the ground.
  fall: [12, (t, f) => {
    const p = f.sim.player;
    p.grounded = t < 20 || t >= 260; p.action = p.grounded ? 'land' : 'freefall';
    p.vel.y = p.grounded ? 0 : -75;
    return t === 260 ? [{ type: 'land', impact: 75, surface: 'default' }] : [];
  }],
  // Everyone, one after the other, doing one thing each and then standing close by.
  people: [44, (t, f) => {
    const { VARIANTS, npc } = globalThis.__stage;
    const k = Math.floor(t / 120);
    const variant = VARIANTS[k];
    if (!variant) { f.sim.entities = []; return []; }
    if (t % 120 === 0) f.sim.entities = [npc(k, variant, 250, 250)];
    // What they can say, one after the other.
    const says = globalThis.__stage.lines.filter(id => id.startsWith(`npc.${variant}.`)).map(id => id.split('.')[2]);
    const what = t % 35 === 20 ? says[Math.floor((t % 120) / 35)] : undefined;
    return what ? [{ type: 'npc', id: k, variant, what }] : [];
  }],
  // The worst five seconds imaginable, for the sake of ears.
  everything: [12, (t, f) => {
    if (t < 60 || t > 240) { f.sim.player.vel.z = 30; f.sim.player.forwardVel = 30; f.sim.player.action = 'walk'; f.sim.player.chaos *= 0.98; f.sim.player.glitches.clear(); return []; }
    const p = f.sim.player;
    p.vel.z = 9000; p.forwardVel = -9000; p.chaos = 20; p.storedSpeed = 900; p.action = 'longJump'; p.inWater = true;
    for (const g of ['blj', 'propFly', 'airSwim', 'slopeInvert']) p.glitches.add(g);
    const { VARIANTS, npc } = globalThis.__stage;
    f.sim.entities = VARIANTS.map((v, i) => npc(i, v, 100 + i * 30, 100));
    const all = ['tunnel', 'upwarp', 'ledgeMagnet', 'firstie', 'signFlip', 'cornerPop', 'npcStorage', 'surfBoost', 'cloneCrate', 'ragdollCancel'];
    return [
      { type: 'jump', action: 'longJump', speed: 9000 }, { type: 'bonk', speed: 200, pos: at }, { type: 'pound', impact: 75 }, { type: 'splash', speed: 90, pos: at, entering: true }, { type: 'crateBreak', pos: at },
      { type: 'coin', pos: at, total: 3 }, { type: 'glitch', id: all[t % all.length], power: 50, pos: at }, { type: 'npc', id: 3, variant: 'screamer', what: 'scream' }, { type: 'universe', x: 0, z: 0 },
    ];
  }],
  // For part 3. Everything that ever moved the music, one after the other.
  steady: [48, (t, f) => {
    const p = f.sim.player, e = [];
    p.action = 'walk'; p.grounded = true; p.chaos *= 0.99;
    if (t >= 150 && t < 420) {
      p.action = 'longJump'; p.grounded = false; p.chaos = (t - 150) / 10; p.glitches.add('blj');
      if (t % 5 === 0) { p.forwardVel = -Math.min(31_000, 30 * 1.18 ** ((t - 150) / 5)); e.push({ type: 'jump', action: 'longJump', speed: -p.forwardVel }); }
    } else { p.forwardVel = 0; p.glitches.clear(); }
    p.vel.z = p.forwardVel;
    if (t === 420) e.push({ type: 'glitch', id: 'overflow', power: 30, pos: at });
    if (t >= 570 && t < 810) { p.action = 'tpose'; p.grounded = false; p.vel.z = 60; p.actionTicks = t - 570; }
    if (t === 570) e.push({ type: 'glitch', id: 'tposeGlide', power: 2, pos: at });
    if (t >= 840 && t < 1080) { f.universe.x = Math.floor((t - 810) / 30); p.vel.z = 12_000; if (t % 30 === 0) e.push({ type: 'universe', x: f.universe.x, z: 0 }); }
    if (t >= 1110 && t % 40 === 0) e.push({ type: 'bonk', speed: 200, pos: at }, { type: 'pound', impact: 90 }, { type: 'glitch', id: 'signFlip', power: 20, pos: at });
    return e;
  }],
  still: [48, () => []],
  // Having won.
  won: [16, (t, f) => { if (t >= 60) f.sim.starCount = 30; return t === 60 ? [{ type: 'star', starId: 's', index: 29, count: 30, total: 30, pos: at }, { type: 'allStars' }] : []; }],
};

/** Every event the contracts know, once. */
const EVENTS = (id, at) => {
  const surfaces = ['default', 'notSlippery', 'slippery', 'verySlippery', 'ice', 'surf', 'bounce', 'sticky', 'conveyor', 'lava', 'void'];
  const jumps = ['jump', 'doubleJump', 'tripleJump', 'backflip', 'sideflip', 'longJump', 'wallKick', 'jumpKick', 'rollout', 'steepJump'];
  const whats = ['notice', 'laugh', 'hurt', 'swallow', 'chew', 'spit', 'steal', 'shove', 'launch'];
  const glitches = ['blj', 'tunnel', 'parallel', 'upwarp', 'ledgeMagnet', 'firstie', 'signFlip', 'poundStorage', 'airSwim', 'propFly', 'cloneCrate', 'pauseBuffer', 'cornerPop', 'slopeInvert', 'ragdollCancel', 'tposeGlide', 'airStrafe', 'bhop', 'surfBoost', 'npcStorage', 'overflow'];
  return [
    ...jumps.map(action => ({ type: 'jump', action, speed: 50 })), ...surfaces.flatMap(surface => [{ type: 'step', surface, speed: 40 }, { type: 'land', impact: 60, surface }]),
    { type: 'bonk', speed: 30, pos: at }, { type: 'bonk', speed: 130, pos: at }, ...[0, 1, 2].map(combo => ({ type: 'punch', combo })), { type: 'pound', impact: 70 }, { type: 'dive' }, { type: 'ledge' },
    { type: 'splash', speed: 20, pos: at, entering: true }, { type: 'splash', speed: 90, pos: at, entering: false }, { type: 'bounce', speed: 100 }, { type: 'grab', id }, { type: 'throw', id, speed: 40 },
    { type: 'crateBreak', pos: at }, { type: 'coin', pos: at, total: 1 }, { type: 'star', starId: 'x', index: 0, count: 1, total: 30, pos: at }, { type: 'allStars' },
    ...whats.map(what => ({ type: 'npc', id, variant: 'thief', what })), ...glitches.map(g => ({ type: 'glitch', id: g, power: 4, pos: at })), { type: 'universe', x: 1, z: 0 },
    ...['fell', 'burnt', 'asked'].map(reason => ({ type: 'respawn', reason })),
  ];
};

/** Where a stretch of the band is found in the mix: how many milliseconds off, and how loud against how loud it should be. */
function find(mix, band, from, n) {
  let best = -Infinity, lag = 0, power = 0;
  for (let i = 0; i < n; i++) power += band[from + i] ** 2;
  // Every tenth of a millisecond or so up to 15 ms either way.
  for (let k = -480; k <= 480; k += 4) {
    let xy = 0;
    for (let i = 0; i < n; i += 2) xy += band[from + i] * mix[from + i + k];
    if (xy > best) { best = xy; lag = k; }
  }
  return { ms: lag / 32, db: 20 * Math.log10((2 * best) / power) };
}

export default async ({ page, evaluate, log }) => {
  mkdirSync(OUT, { recursive: true });
  await page.mouse.click(300, 200);
  log(await evaluate(prepare));
  await evaluate(installStage);
  if (wanted('live')) {
    await evaluate(() => {
      const { audio } = globalThis.__bbw;
      const update = audio.update;
      globalThis.__ahead = [];
      audio.update = function (frame) {
        globalThis.__frame = frame;
        // Just before the band is written on: how much of it is left.
        const { due } = audio.live.show.conductor;
        if (due !== null) globalThis.__ahead.push(due - audio.live.ctx.currentTime);
        update.call(this, frame);
      };
    });
    await page.mouse.click(300, 200);
    await page.waitForTimeout(1500);
    log(`context: ${await evaluate(() => globalThis.__bbw.audio.live?.ctx.state)}, clock ${await evaluate(() => globalThis.__bbw.audio.live.ctx.currentTime.toFixed(2))} s, base latency ${await evaluate(() => (globalThis.__bbw.audio.live.ctx.baseLatency * 1000).toFixed(0))} ms`);
    const events = EVENTS(1, at);
    for (const event of events) {
      await evaluate(e => {
        const frame = globalThis.__frame;
        const sim = Object.create(frame.sim, { entities: { value: [globalThis.__stage.npc(1, 'thief')] } });
        globalThis.__bbw.audio.onEvents([e], { ...frame, sim });
      }, event);
      await page.waitForTimeout(60);
    }
    for (const kind of ['move', 'ok', 'back']) await evaluate(k => globalThis.__bbw.audio.ui(k), kind);
    // The game itself: crouch held, jump hammered, which is a backwards long jump sooner or later.
    await page.keyboard.down('ShiftLeft');
    let fastest = 0;
    for (let i = 0; i < 90; i++) { await page.keyboard.press('Space', { delay: 30 }); await page.waitForTimeout(60); fastest = Math.min(fastest, await evaluate(() => globalThis.__bbw.sim.player.forwardVel)); }
    await page.keyboard.up('ShiftLeft');
    log(`played for real: hammered jump until ${fastest.toFixed(0)} units a tick, chaos ${await evaluate(() => globalThis.__bbw.sim.player.chaos.toFixed(1))}`);
    const counts = [];
    for (let i = 0; i < 6; i++) { counts.push(await evaluate(() => JSON.stringify(globalThis.__bbw.audio.live.show.counts))); await page.waitForTimeout(3000); }
    log(`${events.length} events played. Alive afterwards, every 3 s: ${counts.join(' ')}`);
    log(`frames ${await evaluate(() => globalThis.__ahead.length)}, music still written out when the next frame came: at least ${await evaluate(() => (1000 * Math.min(...globalThis.__ahead)).toFixed(0))} ms`);
    // What update() costs on the game's thread.
    log(`update(): ${await evaluate(() => { const { audio } = globalThis.__bbw; const f = globalThis.__frame; const t0 = performance.now(); for (let i = 0; i < 300; i++) audio.update(f); return ((performance.now() - t0) / 300).toFixed(3); })} ms`);
  }
  SCENES['calm-sound'] = [...SCENES.calm, { music: 0 }];
  SCENES['calm-music'] = [...SCENES.calm, { sound: 0 }];
  SCENES['blj-sound'] = [...SCENES.blj, { music: 0 }];
  SCENES['steady-music'] = [...SCENES.steady, { sound: 0 }];
  SCENES['still-music'] = [...SCENES.still, { sound: 0 }];
  delete SCENES.still;
  const kept = {};
  for (const [name, [seconds, script, volumes]] of Object.entries(SCENES)) {
    if (!wanted(name.replace(/^(steady|still)-music$/, 'steady'))) continue;
    const { pcm, peak, spent, busiest } = await evaluate(([sec, src, vol]) => globalThis.__stage.play(sec, new Function('at', `return ${src}`)({ x: 0, y: 0, z: 0 }), vol), [seconds, script.toString(), volumes]);
    const raw = `${OUT}scene-${name}.raw`;
    const bytes = Buffer.from(pcm, 'base64');
    if (/^(steady|still)/.test(name)) kept[name] = new Int16Array(bytes.buffer, bytes.byteOffset, bytes.length / 2);
    writeFileSync(raw, bytes);
    const file = `${OUT}scene-${name}.wav`;
    const ff = (...args) => { const r = spawnSync('ffmpeg', ['-hide_banner', '-y', ...args], { encoding: 'utf8' }); if (r.status !== 0) throw new Error(r.stderr); return r.stderr; };
    ff('-f', 's16le', '-ar', '32000', '-ac', '2', '-i', raw, file);
    const report = ff('-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-');
    const short = [...report.matchAll(/ S:\s*(-?[\d.]+)/g)].map(m => Number(m[1]));
    const summary = report.slice(report.lastIndexOf('Summary:'));
    log(`${name.padEnd(12)} ${seconds} s: ${/I:\s+(\S+)/.exec(summary)[1]} LUFS, range ${/LRA:\s+(\S+)/.exec(summary)[1]}, loudest 3 s ${Math.max(...short).toFixed(1)}, true peak ${/Peak:\s+(\S+)/.exec(summary)[1]}, sample peak ${(20 * Math.log10(peak)).toFixed(1)} dBFS, at most ${busiest} sources, rendered in ${(spent / 1000).toFixed(1)} s`);
    ff('-v', 'error', '-i', file, '-lavfi', 'aresample=16000,aformat=channel_layouts=mono,showspectrumpic=s=1400x420:legend=1:scale=log:win_func=hann:drange=65', file.replace('.wav', '.png'));
    spawnSync('rm', [raw]);
  }
  if (wanted('steady')) {
    const { steady, 'steady-music': band, 'still-music': still } = kept;
    let apart = 0;
    for (let i = 0; i < band.length; i++) apart = Math.max(apart, Math.abs(band[i] - still[i]));
    log(`the band alone, everything happening against nothing happening: ${band.length} samples, largest difference ${apart} of 32768`);
    const mono = pcm => Float64Array.from({ length: pcm.length / 2 }, (_, i) => pcm[2 * i] + pcm[2 * i + 1]);
    const mix = mono(steady), alone = mono(still), rows = [];
    for (let sec = 1; sec < 47; sec++) rows.push(find(mix, alone, sec * 32000, 32000));
    log(`the band inside the whole mix, second by second, ms off: ${rows.map(r => r.ms.toFixed(1)).join(' ')}`);
    log(`and its level there in dB: ${rows.map(r => r.db.toFixed(1)).join(' ')}`);
    if (apart > 1) throw new Error('the band is not steady');
  }
};
