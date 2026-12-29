# tyler-swift-concert

**[Play it at escape-the-office.pages.dev](https://escape-the-office.pages.dev)**

A DOOM-style FPS where you escape a corporate office to make it on time to a Taylor Swift concert.

It's 6:30 PM, you're stuck on floor 42, and the show starts at 8:00 PM. Fight through interns, managers, HR reps and the CEO across five floors, grab the keycard on each, and reach the exit before the clock runs out. Soften coworkers with staples, then land one solid hit to launch them through their colleagues, the printers and the glass. Only launches wind the clock back, so the fastest way out is loud. Arrive with 50+ minutes to spare to go backstage.

It runs in the browser: TypeScript, [Effect](https://effect.website), Vite, a canvas raycaster and Web Audio, linted with Cloudflare's oxlint rules. The code is in [`typescript/`](typescript/) and the spec is [DESIGN.md](DESIGN.md).

All textures and sprites are generated procedurally; there are no image assets.

## Running it

Requires [Bun](https://bun.sh).

```sh
cd typescript
bun install --frozen-lockfile
bun run dev
```

Open the printed URL, click the canvas to capture the mouse, press Enter. `?level=2` to `?level=5` starts on a later floor.

`bun run verify` runs oxlint (with [@cloudflare/oxlint-config](https://github.com/cloudflare/oxlint-config)), oxfmt, tsc, vitest and the Vite build. The property tests use [Hegel](https://hegel.dev).

`bun run test:browser` plays the built game in headless Chrome with [Bombadil](https://github.com/antithesishq/bombadil), checking `test/bombadil.ts`. It needs Chrome installed.

`bun run playtest` sends bots and random games through every floor and prints a replay command for each broken rule. `bun run play help` lists the commands for playing the real page frame by frame, with a screenshot after each call; it needs Google Chrome (set `CHROME` to use another path).

`bun run storm` plays 10,000 short games with garbage input and uneven frame times on fresh seeds, and prints a replay command for each failure. `bun run balance` plays whole runs with bots of each strategy and skill, and reports win rates, spare time and the usual way to lose.

## The website

[`site/`](site/) is the page at [escape-the-office.pages.dev](https://escape-the-office.pages.dev), with the game itself at `/play/`. It reuses the game's drawing code, and its fonts, art and clips all come from the game.

```sh
cd site
bun install --frozen-lockfile
bun run dev
```

Every push to `main` that passes the checks builds the site and the game and deploys both to Cloudflare Pages. `bun run deploy` does the same by hand; it needs `typescript/` installed too, and a `wrangler login`. [ANALYTICS.md](site/ANALYTICS.md) covers visitor numbers.

To refilm the clips after the game changes, open the harness with `bun run play "open 1"` in `typescript/`, record each floor from `site/` with `bun tools/film.ts <level> <seconds> <folder>/<level>.mkv <clock>`, then run `tools/clips.sh <folder>`. The shot times are in that script. `tools/art.ts` and `tools/fonts.py` export the art and fonts.

## Controls

| Key | Action |
| --- | --- |
| W/S or Up/Down | Move |
| A/D | Strafe |
| Left/Right or mouse | Turn |
| Shift | Chair dash: dodges, rams, and sends memos back |
| Space or left click | Fire stapler, hold for automatic (keyboard melee when out of staples) |
| F or right click | Confetti cannon |
| E or Q | Encore, when the meter is full |
| Enter | Start / resume |
| Esc or P | Pause |

Doors open by themselves. Every floor hides a secret room, and there are other easter eggs; [DESIGN.md](DESIGN.md) spoils all of them.
