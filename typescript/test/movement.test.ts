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

  it.each([...LEVELS.keys()])(
    "lets every enemy on floor index %i catch a player who stands still",
    (index) => {
      const game = createGame(index);

      for (const door of game.doors.values()) {
        door.openness = 1;
      }

      game.enemies = game.level.enemies.map(({ x, y }) => createEnemy("manager", x, y, true));

      for (let frame = 0; frame < 60 * 40 && game.enemies.length > 0; frame += 1) {
        updateEnemies(game, FRAME);
        game.enemies = game.enemies.filter(
          (enemy) => Math.hypot(enemy.x - game.player.x, enemy.y - game.player.y) > 0.9,
        );
      }

      expect(game.enemies).toEqual([]);
    },
    20_000,
  );
});
