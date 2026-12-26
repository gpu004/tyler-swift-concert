import { describe, expect, it } from "@effect/vitest";
import { MELEE_RANGE, PLAYER_MAX_HEALTH } from "../src/config";
import { createGame, emptyInput, update } from "../src/game";
import type { Enemy, Game } from "../src/game";
import { LEVELS } from "../src/levels";
import type { EnemyKind } from "../src/levels";

const FRAME = 1 / 60;
const CHASE_SECONDS = 40;

const playing = (level = 0): Game => {
  const game = createGame(level);
  update(game, { ...emptyInput(), start: true }, 0);

  for (const door of game.doors.values()) {
    door.openness = 1;
  }

  return game;
};

const placeEnemy = (game: Game, kind: EnemyKind, x: number, y: number): Enemy => {
  const [spawned] = game.enemies;

  if (spawned === undefined) {
    throw new Error("The level has no enemies");
  }

  const enemy = { ...spawned, kind, x, y, health: 20, meleeCooldown: 0, memoCooldown: 0 };
  game.enemies = [enemy];

  return enemy;
};

const standAt = (game: Game, x: number, y: number): void => {
  game.player.x = x;
  game.player.y = y;
};

describe("fights around walls", () => {
  it("lets the player shoot back at any HR rep that can throw a memo", () => {
    let thrown = 0;
    const unfair: Array<string> = [];

    for (let index = 0; index < 720; index += 1) {
      const angle = (index / 720) * Math.PI * 2;
      const game = playing();
      const x = 14.75 + Math.cos(angle) * 6;
      const y = 3.5 + Math.sin(angle) * 6;
      standAt(game, 14.75, 3.5);
      const enemy = placeEnemy(game, "hr", x, y);
      update(game, emptyInput(), 0);

      if (game.memos.length === 0) {
        continue;
      }

      thrown += 1;
      game.player.angle = angle;
      update(game, { ...emptyInput(), fire: true }, 0);

      if (enemy.health === 20) {
        unfair.push(`(${x.toFixed(2)}, ${y.toFixed(2)})`);
      }
    }

    expect(thrown).toBeGreaterThan(0);
    expect(unfair).toEqual([]);
  });

  it.each(["intern", "manager", "ceo"] as const)("stops %s melee at a wall corner", (kind) => {
    const game = playing();
    standAt(game, 2.74, 3.3);
    const enemy = placeEnemy(game, kind, 3.3, 2.74);
    const { minutes } = game;
    enemy.awake = true;
    update(game, emptyInput(), 0);
    expect(game.player.health).toBe(PLAYER_MAX_HEALTH);
    expect(game.minutes).toBe(minutes);
  });

  it("stops the keyboard at a wall corner", () => {
    const game = playing();
    standAt(game, 2.74, 3.3);
    const enemy = placeEnemy(game, "intern", 3.3, 2.74);
    game.player.angle = -Math.PI / 4;
    game.player.staples = 0;
    update(game, { ...emptyInput(), fire: true }, 0);
    expect(enemy.health).toBe(20);
  });
});

describe("chasing", () => {
  it.each([...LEVELS.keys()])(
    "brings every enemy on level index %i to a player who stands still",
    (level) => {
      const game = playing(level);
      game.enemies = game.enemies.map((enemy) => ({ ...enemy, kind: "intern", awake: true }));
      const { minutes } = game;

      for (let frame = 0; frame < CHASE_SECONDS * 60 && game.enemies.length > 0; frame += 1) {
        update(game, emptyInput(), FRAME);
        game.player.health = PLAYER_MAX_HEALTH;
        game.minutes = minutes;
        game.enemies = game.enemies.filter(
          ({ x, y }) => Math.hypot(x - game.player.x, y - game.player.y) > MELEE_RANGE,
        );
      }

      expect(game.enemies.map(({ x, y }) => ({ x, y }))).toEqual([]);
    },
  );
});
