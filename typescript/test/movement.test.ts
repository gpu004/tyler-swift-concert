import { describe, expect, it } from "vitest";
import { updateEnemies } from "../src/enemies";
import { createGame } from "../src/game";
import { LEVELS } from "../src/levels";
import { createEnemy } from "../src/state";
import { castRay, hasLineOfSight } from "../src/world";

const FRAME = 1 / 60;

describe("sight and movement", () => {
  it("never sees through a wall corner that stops shots", () => {
    const game = createGame();
    const corner = { x: 14.95, y: 3.5 };

    for (let index = 0; index < 400; index += 1) {
      const angle = (index / 400) * Math.PI * 2;
      const target = { x: corner.x + Math.cos(angle) * 6, y: corner.y + Math.sin(angle) * 6 };
      const clear = castRay(game, corner.x, corner.y, angle, 6) >= 6;
      expect(hasLineOfSight(game, corner, target)).toBe(clear);
    }
  });

  it("lets every reachable enemy catch a player who stands still", () => {
    for (const index of LEVELS.keys()) {
      const game = createGame(index);

      for (const door of game.doors.values()) {
        door.openness = 1;
      }

      const spawns = game.level.enemies.filter(({ kind }) => kind === "manager" || kind === "ceo");

      const caught = spawns.filter(({ x, y }) => {
        const enemy = createEnemy("manager", x, y, true);
        game.enemies = [enemy];
        let closest = Number.POSITIVE_INFINITY;

        for (let frame = 0; frame < 60 * 40 && closest > 0.9; frame += 1) {
          updateEnemies(game, FRAME);
          closest = Math.hypot(enemy.x - game.player.x, enemy.y - game.player.y);
        }

        return closest <= 0.9;
      });

      expect(caught).toHaveLength(spawns.length);
    }
  });
});
