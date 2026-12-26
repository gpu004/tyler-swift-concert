# Game design: Escape the Office

The game in `typescript/` implements this spec. Gameplay, numbers and maps must match.

## Premise

It is 6:30 PM on a Friday. You are stuck on floor 42 of Synergy Corp, and the Taylor Swift concert starts at 8:00 PM. Blast your way past interns, middle managers, HR and the CEO, and get out before the show starts.

## The loop

Soften them up, then launch them. Staples push a coworker into launch range; one heavy hit then sends them flying through colleagues, printers and glass. Only launches win time back, so the fastest way out is loud. Standing still loses, and so does politely stapling everyone.

Every rule should read in one glance: a dizzy coworker with a red LAUNCH tag is a loaded cannonball, and the player picks the target.

## Clock

- The clock starts at 6:30 PM. One real second is one in-game minute, so doing nothing loses in 90 real seconds.
- Launches take in-game seconds off the clock (see Launching). A friendship bracelet takes off 10. The clock never goes earlier than 6:30 PM.
- A knockout that is not a launch wins back nothing.
- A middle manager's "quick sync" adds 3 in-game minutes.
- At 8:00 PM the game is lost: "The show started without you."

## Player

- 100 health (max 100), 80 staples (max 200), 6 confetti shells (max 20), starts facing east.
- Moves at 5.0 tiles/s, turns at 2.8 rad/s with the keyboard. Collision radius 0.25 tiles.
- After taking damage the player cannot be hurt again for 0.4 s. A hit taken with more than 20 health always leaves at least 1.
- With 30 health or less, the next knockout drops coffee instead of its usual drop, at most once every 10 s.
- Finishing a floor restores 40 health.

### Attacks

| Attack | Behaviour |
| --- | --- |
| Stapler | Automatic hitscan. 1 staple, 10 damage, 0.14 s cooldown, range 16. |
| Keyboard | Replaces the stapler at 0 staples. Hits everything in line of sight within 1.6 tiles and 0.8 rad of the aim for 25 damage, 0.4 s cooldown, heavy knockback. |
| Confetti cannon | 8 hitscan pellets evenly spread over 0.36 rad, 10 damage each, range 9, 1 shell, 0.65 s cooldown, heavy knockback. |
| Chair dash | 14 tiles/s for 0.2 s in the movement direction (forward if standing still), 0.9 s cooldown. A press is remembered for 0.15 s. No damage taken while dashing. Rams enemies within 0.8 tiles for 20 damage. |
| Encore | Needs a full meter. For 6 s: no damage taken, no ammo used, cooldowns halved, 1.25x speed, combo does not expire. |

Shots hit the nearest enemy within 0.4 tiles of the ray (0.5 for the CEO), or the nearest printer within 0.4.

## Launching

- **Launch range.** A coworker left with 20 health or less (60 for the CEO) is in launch range. Entering it makes them dizzy for 1.2 s, once: they stand still and cannot attack.
- **Heavy hits** are the keyboard, confetti, the chair dash, printers, returned memos and flying bodies. A heavy hit that knocks a coworker out launches them. Staples only drop them, except the CEO: whatever lands the last hit launches him.
- **Flight.** A launched body flies at 13 tiles/s away from the hit for up to 0.7 s, or until it hits a wall. The player's launches bend up to 0.35 rad towards the nearest living coworker in sight within 8 tiles.
- **Bowling.** A flying body deals 40 heavy damage to every living coworker within 0.75 tiles, once each, and sets off printers it touches.
- **Glass.** A flying body, or the charging CEO, smashes glass inside the building. The pane becomes floor for the rest of the floor, for everyone. Glass in the outer wall holds.
- **Time back.** In in-game time: intern 15 seconds, manager 30, HR 30, CEO 3 minutes. Add 10 seconds when a flying body did it ("Bowled!"). Every pane smashed by a body wins 20 more.
- A launch is worth double points.
- **Hitstop.** A launch freezes the game for 0.06 s, a launch of the CEO for 0.3 s. Turning still works and a dash press is remembered.

## Combo, score and Encore

- Each KO adds 1 to the combo and resets a 4 s combo timer. When the timer runs out the combo is 0.
- A KO scores its base points times the combo, capped at 8x.
- Each KO adds 10 to the Encore meter (max 100). KOs during an Encore add nothing.
- Combo call-outs at 3 "On a roll!", 5 "Synergy!", 8 "Unstoppable!", 12 "Employee of the month!".
- Winning adds 100 points per whole spare minute. The best score of the session is shown on the win screen.

## Controls

- W/S or Up/Down: move. A/D: strafe. Left/Right: turn. Mouse: turn (browser uses pointer lock).
- Left click or Space: stapler. Right click or F: confetti cannon. Shift: chair dash. E or Q: Encore.
- Enter: start, retry or resume. Esc or P: pause.

