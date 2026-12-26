import { describe, expect, it } from "vitest";
import { BODY_RADIUS, PLAYER_MAX_HEALTH } from "../src/config";
import { createGame, update } from "../src/game";
import type { EnemyKind, Point } from "../src/levels";
import { createEnemy, emptyInput } from "../src/state";
import type { Enemy, Game } from "../src/state";
import { canOccupy, hasLineOfSight } from "../src/world";

const FRAME = 1 / 60;
const NEAR = 0.26;
const FAR = 0.3;

interface Fight {
  readonly game: Game;
  readonly enemy: Enemy;
}

const stage = (kind: EnemyKind, player: Point, at: Point): Fight => {
  const game = createGame();
  update(game, { ...emptyInput(), start: true }, 0);
  game.player.x = player.x;
  game.player.y = player.y;
  game.player.angle = Math.atan2(at.y - player.y, at.x - player.x);
  const enemy = createEnemy(kind, at.x, at.y, true);
  enemy.memoCooldown = 0;
  game.enemies = [enemy];
  game.pickups = [];
  game.printers = [];

  return { game, enemy };
};

interface Corner {
  readonly player: Point;
  readonly enemy: Point;
}

const wallCorners = (): ReadonlyArray<Corner> => {
  const game = createGame();

  return game.level.tiles.flatMap((row, y) =>
    row.flatMap((_, x) => {
      const player = { x: x - NEAR, y: y + FAR };
      const enemy = { x: x + FAR, y: y - NEAR };

      const isAroundCorner =
        canOccupy(game, player.x, player.y, BODY_RADIUS) &&
        canOccupy(game, enemy.x, enemy.y, BODY_RADIUS) &&
        !hasLineOfSight(game, player, enemy);

      return isAroundCorner ? [{ player, enemy }] : [];
    }),
  );
};

describe("fights around walls", () => {
  it("lets the player shoot back at any HR rep that can throw a memo", () => {
    const player = { x: 14.75, y: 3.5 };
    let thrown = 0;
    const unfair: Array<Point> = [];

    for (let index = 0; index < 720; index += 1) {
      const angle = (index / 720) * Math.PI * 2;
      const at = { x: player.x + Math.cos(angle) * 6, y: player.y + Math.sin(angle) * 6 };
      const { game, enemy } = stage("hr", player, at);
      const { health } = enemy;
      update(game, emptyInput(), 0);

      if (game.memos.length === 0) {
        continue;
      }

      thrown += 1;
      update(game, { ...emptyInput(), fire: true }, 0);

      if (enemy.health === health) {
        unfair.push(at);
      }
    }

    expect(thrown).toBeGreaterThan(0);
    expect(unfair).toEqual([]);
  });

  it.each(["intern", "manager", "ceo"] as const)("stops %s melee at wall corners", (kind) => {
    const corners = wallCorners();
    expect(corners.length).toBeGreaterThan(0);

    for (const { player, enemy: at } of corners) {
      const { game, enemy } = stage(kind, player, at);
      enemy.windup = FRAME / 2;
      update(game, emptyInput(), FRAME);
      expect(enemy.meleeCooldown).toBeGreaterThan(0);
      expect(game.player.health).toBe(PLAYER_MAX_HEALTH);
    }
  });

  it("stops the keyboard at wall corners", () => {
    for (const { player, enemy: at } of wallCorners()) {
      const { game, enemy } = stage("intern", player, at);
      const { health } = enemy;
      game.player.staples = 0;
      update(game, { ...emptyInput(), fire: true }, 0);
      expect(game.player.weapon).toBe("keyboard");
      expect(enemy.health).toBe(health);
    }
  });
});
