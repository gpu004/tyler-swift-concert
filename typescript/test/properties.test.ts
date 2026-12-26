import { test as checkProperty } from "@hegeldev/hegel";
import { booleans, floats, fromRegex, integers, oneOf, text } from "@hegeldev/hegel/generators";
import { describe, expect, it } from "@effect/vitest";
import { CLOCK_START_MINUTES, CONCERT_START_MINUTES, MAX_FRAME_SECONDS } from "../src/config";
import { createGame, formatClock, update } from "../src/game";
import { parseLaunchOptions } from "../src/launch-options";
import { LEVELS } from "../src/levels";
import { emptyInput } from "../src/state";
import type { Game } from "../src/state";
import { tileAt } from "../src/world";

const startGame = (level: number, minutes?: number): Game => {
  const game = createGame(level, minutes);
  update(game, { ...emptyInput(), start: true }, 0);
  game.sounds.length = 0;

  return game;
};

const standAtExit = (game: Game): void => {
  for (const [y, row] of game.level.tiles.entries()) {
    const x = row.indexOf("exit");

    if (x === -1) {
      continue;
    }

    const westOfExit = tileAt(game, x - 1, y) === "floor";
    game.player.x = westOfExit ? x - 0.3 : x + 0.5;
    game.player.y = westOfExit ? y + 0.5 : y - 0.3;
    game.player.angle = westOfExit ? 0 : Math.PI / 2;
  }
};

const searchFor = (clock: string): string => `?${new URLSearchParams({ clock }).toString()}`;

const clocks = oneOf(text(), fromRegex("[0-9]{1,2}:[0-9]{2}", { fullmatch: true }));

describe("leaving a floor", () => {
  it("does nothing else in the frame that uses the exit", () => {
    checkProperty((tc) => {
      const level = tc.draw(integers({ minValue: 0, maxValue: LEVELS.length - 1 }));
      const game = startGame(level);
      standAtExit(game);
      game.player.hasKeycard = true;
      game.elevatorCalled = true;
      game.player.staples = tc.draw(integers({ minValue: 0, maxValue: 200 }));
      game.enemies = game.enemies.slice(0, 1);

      for (const enemy of game.enemies) {
        const distance = tc.draw(floats({ minValue: 0.1, maxValue: 0.7 }));
        enemy.x = game.player.x + Math.cos(game.player.angle) * distance;
        enemy.y = game.player.y + Math.sin(game.player.angle) * distance;
        enemy.health = tc.draw(integers({ minValue: 1, maxValue: 20 }));
      }

      const { health, staples } = game.player;
      const dt = tc.draw(floats({ minValue: 0, maxValue: MAX_FRAME_SECONDS }));
      const input = { ...emptyInput(), dash: tc.draw(booleans()), fire: tc.draw(booleans()) };
      update(game, input, dt);

      const last = level === LEVELS.length - 1;
      expect(game.screen).toBe(last ? "won" : "playing");
      expect(game.levelIndex).toBe(last ? level : level + 1);
      expect(game.sounds.map(({ cue }) => cue)).toEqual(
        last ? ["win"] : ["level", "banner", "phone"],
      );
      expect(game.kills).toBe(0);
      expect(game.player.staples).toBe(staples);
      expect(game.player.health).toBe(health);
    });
  });
});

describe("the clock launch option", () => {
  it("never starts a game that is already lost", () => {
    checkProperty((tc) => {
      const options = parseLaunchOptions(searchFor(tc.draw(clocks)));
      const game = startGame(options.startLevel, options.startMinutes);
      update(game, emptyInput(), MAX_FRAME_SECONDS / 60);
      expect(game.screen).toBe("playing");
      expect(options.startMinutes).toBeGreaterThanOrEqual(CLOCK_START_MINUTES);
    });
  });

  it("accepts every minute from 6:30 PM until the show", () => {
    checkProperty((tc) => {
      const minutes = tc.draw(
        integers({ minValue: CLOCK_START_MINUTES, maxValue: CONCERT_START_MINUTES - 1 }),
      );

      const clock = `${Math.floor(minutes / 60)}:${(minutes % 60).toString().padStart(2, "0")}`;
      expect(parseLaunchOptions(searchFor(clock)).startMinutes).toBe(minutes);
    });
  });

  it("shows the requested time or falls back to 6:30 PM", () => {
    checkProperty((tc) => {
      const hour = tc.draw(integers({ minValue: 0, maxValue: 99 }));

      const minute = tc
        .draw(integers({ minValue: 0, maxValue: 99 }))
        .toString()
        .padStart(2, "0");

      const { startMinutes } = parseLaunchOptions(searchFor(`${hour}:${minute}`));
      const shown = formatClock(startMinutes);
      expect(["6:30 PM", `${hour - 12}:${minute} PM`]).toContain(shown);
    });
  });
});