## Map tiles

Maps are 24x24, row 0 at the top, x is the column, y is the row. The player and entities spawn at the tile centre (x + 0.5, y + 0.5).

| Tile | Meaning |
| --- | --- |
| `#` | Concrete wall (grey) |
| `C` | Cubicle partition (blue-grey fabric) |
| `G` | Glass wall (light cyan, blocks movement, sight and shots until it is smashed) |
| `W` | Whiteboard wall (white with marker scribbles) |
| `D` | Door (wood). Opens by itself when the player faces it (within 60 degrees) from 1.8 tiles, or is within 1.0 tile. Slides open in 0.25 s and stays open. Enemies can't open doors. |
| `E` | Exit: elevator on levels 1 to 4, revolving door to the street on level 5. Solid. Coming within 1.2 tiles of the revolving door with the keycard wins the game; an elevator has to be called first (see Elevator). Without it the HUD shows "Need the keycard". Nothing else happens in the frame that leaves a floor: no shots, pickups or enemy moves. |
| `.` | Floor |
| `S` | Secret wall: a whiteboard with a small pink 13 on it. Any player shot, keyboard swing or chair dash that touches it slides it open like a door. |
| `P` | Player start |
| `i` `m` `h` `b` | Enemies (below) |
| `c` `s` `a` `k` `f` `v` `n` | Pickups (below) |
| `x` | Printer (below) |
| `r` | Reply-all spawn point (below) |

## Enemies

Nobody looks up for the first 2 s on a floor. After that enemies wake up when they can see the player (clear line of sight within 12 tiles). Getting hurt wakes them at any time. Awake enemies chase, running straight at the player only when their whole body fits along the line, and following the shortest open path otherwise. They keep 0.6 tiles apart from each other; the one listed later yields, so two never jam in a doorway. They never block the player, so a crowd can't trap them. Memos and melee need a clear line of sight too. A line of sight is clear only when it touches no solid tile, the same rule that stops staples, so an enemy that can hit the player can be shot back.

| Tile | Enemy | Health | Speed (tiles/s) | Attack | Launch wins | Points | Drops |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `i` | Intern | 30 | 3.4 | Melee, 6 damage, 0.8 s cooldown | 15 s | 100 | Staples |
| `m` | Middle manager | 60 | 2.4 | Melee "quick sync", 10 damage plus 3 in-game minutes, 1.2 s cooldown | 30 s | 250 | Confetti |
| `h` | HR rep | 40 | 2.2 | Memo (8 damage) every 1.6 s when in sight, keeps about 4 tiles away and strafes | 30 s | 200 | Coffee |
| `b` | CEO (level 5 boss) | 900 | 2.6 | Fan of 3 memos (12 damage each) every 1.4 s, melee for 18 damage, 1.0 s cooldown, and phases (below) | 3 min | 2000 | Keycard |

- Melee attacks are telegraphed: within 0.9 tiles the enemy winds up for 0.3 s, then hits if the player is still within 1.2 tiles.
- Memos fly at 7 tiles/s and stop at walls.
- Coworkers talk. One who wakes up says a line in a bubble over their head, at most one new bubble a second.
- Dashing within 0.9 tiles of a memo returns it to sender: it flies at double speed at the nearest living HR rep or CEO within 12 tiles (back the way it came if there is none) and hits the first enemy it touches for 40 damage. Being hit by a memo that is already returned is impossible.
- Hits knock enemies back (the CEO barely moves). Dead enemies leave a flat corpse sprite and no longer block anything.

## CEO

The CEO has three phases of 300 health. A hit never carries over into the next phase, and each change makes him untouchable for 1 s, so no phase can be skipped. Each change also shakes a coffee and a box of confetti out of his pockets.

1. **Performance review.** Memo fans of 3.
2. **All-hands meeting.** Memo fans of 5, and every 6 s two interns arrive at the next reply-all points, up to 6 living interns.
3. **Hostile takeover.** Phase 2, plus a charge every 4.5 s when he sees the player from more than 2 tiles away. He winds up for 0.7 s, then runs in a straight line at 10 tiles/s for up to 1.2 s, dealing 25 damage within 0.9 tiles. He smashes glass and sets off printers on the way. Hitting a wall leaves him dizzy for 1.6 s, and he takes double damage until it passes.

He carries the keycard, so he cannot be skipped.

## Printers

Printers (`x`) block nothing. Any player attack makes one explode: 60 damage to enemies and 15 to the player within 2.5 tiles in line of sight, and it sets off other printers in reach.

## Reply-all

Picking up the keycard triggers "Reply-all!": an awake intern arrives at every `r` tile. On level 5 the CEO carries the keycard.

