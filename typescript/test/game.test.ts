import { Result } from "effect";
import { describe, expect, it } from "vitest";
import {
  CLOCK_START_MINUTES,
  CONCERT_START_MINUTES,
  ENCORE_FULL,
  LEVEL_SIZE,
  PLAYER_MAX_HEALTH,
} from "../src/config";
import { createGame, formatClock, objectiveOf, ratingFor, update } from "../src/game";
import { LEVEL_SOURCES, LEVELS, parseLevel } from "../src/levels";
import type { EnemyKind } from "../src/levels";
import { damageEnemy, hurtPlayer } from "../src/combat";
import { createEnemy, emptyInput } from "../src/state";
import type { Enemy, Game, Input } from "../src/state";
import { buildFlowField, castRay, isSolid, smashGlass, tileKey } from "../src/world";

const FRAME = 1 / 60;

const playing = (level = 0): Game => {
  const game = createGame(level);
  update(game, { ...emptyInput(), start: true }, 0);

  return game;
};

const step = (game: Game, input: Input, seconds: number): void => {
  for (let frame = 0; frame < Math.round(seconds * 60); frame += 1) {
    update(game, input, FRAME);
  }
};

const empty = (level = 0): Game => {
  const game = playing(level);
  game.enemies = [];
  game.printers = [];
  game.pickups = [];

  return game;
};

interface Duel {
  readonly game: Game;
  readonly enemy: Enemy;
}

const duel = (kind: EnemyKind, distance: number): Duel => {
  const game = empty();
  game.player.x = 14.5;
  game.player.y = 12.5;
  const enemy = createEnemy(kind, 14.5 + distance, 12.5, true);
  game.enemies = [enemy];

  return { game, enemy };
};

describe("levels", () => {
  it("parses every level to a closed grid with one start and one exit", () => {
    for (const source of LEVEL_SOURCES) {
      const level = Result.getOrThrow(parseLevel(source));
      const symbols = Array.from(source.rows.join(""));
      expect(level.tiles.every((row) => row.length === LEVEL_SIZE)).toBe(true);
      expect(symbols.filter((symbol) => symbol === "P")).toHaveLength(1);
      expect(symbols.filter((symbol) => symbol === "E")).toHaveLength(1);
      expect(symbols.filter((symbol) => symbol === "v")).toHaveLength(1);
      expect(symbols.filter((symbol) => symbol === "S")).toHaveLength(1);

      const border = level.tiles.flatMap((row, y) =>
        row.filter((_, x) => x === 0 || y === 0 || x === LEVEL_SIZE - 1 || y === LEVEL_SIZE - 1),
      );

      const closed = new Set(["concrete", "whiteboard", "glass", "exit"]);
      expect(border.filter((tile) => !closed.has(tile))).toEqual([]);
    }
  });

  it("can reach everything except the vinyl without opening the secret", () => {
    for (const index of LEVELS.keys()) {
      const game = createGame(index);
      const field = buildFlowField(game, game.player, true);

      for (const spawn of [...game.level.enemies, ...game.level.pickups, ...game.level.replyAll]) {
        const hidden = "kind" in spawn && spawn.kind === "vinyl";
        expect((field[tileKey(spawn.x, spawn.y)] ?? -1) >= 0).toBe(!hidden);
      }
    }
  });

  it("rejects malformed rows", () => {
    const bad = parseLevel({ name: "bad", dark: false, exitName: "exit", rows: ["###"] });
    expect(Result.isFailure(bad)).toBe(true);
  });
});

