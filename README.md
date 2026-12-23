# Bing Bing Wahoo

**Play it: https://bingbingwahoo.56bits.com.au**, with a gamepad if you have one. Keyboard and mouse work too.

A 3D platformer in homage to the broken strategies of old speedruns, acted out by people from a cursed Garry's Mod video and watched on an old television.
You are dropped on an island with thirty stars and told nothing.

TypeScript and three.js. Geometry, textures, voices and music are all made in code, and the build is a single HTML file that also runs from disk, offline.
Built by a team of Claude Code agents.

![The island, seen from where you land](docs/screenshot.jpg)

```bash
npm install
npm run dev        # http://127.0.0.1:5273
npm run build      # dist/index.html
npm test           # about 8 minutes: physics, level, routes to every star, camera, sound, rendering
npm run deploy     # Cloudflare Worker with static files; needs CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID
```

`desktop/install.sh` packs it as a Linux program (Electron) for a Steam library, to be played on a television through Moonlight; its comments say how to add it.

| | |
|---|---|
| `docs/BRIEF.md` | what was asked for, how it was read, the rules for whoever works on it, decisions. Start here |
| `docs/GLITCHES.md` | every glitch, with numbers. **Spoilers** |
| `docs/LEVEL.md` | the map and the route to every star. **Spoilers** |
| `docs/CAST.md` | the people and what they do |
| `src/*/README.md` | how each part works and what to turn |
| `src/tas/` | scripted players that collect every star from the spawn. `#tas=<star>` on the dev server plays one |
| `tools/` | looking at the game without playing it; start with `look.mjs` |
| `CREDITS.md` | what is not ours: the CRT filter and three.js |