## Elevator

Reaching an elevator with the keycard calls it. It takes 10 s to arrive, and an awake intern arrives at every `r` tile when it is called and again 5 s later. Once it has arrived, being within 1.2 tiles of it ends the level. The objective line counts down.

## Pickups

Pickups are taken when the player comes within 0.8 tiles.

| Tile | Pickup | Effect |
| --- | --- | --- |
| `c` | Coffee | +25 health (not taken at full health) |
| `s` | Staples | +20 staples (not taken at the maximum) |
| `a` | Confetti | +3 shells (not taken at the maximum) |
| `k` | Keycard | Unlocks this level's exit, triggers reply-all |
| `f` | Friendship bracelet | -10 in-game minutes |
| `v` | Golden vinyl | One hidden per floor. +1300 points and fills the Encore meter |
| `n` | Office cat | Purrs for +13 health, which may go above 100. Stays where it is |

## Easter eggs

- KO number 13 of a run is "Lucky 13!": +1300 points and a full Encore meter.
- Collecting all five golden vinyls changes the win screen's seats to "On stage".
- Typing `1989` toggles retro mode: a neon synthwave palette.
- The Konami code (up up down down left right left right B A) toggles party mode: permanent disco lights and four times the confetti.
- 13 s without touching anything: "Your status is now: Away".
- Enemies mutter office-speak when knocked out, and the first printer to blow up says "PC LOAD LETTER".

## Losing and retrying

- Health 0: "You got pulled into a meeting."
- Enter retries the current floor with the score, KOs, vinyls and ammo it was entered with, at least 80 staples and 6 shells, the clock no later than 7:15 PM on the first retry and 15 minutes earlier on each one after that (never before 6:30 PM), and 100 health plus 25 for every retry of that floor in a row (up to 200).

## Screens

- Title screen: a gig poster pasted on a brick wall, with the game name "Escape the Office", the premise in one line, controls, "Press Enter".
- Win screen: "You made it!", arrival time, time to spare, KOs, launches, longest bowl, best combo, score, best score, and seats: at least 50 minutes to spare "Backstage", at least 30 "Front row", at least 10 "Floor seats", otherwise "Nosebleeds". Behind it the concert plays: stage, light beams, confetti and a crowd waving glowing bracelets.
- Lose screens: the clock and health messages above, on a poster stamped "Sold out". Enter works at once.

## HUD

The view fills the screen and the HUD is pinned over it as torn paper cards.

- Bottom left: health with a segmented bar, staples and confetti. Bottom right: score and the Encore meter.
- Top centre: the clock card (red when less than 15 in-game minutes are left), and under it the objective with an arrow along the shortest path to it (doors count as open).
- Top right: minimap with walls, doors, awake enemies, the objective and the player.
- Top left: combo count and its timer. The CEO's health bar with its phase marks shows once awake.
- Over coworkers' heads: speech bubbles, a red LAUNCH tag in launch range, a "!" while winding up, and what just happened to them ("Bowled!", "Ram!").
- **Banner cards** slam in for the big moments: arriving on a floor, the first launch range of a run ("One solid hit sends them flying"), reply-all, Encore, CEO phases, the elevator arriving.
- **Phone card.** Mia is holding your spot and texts when you reach each floor, and at 30, 15 and 5 minutes to eight.
- A crosshair with hit markers, KO popups, and the weapon.

## Feedback

Every hit answers at once in four ways: a flash, a sound, a push and paper. Launches add hitstop, a shake, a trail and a thud where the body lands. Encore tints the view with disco lights.

Sound is synthesised, with no samples. Music sits about 10 dB under the big hits and ducks when they land. Sounds in the world are panned, fade with distance and are muffled behind walls. The original synth-pop loop adds layers with the combo, during Encore and as 8:00 PM approaches.

## Rendering

The look is a screen-printed gig poster: few inks, dark outlines, visible dots.

- Internal resolution 480x300 for the world and the HUD alike, scaled up to the window.
- Grid raycaster (DDA) with textured walls, floor and ceiling, distance shading, 75 degree field of view, and billboard sprites sorted back to front with a per-column depth buffer.
- Everything is printed in one fixed palette of 24 inks with a 4x4 ordered dither between neighbouring inks. Coworkers and pickups have dark outlines so they read at any distance.
- Each floor has its own light: dusk gold, server-room teal, meeting-room rose, blackout violet, lobby gold.
- **The building is alive.** Coworkers who stay out of it peek over cubicle walls. They cheer while the combo is 3 or more and duck when something explodes.
- **The show is outside.** Outer walls have windows onto the city. The sky darkens with the clock and the stadium's searchlights get closer on every floor down. Floor 13 has no windows.
- Wall clocks show the real game time. The keycard and the open exit stand in a beam of light.
- Textures, sprites and sound are generated in code (no assets), so the game stays self-contained.

