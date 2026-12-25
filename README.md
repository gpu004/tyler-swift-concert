# tyler-swift-concert

A DOOM-style FPS where you escape a corporate office to make it on time to a Taylor Swift concert.

It's 6:30 PM, you're stuck on floor 42, and the show starts at 8:00 PM. Fight through interns, managers, HR reps and the CEO across three floors, grab the keycard on each, and reach the exit before the clock runs out. Arrive with 20+ minutes to spare for front row seats.

The same game is implemented three times, from the shared spec in [DESIGN.md](DESIGN.md):

| Folder | Stack | Runs in |
| --- | --- | --- |
| [`typescript/`](typescript/) | TypeScript, [Effect](https://effect.website), Vite, canvas raycaster, Web Audio, Cloudflare oxlint rules | Browser only |
| [`cpp/`](cpp/) | C++20, CMake, SDL2 | Native desktop |
| [`blood/`](blood/) | [Blood](https://blood-lang.org) 0.0.23, SDL2 | Native desktop |

All textures and sprites are generated procedurally; there are no image assets.

## TypeScript (browser)

Requires [Bun](https://bun.sh).

```sh
cd typescript
bun install --frozen-lockfile
bun run dev
```

Open the printed URL, click the canvas to capture the mouse, press Enter. `?level=2` or `?level=3` starts on a later floor.

`bun run verify` runs oxlint (with [@cloudflare/oxlint-config](https://github.com/cloudflare/oxlint-config)), oxfmt, tsc, vitest and the Vite build. The property tests use [Hegel](https://hegel.dev).

`bun run test:browser` plays the built game in headless Chrome with [Bombadil](https://github.com/antithesishq/bombadil), checking `test/bombadil.ts`. It needs Chrome installed.

`bun run playtest` sends bots and random games through every floor and prints a replay command for each broken rule. `bun run play help` lists the commands for playing the real page frame by frame, with a screenshot after each call; it needs Google Chrome (set `CHROME` to use another path).

## C++ (native)

```sh
sudo apt install libsdl2-dev cmake
cd cpp
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build
./build/escape_office
```

`cpp/scripts/check.sh` runs clang-format, the build with `-Werror`, clang-tidy, the tests and headless screenshot smoke runs.

## Blood (native)

With Blood 0.0.23 and SDL2 installed:

```sh
cd blood
blood build -o build/escape_office
./build/escape_office
```

`blood/scripts/check.sh` runs the type check, lints, tests, build and screenshot smoke runs.

## Comparing versions

The native versions build a small driver that plays the game from text commands. `bun run parity <driver>` in `typescript/` uses [Hegel](https://hegel.dev) to play the same random keys in the TypeScript game and in that driver, and shrinks the first difference it finds.

## Controls

| Key | Action |
| --- | --- |
| W/S or Up/Down | Move |
| A/D | Strafe |
| Left/Right or mouse | Turn |
| Shift | Run |
| Space or left click | Fire stapler (keyboard melee when out of staples) |
| E | Open doors, use exit |
| Enter | Start / resume |
| Esc or P | Pause |
