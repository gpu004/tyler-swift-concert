import { Database, HealthCheck, testAsync } from "@hegeldev/hegel";
import { arrays, booleans, fromRegex, integers, sampledFrom } from "@hegeldev/hegel/generators";
import { Schema } from "effect";
import { createGame, emptyInput, formatClock, update } from "../src/game";
import type { Game, Input } from "../src/game";
import { exitCell } from "./bot";
import { LEVEL_NUMBERS } from "./job-result";

const FRAMES_PER_ACTION = 15;
const FRAME_SECONDS = 0.016666666666666666;
const GAMES = 60;

const State = Schema.Struct({
  screen: Schema.String,
  floor: Schema.Number,
  clock: Schema.String,
  health: Schema.Number,
  staples: Schema.Number,
  kills: Schema.Number,
});

type State = typeof State.Type;

const decodeMessage = Schema.decodeUnknownSync(
  Schema.fromJsonString(Schema.Struct({ type: Schema.String, state: Schema.optional(State) })),
);

const KEYS = new Map<string, Partial<Input>>([
  ["w", { forward: 1 }],
  ["s", { forward: -1 }],
  ["a", { strafe: -1 }],
  ["d", { strafe: 1 }],
  ["l", { turn: -1 }],
  ["r", { turn: 1 }],
  ["u", { run: true }],
  ["f", { fire: true }],
  ["e", { use: true }],
  ["n", { start: true }],
  ["p", { pause: true }],
]);

const hold = (game: Game, action: string): void => {
  const input = emptyInput();

  for (const key of action) {
    Object.assign(input, KEYS.get(key));
  }

  const { screen, levelIndex } = game;

  for (let frame = 0; frame < FRAMES_PER_ACTION; frame += 1) {
    const isFirst = frame === 0;

    update(
      game,
      isFirst ? input : { ...input, use: false, start: false, pause: false },
      FRAME_SECONDS,
    );

    game.sounds.length = 0;

    if (game.screen !== screen || game.levelIndex !== levelIndex) {
      return;
    }
  }
};

const describe = (game: Game): State => ({
  screen: game.screen,
  floor: game.levelIndex,
  clock: formatClock(game.minutes),
  health: game.player.health,
  staples: game.player.staples,
  kills: game.kills,
});

const startAtExit = (level: number): Game => {
  const game = createGame(level - 1);
  update(game, { ...emptyInput(), start: true }, 0);
  const exit = exitCell(game);
  const isWest = game.level.tiles[exit.y]?.[exit.x - 1] === "floor";
  game.player.hasKeycard = true;
  game.player.x = exit.x + (isWest ? -0.5 : 0.5);
  game.player.y = exit.y + (isWest ? 0.5 : -0.5);
  game.player.angle = isWest ? 0 : Math.PI / 2;

  return game;
};

const clockMinutes = (clock: string): number => {
  const [hours = "", minutes = ""] = clock.replace(" PM", "").split(":");

  return Number(hours) * 60 + Number(minutes);
};

const isSameState = (left: State, right: State | undefined): boolean =>
  right !== undefined &&
  Math.abs(clockMinutes(left.clock) - clockMinutes(right.clock)) <= 1 &&
  Bun.deepEquals({ ...left, clock: "" }, { ...right, clock: "" });

const driver = Bun.argv.slice(2);

const replay = async (
  args: ReadonlyArray<string>,
  actions: ReadonlyArray<string>,
): Promise<ReadonlyArray<State>> => {
  const messages = actions.map((action) => JSON.stringify({ type: "act", action }));

  const child = Bun.spawn([...driver, ...args], {
    stdin: new Blob([[...messages, '{"type":"terminate"}', ""].join("\n")]),
    stdout: "pipe",
    stderr: "inherit",
  });

  const lines = (await new Response(child.stdout).text()).trim().split("\n");

  return lines.flatMap((line) => {
    const { state } = decodeMessage(line);

    return state === undefined ? [] : [state];
  });
};

await testAsync(
  async (tc) => {
    const level = tc.draw(sampledFrom(LEVEL_NUMBERS), "level");
    const isAtExit = tc.draw(booleans(), "isAtExit");
    const walk = fromRegex("[wasdlruf]{0,3}|w[lruf]{0,2}|ef?|n", { fullmatch: true });
    const length = tc.draw(integers({ minValue: 1, maxValue: 120 }), "length");
    const drawn = tc.draw(arrays(walk, { minSize: length, maxSize: length }), "actions");
    const actions = isAtExit ? drawn : ["n", ...drawn];
    const game = isAtExit ? startAtExit(level) : createGame(0);
    const expected = [describe(game)];

    for (const action of actions) {
      hold(game, action);
      expected.push(describe(game));
    }

    const actual = await replay(isAtExit ? ["--exit-of-floor", String(level)] : [], actions);

    for (const [index, state] of expected.entries()) {
      if (!isSameState(state, actual[index])) {
        throw new Error(
          `after ${index} actions, typescript has ${JSON.stringify(state)} and ${driver[0] ?? "the driver"} has ${JSON.stringify(actual[index])}`,
        );
      }
    }
  },
  {
    testCases: GAMES,
    database: Database.disabled,
    suppressHealthCheck: [HealthCheck.TooSlow, HealthCheck.TestCasesTooLarge],
  },
);

await Bun.write(Bun.stdout, `${GAMES} random games match ${driver.join(" ")}\n`);