## Levels

### Level 1: Floor 42: Open Plan

```text
########################
#P.....C.....#..x..c...#
#......C..i..#.i.....m.#
#..CCC.C..i..D.........#
#.i....CCCC..#...i..x..#
#..s.....i...####D######
#CCCC..CCCC..#.........#
#......C..x..#..i...s..#
#..i.x.C..c..#....i....#
#......C.....GGGGG..GGG#
###D####..i..#.........#
#vS....#..m..#r...h...r#
##.c...#.....#...x.....#
#..a...D.....D...i.....#
#..f...#.i...#....k....#
########.....#.........#
#WWWW........####D######
#....x...i...#.........#
#..i....CC...#..m...x..#
#.......CC...#....i....#
#..s....CC...D..r..c...#
#....i.......#....a....#
#.....h......#....r....E
########################
```

### Level 2: Floor 33: Server Room

```text
########################
#P....#...x....#.......#
#.....D...i....D..i..a.#
#..s..#..h...i.#.....i.#
###D###GGGDGGGG###D#####
#......................#
#.CC.CC.CC.CC.CC.CC.CC.#
#.CC.CC.CC.CC.CC.CC.CC.#
#...i......x......i....#
#.CC.CC.CC.CC.CC.CC.CC.#
#.CC.CC.CC.CC.CC.CC.CC.#
#....m...i....i...h....#
#.CC.CC.CC.CC.CC.CC.CC.#
#.CC.CC.CC.CC.CC.CC.CC.#
#.x....i....f...i...x..#
###D####D#######D####D##
#r..i..#...m.r.#.....r.#
#..a...#.c...i.#..h....#
#..x...D...s...D..i..c.#
#....k.#..i....#.......#
#r.....#.....r.#.r...m.#
########....x..D....####
#vS.i.....r....#......E#
########################
```

### Level 3: Floor 21: Meeting Rooms

```text
########################
#P..#...i..h..i..#.x.Sv#
#...D............D..s.##
#...#..CC....CC..#...i.#
##D##..CC.m..CC..###D###
#......CC....CC..#.....#
#.ic...i..x......#.im..#
#WWWWWWWW..WWWWWW#.....#
#.....#......#...#..a..#
#..i..D..s...D.h.D..c..#
#.a...#.i..i.#.x.#.....#
###D###GGGGGG#####GGG###
#...i..............x...#
#..m.......f..h....i...#
#...i..x......i..m.....#
#GGG####D#####D####GGGG#
#......#.....#.....#...#
#..h.i.#..m..#..c..D...#
#..x...#..i..#.i...#.k.#
#..s...D..a..#..x..#...#
#......#.....D..i..#...#
####D###.....#.....##D##
#..r.....r..r..h.r....E#
########################
```

### Level 4: Floor 13: This Floor Does Not Exist

```text
########################
#P...C....i...C....#..r#
#....C..CCCC..C.s..D.a.#
#.s..C..C..C..C....#..r#
#..CCC..C.hC..CCC..#####
#.......C..C.......i...#
#..i....CC.C..i........#
#CCCC..........CCCCCC..#
#...C..x...i...C....C..#
#...C......C...C.m.....#
#.c.D..CCCCCC..C..x.C..#
#...C..C....C..CCCCCC..#
#CCCC..C.n..C......i...#
#..i...C....D..i.......#
#......CCCCCC......CCCC#
#.x..........i..x..C..##
#....CCCC..CCCC....D.Sv#
#..h.C..i....mC..r.C..##
#....C.r..k...C....CCCC#
#....C....f...C..i.....#
#..i.CCCC..CCCC........#
#.......i..........x.r.#
#r....x.......h.......E#
########################
```

The lights are out: shading fades to dark three times faster than on other floors.

### Level 5: Lobby: The Corner Office

```text
########################
#P.......#.x...i.#..a..#
#........D...i...D..c..#
#..s..a..#..i....#.....#
####D#####GGGDGGG###D###
#....i.........i.......#
#..i..CC...m....CC..m..#
#.....CC.x.f..x.CC..i..#
#..i...........i.......#
#WWWWWWWWWW..WWWWWWWWWW#
#....#..i........i..#..#
#.h..D......h.......D.s#
#.c..#..x...m.....x.#.a#
###D##GGGG#DD#GGGG####D#
#......#r......r#......#
#..c.i.#...b....#...m..#
#..a...D........D..i...#
#..m...#........#..h.c.#
#.i....#r..s...r#.i....#
####D#######D#######D###
#.......s......c....x..#
##.i.......h.......i...#
#vSx..i.........i......#
###########E############
```