describe("clock", () => {
  it("formats the start and concert times", () => {
    expect(formatClock(CLOCK_START_MINUTES)).toBe("6:30 PM");
    expect(formatClock(CONCERT_START_MINUTES)).toBe("8:00 PM");
  });

  it("gives more time on each retry in a row", () => {
    const game = empty(1);
    game.checkpoint = { ...game.checkpoint, minutes: CONCERT_START_MINUTES - 1 };

    const clocks = [1, 2, 3, 4, 5].map(() => {
      game.minutes = CONCERT_START_MINUTES;
      update(game, emptyInput(), FRAME);
      update(game, { ...emptyInput(), start: true }, FRAME);
      game.checkpoint = { ...game.checkpoint, minutes: CONCERT_START_MINUTES - 1 };

      return formatClock(game.minutes);
    });

    expect(clocks).toEqual(["7:15 PM", "7:00 PM", "6:45 PM", "6:30 PM", "6:30 PM"]);
  });

  it("loses after 90 idle seconds and retries the floor", () => {
    const game = empty();
    step(game, emptyInput(), 89);
    expect(game.screen).toBe("playing");
    step(game, emptyInput(), 2);
    expect(game.lossReason).toBe("The show started without you.");
    update(game, { ...emptyInput(), start: true }, FRAME);
    expect(game.screen).toBe("playing");
    expect(game.minutes).toBeLessThanOrEqual(19 * 60 + 15);
    expect(game.player.health).toBe(PLAYER_MAX_HEALTH + 25);
  });

  it("gives time back for a launch, not for a staple KO, and never before 6:30", () => {
    const launched = duel("intern", 1.5);
    launched.game.minutes = CLOCK_START_MINUTES + 30;
    launched.enemy.health = 10;
    update(launched.game, { ...emptyInput(), confetti: true }, 0);
    expect(launched.game.launches).toBe(1);
    expect(launched.game.minutes).toBe(CLOCK_START_MINUTES + 29.75);

    const stapled = duel("intern", 1.5);
    stapled.game.minutes = CLOCK_START_MINUTES + 30;
    stapled.enemy.health = 10;
    update(stapled.game, { ...emptyInput(), fire: true }, 0);
    expect([stapled.game.kills, stapled.game.launches]).toEqual([1, 0]);
    expect(stapled.game.minutes).toBe(CLOCK_START_MINUTES + 30);

    const early = duel("intern", 1.5);
    early.enemy.health = 10;
    update(early.game, { ...emptyInput(), confetti: true }, 0);
    expect(early.game.minutes).toBe(CLOCK_START_MINUTES);
  });

  it("telegraphs a quick sync that a dash can avoid", () => {
    const { game } = duel("manager", 0.8);
    step(game, emptyInput(), 0.2);
    expect(game.player.health).toBe(100);
    step(game, emptyInput(), 0.2);
    expect(game.player.health).toBe(90);
    expect(game.minutes).toBeGreaterThan(CLOCK_START_MINUTES + 3);

    const dodged = duel("manager", 0.8);
    step(dodged.game, emptyInput(), 0.2);
    step(dodged.game, { ...emptyInput(), forward: -1, dash: true }, 0.2);
    expect(dodged.game.player.health).toBe(100);
  });
});

describe("weapons", () => {
  it("staples for 10 and spends a staple", () => {
    const { game, enemy } = duel("intern", 3);
    update(game, { ...emptyInput(), fire: true }, 0);
    expect(game.player.staples).toBe(79);
    expect(enemy.health).toBe(20);
  });

  it("falls back to the keyboard without staples", () => {
    const { game, enemy } = duel("manager", 1.2);
    game.player.staples = 0;
    update(game, { ...emptyInput(), fire: true }, 0);
    expect(enemy.health).toBe(35);
    expect(enemy.knockX).toBeGreaterThan(3);
  });

  it("flattens a manager with point-blank confetti", () => {
    const { game, enemy } = duel("manager", 1);
    update(game, { ...emptyInput(), confetti: true }, 0);
    expect(enemy.dead).toBe(true);
    expect(game.player.confetti).toBe(5);
    expect(game.pickups.map((pickup) => pickup.kind)).toEqual(["confetti"]);
  });

  it("rams interns with the chair dash", () => {
    const { game, enemy } = duel("intern", 2);
    enemy.health = 20;
    step(game, { ...emptyInput(), dash: true }, 0.2);
    expect(enemy.dead).toBe(true);
    expect(enemy.flight).toBeGreaterThan(0);
    expect(game.player.health).toBe(100);
  });

  it("chains printer explosions", () => {
    const { game, enemy } = duel("manager", 5);
    game.printers = [
      { x: 16.5, y: 12.5, exploded: false },
      { x: 18.5, y: 12.5, exploded: false },
    ];
    game.player.x = 13.9;
    update(game, { ...emptyInput(), fire: true }, 0);
    expect(game.printers.every((printer) => printer.exploded)).toBe(true);
    expect(enemy.dead).toBe(true);
    expect(game.message).toBe("PC LOAD LETTER");
  });
});

