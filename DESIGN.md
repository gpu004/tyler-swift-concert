# Game design: Escape the Office

Both versions (`typescript/` and `cpp/`) implement this spec. Gameplay, numbers and maps must match.

## Premise

It is 6:30 PM on a Friday. You are stuck on floor 42 of Synergy Corp, and the Taylor Swift concert starts at 8:00 PM. Blast your way past interns, middle managers, HR and the CEO, and get out before the show starts.

## The loop

Time is the resource and fighting is how you earn it. The clock runs fast, every knockout (KO) buys minutes back, and chained KOs build a score combo and charge an Encore. Standing still loses; charging in wins.

## Clock

- The clock starts at 6:30 PM. One real second is one in-game minute, so doing nothing loses in 90 real seconds.
- KOs take minutes off the clock (see Enemies). A friendship bracelet takes off 10. The clock never goes earlier than 6:30 PM.
- A middle manager's "quick sync" adds 3 in-game minutes.
- At 8:00 PM the game is lost: "The show started without you."

## Player

- 100 health (max 100), 80 staples (max 200), 6 confetti shells (max 20), starts facing east.
- Moves at 5.0 tiles/s, turns at 2.8 rad/s with the keyboard. Collision radius 0.25 tiles.
- After taking damage the player cannot be hurt again for 0.4 s.
- Finishing a floor restores 40 health.

### Attacks

| Attack | Behaviour |
| --- | --- |
| Stapler | Automatic hitscan. 1 staple, 10 damage, 0.14 s cooldown, range 16. |
| Keyboard | Replaces the stapler at 0 staples. Hits everything within 1.6 tiles and 0.8 rad of the aim for 25 damage, 0.4 s cooldown, heavy knockback. |
| Confetti cannon | 8 hitscan pellets evenly spread over 0.36 rad, 10 damage each, range 9, 1 shell, 0.65 s cooldown, heavy knockback. |
| Chair dash | 14 tiles/s for 0.2 s in the movement direction (forward if standing still), 0.9 s cooldown. No damage taken while dashing. Rams enemies within 0.8 tiles for 20 damage. |
| Encore | Needs a full meter. For 6 s: no damage taken, no ammo used, cooldowns halved, 1.25x speed, combo does not expire. |

Shots hit the nearest enemy within 0.4 tiles of the ray (0.5 for the CEO), or the nearest printer within 0.4.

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
| `G` | Glass wall (light cyan, blocks movement and shots) |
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

Enemies wake up when they can see the player (clear line of sight within 12 tiles) or get hurt, then chase, running straight at the player only when their whole body fits along the line, and following the shortest open path otherwise. They keep 0.6 tiles apart from each other; the one listed later yields, so two never jam in a doorway. They never block the player, so a crowd can't trap them. Melee needs a clear line of sight too.

| Tile | Enemy | Health | Speed (tiles/s) | Attack | KO minutes | Points | Drops |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `i` | Intern | 20 | 3.4 | Melee, 6 damage, 0.8 s cooldown | 1 | 100 | Staples |
| `m` | Middle manager | 50 | 2.4 | Melee "quick sync", 10 damage plus 3 in-game minutes, 1.2 s cooldown | 2 | 250 | Confetti |
| `h` | HR rep | 30 | 2.2 | Memo (8 damage) every 1.6 s when in sight, keeps about 4 tiles away and strafes | 2 | 200 | Coffee |
| `b` | CEO (level 5 boss) | 600 | 2.6 | Fan of 3 memos (12 damage each) every 1.4 s, and melee for 18 damage, 1.0 s cooldown | 5 | 2000 | Keycard |

- Melee attacks are telegraphed: within 0.9 tiles the enemy winds up for 0.3 s, then hits if the player is still within 1.2 tiles.
- Memos fly at 7 tiles/s and stop at walls.
- At half health the CEO calls an "All-hands meeting!": memo fans grow to 5, and every 6 s two interns arrive at the next reply-all points, up to 6 living interns.
- Dashing within 0.9 tiles of a memo returns it to sender: it flies at double speed at the nearest living HR rep or CEO within 12 tiles (back the way it came if there is none) and hits the first enemy it touches for 40 damage. Being hit by a memo that is already returned is impossible.
- Hits knock enemies back (the CEO barely moves). Dead enemies leave a flat corpse sprite and no longer block anything.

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

- Title screen: game name "Escape the Office", the premise in one line, controls, "Press Enter".
- Win screen: "You made it!", arrival time, time to spare, KOs, best combo, score, best score, and seats: at least 40 minutes to spare "Backstage", at least 20 "Front row", at least 5 "Floor seats", otherwise "Nosebleeds". Behind it the concert plays: stage, light beams, confetti and a crowd waving glowing bracelets.
- Lose screens: the clock and health messages above.

## HUD

- Status bar along the bottom: health, staples, confetti, the clock (red when less than 15 in-game minutes are left), score, and the Encore meter.
- Top centre: the current objective, with an arrow along the shortest path to it (doors count as open). Below it, the message line.
- Top right: minimap with walls, doors, awake enemies, the objective and the player.
- Top left: combo count and its timer. The CEO's health bar shows once awake.
- A crosshair with hit markers, KO popups ("+200  -1 MIN"), and the weapon sprite.

## Feedback

Hits flash the enemy and spray paper, KOs burst into confetti, explosions, cannon shots and damage shake the view, and Encore tints it with disco lights. Both versions synthesise their sound effects and an original looping synth track that gets busier with the combo, during Encore, and when time is short.

## Rendering

- Grid raycaster (DDA) with textured walls, floor and ceiling (carpet and ceiling tiles), distance shading, 75 degree field of view, and billboard sprites sorted back to front with a per-column depth buffer.
- Textures, sprites and sound are generated in code (no assets), so both versions stay self-contained.
- Internal resolution 320 pixels wide, scaled up to the window.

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
