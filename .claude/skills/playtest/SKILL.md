---
name: playtest
description: Playtest the browser game to find bugs. Use when asked to play the game, look for issues, or confirm a gameplay, rendering or HUD change.
---

# Playtest

Run everything from `typescript/`.

## Loop

1. **Sweep.** Run `bun run playtest`. Bots play every floor at 20, 60 and 144 fps, random games look for broken rules, and staged fights try every wall corner. "ok" means not seen, so stage the situation with `stage` when you suspect a rule that shows "ok". It exits 1 and prints a replay command for each broken rule. Done when every check has a result.
   Also run `bun run storm` for 10,000 short games with garbage input and uneven frame times. After changing a number in `DESIGN.md`, run `bun run balance`: launchers should win, and stapling, running, camping and hugging corners should lose.
2. **Replay.** Run each printed `bun run play ...` command, then read the report and open the screenshot. Done when each finding is sorted into a game bug, a bot mistake or a wrong check. Fix the last two in `playtest/`.
3. **Play by hand.** Bots only see broken rules. Look for what a person would notice: unreadable text, sprites in the wrong place, missing feedback, confusing rooms, unfair fights. Done when you have looked at a screenshot of the title, pause, win and lose screens, each floor, a fight, a door opening, and the exit with and without the keycard.
4. **Report.** Give each issue its replay command, what happened, and what `DESIGN.md` says should happen. Say when the spec is unclear.
5. **Fix, when asked.** Add the regression test, fix, then replay the same command and sweep again. Done when the replay no longer shows the finding and no new check fails.

When you find a bug by hand that breaks a rule, add a check to `playtest/checks.ts`, and confirm it fails on the bug before you trust it.

## Playing

`bun run play help` lists the commands. The game stands still between commands, so take short turns and look after each one:

```sh
bun run play "open 1" "hold start 1" "goto 11 3"
bun run play "face 0" "hold dash+forward 1" "wait 40"
bun run play "hold forward 30" "hold fire 1" "bot launcher 120"
bun run play "crowd 200" "hold fire 300"
bun run play close
```

- Each call prints the state and a map, and writes `playtest/.session/shot.png`.
- `frame work` is the time each frame took. Ignore the first call after `open`: the browser is still compiling.
- On the map, `P` is a printer, capitals `I M H C` are enemies (`C` is also a cubicle wall), `x` is a corpse, `/` an open door, and `> v < ^` the player.
- Angles are in degrees: 0 is east, 90 is south. A positive bearing is to the right.
- `dash`, `encore`, `start` and `pause` act on the first frame of a `hold` only.
- After editing `src/`, start again with `open`.
- Frame rate changes how a run plays out, so keep the `open <level> <fps>` from the replay.

Real audio, mouse aim, pointer lock and live timing are outside this loop. `bun run test:browser` covers the real-time page.