describe("launching", () => {
  it("makes a coworker dizzy once on entering launch range", () => {
    const { game, enemy } = duel("manager", 3);
    enemy.health = 30;
    update(game, { ...emptyInput(), fire: true }, 0);
    expect(enemy.dizzyTimer).toBe(1.2);
    expect(game.banner?.title).toBe("LAUNCH RANGE");
    step(game, emptyInput(), 1);
    expect(enemy.x).toBeCloseTo(17.5, 0);
    step(game, emptyInput(), 0.4);
    update(game, { ...emptyInput(), fire: true }, 0);
    expect(enemy.dizzyTimer).toBe(0);
  });

  it("bowls over the coworkers behind", () => {
    const { game, enemy } = duel("intern", 1.5);
    const behind = createEnemy("manager", 18.5, 12.5, true);
    game.enemies.push(behind);
    game.minutes = CLOCK_START_MINUTES + 30;
    enemy.health = 10;
    update(game, { ...emptyInput(), confetti: true }, 0);
    const { minutes } = game;
    behind.dizzyTimer = 5;
    step(game, emptyInput(), 0.6);
    expect(behind.dead).toBe(true);
    expect([game.launches, game.longestBowl]).toEqual([2, 2]);
    expect(game.minutes - minutes).toBeLessThan(0);
  });

  it("bends a launch towards the nearest coworker in sight", () => {
    const { game, enemy } = duel("intern", 1.5);
    game.enemies.push(createEnemy("manager", 20.5, 13.7, false));
    enemy.health = 10;
    update(game, { ...emptyInput(), confetti: true }, 0);
    expect(enemy.flightY).toBeGreaterThan(1);
    expect(Math.hypot(enemy.flightX, enemy.flightY)).toBeCloseTo(13);
  });

  it("smashes glass inside the building but not in the outer wall", () => {
    const { game, enemy } = duel("intern", 0);
    game.player.x = 15.5;
    game.player.y = 7.2;
    game.player.angle = Math.PI / 2;
    game.minutes = CLOCK_START_MINUTES + 30;
    enemy.x = 15.5;
    enemy.y = 8.5;
    enemy.health = 10;
    expect(isSolid(game, 15.5, 9.5)).toBe(true);
    step(game, { ...emptyInput(), confetti: true }, 0.3);
    expect(isSolid(game, 15.5, 9.5)).toBe(false);
    expect(enemy.y).toBeGreaterThan(10);

    const tower = playing();
    tower.level = {
      ...tower.level,
      tiles: tower.level.tiles.map((row) => row.map(() => "glass")),
    };
    expect(smashGlass(tower, 0.5, 12.5)).toBe(false);
    expect(smashGlass(tower, 12.5, 23.5)).toBe(false);
    expect(smashGlass(tower, 12.5, 12.5)).toBe(true);
  });

  it("freezes the game for a moment and remembers a dash", () => {
    const { game, enemy } = duel("intern", 1.5);
    enemy.health = 10;
    update(game, { ...emptyInput(), confetti: true }, 0);
    expect(game.hitstop).toBe(0.06);
    const { minutes } = game;
    update(game, { ...emptyInput(), dash: true, mouseTurn: 0.5 }, FRAME);
    expect(game.minutes).toBe(minutes);
    expect(game.player.angle).toBe(0.5);
    step(game, emptyInput(), 0.1);
    expect(game.player.dashTimer).toBeGreaterThan(0);
  });
});

