# tyler-swift-concert

A DOOM-style FPS where you escape a corporate office to make it on time to a Taylor Swift concert.

It's 6:30 PM, you're stuck on floor 42, and the show starts at 8:00 PM. Fight through interns, managers, HR reps and the CEO across five floors, grab the keycard on each, and reach the exit before the clock runs out. Every knockout winds the clock back, so the fastest way out is loud. Arrive with 40+ minutes to spare to go backstage.

The same game is implemented twice, from the shared spec in [DESIGN.md](DESIGN.md):

| Folder | Stack | Runs in |
| --- | --- | --- |
| [`typescript/`](typescript/) | TypeScript, [Effect](https://effect.website), Vite, canvas raycaster, Web Audio, Cloudflare oxlint rules | Browser only |
| [`cpp/`](cpp/) | C++20, CMake, SDL2 | Native desktop |

All textures and sprites are generated procedurally; there are no image assets.

## TypeScript (browser)

Requires [Bun](https://bun.sh).

```sh
cd typescript
bun install --frozen-lockfile
bun run dev
```

Open the printed URL, click the canvas to capture the mouse, press Enter. `?level=2` to `?level=5` starts on a later floor.

`bun run verify` runs oxlint (with [@cloudflare/oxlint-config](https://github.com/cloudflare/oxlint-config)), oxfmt, tsc, vitest and the Vite build. The property tests use [Hegel](https://hegel.dev).

`bun run test:browser` plays the built game in headless Chrome with [Bombadil](https://github.com/antithesishq/bombadil), checking `test/bombadil.ts`. It needs Chrome installed.

## C++ (native)

```sh
sudo apt install libsdl2-dev cmake
cd cpp
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build
./build/escape_office
```

`cpp/scripts/check.sh` runs clang-format, the build with `-Werror`, clang-tidy, the tests and headless screenshot smoke runs.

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
