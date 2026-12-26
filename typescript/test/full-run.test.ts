import { expect, it, describe } from "vitest";
import { createGame, update } from "../src/game";
import { decide } from "../playtest/bot";

const FRAME = 1 / 60;

describe("a full run", () => {
  it("can be won by a simple bot", () => {
    const game = createGame();
    let deaths = 0;
    let last = game.screen;

    for (let frame = 0; frame < 60 * 900 && game.screen !== "won"; frame += 1) {
      update(game, decide(game, "launcher", FRAME), FRAME);

      if (game.screen === "lost" && last !== "lost") {
        deaths += 1;
      }

      last = game.screen;
    }

    expect(game.screen).toBe("won");
    expect(deaths).toBeLessThan(10);
  }, 30_000);
});