describe("mercy", () => {
  it("never lets one hit finish a player with more than 20 health", () => {
    const { game } = duel("ceo", 0.8);
    game.player.health = 21;
    hurtPlayer(game, 25);
    expect(game.player.health).toBe(1);
    game.player.mercyTimer = 0;
    hurtPlayer(game, 25);
    expect(game.player.health).toBe(0);
  });

  it("drops coffee for a player in trouble, once every 10 seconds", () => {
    const { game } = duel("intern", 2);
    game.enemies = [1.5, 2.5].map((away) => createEnemy("intern", 14.5 + away, 12.5, true));
    game.player.health = 30;

    for (const enemy of game.enemies) {
      enemy.health = 10;
      game.player.cooldown = 0;
      update(game, { ...emptyInput(), fire: true }, 0);
    }

    expect(game.pickups.map(({ kind }) => kind)).toEqual(["coffee", "staples"]);
  });

  it("lets the player look around for 2 seconds on a new floor", () => {
    const game = playing();
    step(game, emptyInput(), 1.9);
    expect(game.enemies.some((enemy) => enemy.awake)).toBe(false);
    step(game, emptyInput(), 0.3);
    expect(game.enemies.some((enemy) => enemy.awake)).toBe(true);
  });
});

describe("combo and encore", () => {
  it("multiplies points and lapses after 4 seconds", () => {
    const { game } = duel("intern", 1);
    game.enemies.push(createEnemy("intern", 15.6, 12.5, true));
    step(game, { ...emptyInput(), fire: true }, 1.2);
    expect(game.combo).toBe(2);
    expect(game.score).toBe(300);
    step(game, emptyInput(), 4);
    expect(game.combo).toBe(0);
  });

  it("encore makes the player invulnerable and saves ammo", () => {
    const { game } = duel("manager", 0.8);
    game.encoreMeter = ENCORE_FULL;
    update(game, { ...emptyInput(), encore: true, fire: true }, FRAME);
    step(game, emptyInput(), 1);
    expect(game.player.staples).toBe(80);
    expect(game.player.health).toBe(100);
    expect(game.encoreMeter).toBe(0);
  });
});

describe("doors, keycard and exit", () => {
  it("slides doors open when walked at", () => {
    const game = empty();
    game.player.x = 11.5;
    game.player.y = 3.5;
    expect(isSolid(game, 13.5, 3.5)).toBe(true);
    step(game, { ...emptyInput(), forward: 1 }, 1);
    expect(game.player.x).toBeGreaterThan(14);
  });

  it("needs the keycard and a held-out elevator call to leave", () => {
    const game = empty();
    game.player.x = 22.5;
    game.player.y = 22.5;
    step(game, emptyInput(), 3);
    expect(game.levelIndex).toBe(0);
    expect(game.message).toBe("Need the keycard");
    game.pickups = [{ kind: "keycard", x: 22.5, y: 22.5, taken: false }];
    step(game, emptyInput(), 2 * FRAME);
    expect(game.elevatorCalled).toBe(true);
    game.player.health = 1000;
    step(game, emptyInput(), 9.5);
    expect(game.levelIndex).toBe(0);
    step(game, emptyInput(), 1);
    expect(game.levelIndex).toBe(1);
  });

  it("spawns an intern on every reply-all tile", () => {
    const game = empty();
    game.pickups = [{ kind: "keycard", x: 1.5, y: 1.5, taken: false }];
    update(game, emptyInput(), FRAME);
    expect(game.enemies).toHaveLength(game.level.replyAll.length);
  });
});

