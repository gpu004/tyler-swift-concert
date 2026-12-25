import { Database, HealthCheck, Verbosity, stateful, test } from "@hegeldev/hegel";
import type { TestCase } from "@hegeldev/hegel";
import { arrays, integers, sampledFrom } from "@hegeldev/hegel/generators";
import { Result } from "effect";
import { BODY_RADIUS } from "../src/config";
import { formatClock } from "../src/game";
import { canOccupy } from "../src/world";
import { BOT_STYLES } from "./bot";
import type { BotStyle } from "./bot";
import { isCheck } from "./checks";
import type { CheckName } from "./checks";
import { BUTTONS, isBotStyle, parseCommand } from "./commands";
import { FRAME_RATES, LEVEL_NUMBERS } from "./job-result";
import type { Evidence, JobResult } from "./job-result";
import { createPlayer } from "./session";
import type { Player, SessionOptions } from "./session";

const RUN_SECONDS = 400;
const FUZZ_CASES = Number(Bun.env["FUZZ_CASES"] ?? "60");
const FUZZ_STEPS = 12;
const NEAR = 0.26;
const FAR = 0.3;

const TILE_CORNERS = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
] as const;

const SHRINK_SECONDS = 15;

const execute = (player: Player, source: string): void => {
  player.run(Result.getOrThrow(parseCommand(source)));
};

const replayLine = ({ level, fps }: SessionOptions, commands: ReadonlyArray<string>): string =>
  ["bun run play", `"open ${level} ${fps}"`, ...commands.map((command) => `"${command}"`)].join(
    " ",
  );

const playBot = (style: BotStyle, options: SessionOptions): JobResult => {
  const player = createPlayer(options);
  const { session } = player;
  const { game } = session;
  execute(player, `bot ${style} ${RUN_SECONDS * options.fps}`);

  const row = [
    style.padEnd(11),
    String(options.level).padEnd(6),
    String(options.fps).padEnd(4),
    game.screen.padEnd(7),
    formatClock(game.minutes).padEnd(8),
    String(game.player.health).padEnd(7),
    String(game.player.staples).padEnd(8),
    String(game.kills).padEnd(6),
    String(game.launches).padEnd(9),
    (session.frame / options.fps).toFixed(0),
  ].join(" ");

  const isOver = game.screen === "won" || game.screen === "lost";
  const stalled = isOver ? null : replayLine(options, [`bot ${style} ${session.frame}`]);
  const lastFrame = session.frame;
  execute(player, "hold start 1");

  return {
    evidence: [...session.findings.values()].map((finding) => ({
      finding,
      replay: replayLine(
        options,
        finding.frame > lastFrame
          ? [`bot ${style} ${lastFrame - 1}`, "hold start 1"]
          : [`bot ${style} ${finding.frame - 1}`],
      ),
    })),
    row,
    stalled,
  };
};

const buttonSets = arrays(sampledFrom(Object.keys(BUTTONS)), {
  minSize: 1,
  maxSize: 3,
  unique: true,
}).map((buttons) => buttons.join("+"));

const playRandomGames = (
  seed: number,
  onFinding: (evidence: Evidence) => void,
  isDone: () => boolean = () => false,
): void => {
  const testCase = (tc: TestCase): void => {
    const options = {
      level: tc.draw(sampledFrom(LEVEL_NUMBERS)),
      fps: tc.draw(sampledFrom(FRAME_RATES)),
    };

    const player = createPlayer(options);
    const commands: Array<string> = [];

    const act = (command: string): void => {
      if (isDone()) {
        return;
      }

      commands.push(command);
      execute(player, command);

      for (const finding of player.session.findings.values()) {
        onFinding({ finding, replay: replayLine(options, commands) });
      }
    };

    act("hold start 1");

    stateful.run(
      tc,
      {
        rules: {
          hold: {
            weight: 3,
            apply: (step) => {
              const frames = step.draw(integers({ minValue: 1, maxValue: 120 }));
              act(`hold ${step.draw(buttonSets)} ${frames}`);
            },
          },
          bot: (step) => {
            const frames = step.draw(integers({ minValue: 1, maxValue: 600 }));
            act(`bot ${step.draw(sampledFrom(BOT_STYLES))} ${frames}`);
          },
        },
      },
      {},
      { stepCount: FUZZ_STEPS },
    );
  };

  test(testCase, {
    testCases: FUZZ_CASES,
    seed,
    database: Database.disabled,
    verbosity: Verbosity.Quiet,
    suppressHealthCheck: [HealthCheck.TooSlow, HealthCheck.TestCasesTooLarge],
  });
};

const survey = (seed: number): ReadonlyArray<Evidence> => {
  const seen = new Map<string, Evidence>();

  playRandomGames(seed, (evidence) => {
    if (!seen.has(evidence.finding.check)) {
      seen.set(evidence.finding.check, evidence);
    }
  });

  return [...seen.values()];
};

const shrink = (check: CheckName, seed: number): Evidence | null => {
  const deadline = performance.now() + SHRINK_SECONDS * 1000;
  let smallest: Evidence | null = null;

  try {
    playRandomGames(
      seed,
      (evidence) => {
        if (evidence.finding.check === check) {
          smallest = evidence;
          throw new Error(check);
        }
      },
      () => smallest !== null && performance.now() > deadline,
    );
  } catch (error) {
    if (smallest === null) {
      throw error;
    }
  }

  return smallest;
};

const stageCorners = (level: number): ReadonlyArray<Evidence> => {
  const seen = new Map<string, Evidence>();
  const { game: map } = createPlayer({ level, fps: 60 }).session;

  for (const [y, row] of map.level.tiles.entries()) {
    for (const [x, tile] of row.entries()) {
      for (const [sideX, sideY] of tile === "floor" ? [] : TILE_CORNERS) {
        const corner = { x: x + (sideX + 1) / 2, y: y + (sideY + 1) / 2 };
        const player = { x: corner.x + sideX * NEAR, y: corner.y - sideY * FAR };
        const enemy = { x: corner.x - sideX * FAR, y: corner.y + sideY * NEAR };

        const isRoom =
          canOccupy(map, player.x, player.y, BODY_RADIUS) &&
          canOccupy(map, enemy.x, enemy.y, BODY_RADIUS);

        for (const attack of isRoom ? ["melee", "keyboard"] : []) {
          const places = [player.x, player.y, enemy.x, enemy.y].map((value) => value.toFixed(2));
          const commands = ["hold start 1", `stage ${attack} ${places.join(" ")}`];
          const options = { level, fps: 60 };
          const run = createPlayer(options);

          for (const command of commands) {
            execute(run, command);
          }

          for (const finding of run.session.findings.values()) {
            if (!seen.has(finding.check)) {
              seen.set(finding.check, { finding, replay: replayLine(options, commands) });
            }
          }
        }
      }
    }
  }

  return [...seen.values()];
};

const [kind = "", name = "", first = "1", second = "60"] = Bun.argv.slice(2);

const runJob = (): JobResult => {
  if (kind === "bot" && isBotStyle(name)) {
    return playBot(name, { level: Number(first), fps: Number(second) });
  }

  if (kind === "survey") {
    return { evidence: survey(Number(name)), row: null, stalled: null };
  }

  if (kind === "corners") {
    return { evidence: stageCorners(Number(name)), row: null, stalled: null };
  }

  if (kind === "shrink" && isCheck(name)) {
    const found = shrink(name, Number(first));

    return { evidence: found === null ? [] : [found], row: null, stalled: null };
  }

  throw new Error(`Unknown job ${kind} ${name}`);
};

await Bun.write(Bun.stdout, JSON.stringify(runJob()));