describe("boss", () => {
  it("goes through three phases that no hit can skip", () => {
    const { game, enemy } = duel("ceo", 6);
    const phases: Array<number> = [];

    for (let hit = 0; hit < 3; hit += 1) {
      damageEnemy(game, enemy, 5000, game.player, 1, "heavy");
      phases.push(enemy.health);
      damageEnemy(game, enemy, 5000, game.player, 1, "heavy");
      expect(enemy.health).toBe(phases[hit]);
      game.ceo.shield = 0;
    }

    expect(phases).toEqual([600, 300, 0]);
    expect(enemy.flight).toBeGreaterThan(0);
    expect(game.pickups.map(({ kind }) => kind)).toEqual([
      "coffee",
      "confetti",
      "coffee",
      "confetti",
      "keycard",
    ]);
    expect(objectiveOf(game).text).toBe("Grab the keycard");
  });

  it("launches the CEO even with a staple", () => {
    const { game, enemy } = duel("ceo", 3);
    enemy.health = 5;
    game.ceo.phase = 3;
    update(game, { ...emptyInput(), fire: true }, 0);
    expect([enemy.dead, game.launches, game.hitstop]).toEqual([true, 1, 0.3]);
  });

  it("calls interns to the all-hands", () => {
    const { game } = duel("ceo", 6);
    game.ceo.phase = 2;
    update(game, emptyInput(), FRAME);
    expect(game.enemies.filter((other) => other.kind === "intern")).toHaveLength(2);
  });

  it("charges into a wall and takes double damage while dizzy", () => {
    const { game, enemy } = duel("ceo", 5);
    game.ceo.phase = 3;
    game.ceo.summonTimer = 100;
    enemy.health = 300;
    enemy.memoCooldown = 100;
    step(game, emptyInput(), 0.75);
    game.player.y = 13.9;
    step(game, { ...emptyInput(), strafe: 1 }, 1.2);
    expect(game.ceo.crashed).toBeGreaterThan(0);
    damageEnemy(game, enemy, 10, game.player, 0, "staple");
    expect(enemy.health).toBe(280);
  });
});

describe("easter eggs", () => {
  it("opens the secret wall when shot and awards the vinyl", () => {
    const game = playing();
    game.enemies = [];
    game.player.x = 4.5;
    game.player.y = 11.5;
    game.player.angle = Math.PI;
    update(game, { ...emptyInput(), fire: true }, FRAME);
    expect(game.message).toBe("You found a secret room!");
    step(game, { ...emptyInput(), forward: 1 }, 1);
    expect(game.vinyls).toBe(1);
    expect(game.encoreMeter).toBe(ENCORE_FULL);
  });

  it("returns memos to sender with a dash", () => {
    const { game, enemy } = duel("hr", 3);
    game.memos = [{ x: 15.2, y: 12.5, dx: -7, dy: 0, damage: 8, returned: false, alive: true }];
    step(game, { ...emptyInput(), strafe: 1, dash: true }, 0.4);
    expect(enemy.dead).toBe(true);
    expect(game.player.health).toBe(100);
  });

  it("makes the thirteenth KO lucky", () => {
    const { game } = duel("intern", 2);
    game.kills = 12;
    step(game, { ...emptyInput(), fire: true }, 0.4);
    expect(game.score).toBe(1400);
    expect(game.encoreMeter).toBe(ENCORE_FULL);
  });

  it("toggles cheats from the title screen", () => {
    const game = createGame();
    update(game, { ...emptyInput(), cheat: "party" }, FRAME);
    update(game, { ...emptyInput(), cheat: "retro" }, FRAME);
    expect([game.party, game.retro]).toEqual([true, true]);
  });
});

describe("rating and raycasting", () => {
  it("uses the spare-minute thresholds", () => {
    expect([50, 30, 10, 9.9].map(ratingFor)).toEqual([
      "Backstage",
      "Front row",
      "Floor seats",
      "Nosebleeds",
    ]);
  });

  it("measures the distance to a known wall", () => {
    const game = playing();
    expect(castRay(game, 1.5, 1.5, Math.PI, 16)).toBeCloseTo(0.5);
    expect(castRay(game, 1.5, 1.5, 0, 16)).toBeCloseTo(5.5);
  });
});
