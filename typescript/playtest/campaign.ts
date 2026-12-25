import { FRONT_ROW_MINUTES, MAX_FRAME_SECONDS } from "../src/config";
import { createGame, minutesLeft, update } from "../src/game";
import { decide, STEADY } from "./bot";
import type { BotStyle, Skill } from "./bot";

export const SKILLS = {
  novice: { look: 3.5, wobble: 0.35, reaction: 0.45 },
  regular: { look: 6, wobble: 0.16, reaction: 0.2 },
  expert: { look: STEADY.look, wobble: 0.04, reaction: 0.03 },
} as const satisfies Record<string, Omit<Skill, "seed">>;

export type SkillName = keyof typeof SKILLS;

export interface Campaign {
  readonly won: boolean;
  readonly retries: number;
  readonly floor: number;
  readonly firstLoss: string;
  readonly spare: number;
  readonly seconds: number;
  readonly kills: number;
  readonly launches: number;
  readonly longestBowl: number;
  readonly floorSeconds: ReadonlyArray<number>;
}

const FRAME = 1 / 60;
const LONGEST_SECONDS = 900;

export const isFrontRow = (campaign: Campaign): boolean =>
  campaign.won && campaign.retries === 0 && campaign.spare >= FRONT_ROW_MINUTES;

export const playCampaign = (
  style: BotStyle,
  skillName: SkillName,
  seed: number,
  mostRetries: number,
): Campaign => {
  const game = createGame();
  const skill = { ...SKILLS[skillName], seed };
  const floorSeconds: Array<number> = [];
  let retries = 0;
  let firstLoss = "";
  let seconds = 0;
  let entered = 0;
  game.seed = seed;

  while (seconds < LONGEST_SECONDS && game.screen !== "won") {
    const floor = game.levelIndex;
    update(game, decide(game, style, FRAME, skill), Math.min(FRAME, MAX_FRAME_SECONDS));
    game.sounds.length = 0;
    seconds += FRAME;

    if (game.levelIndex !== floor) {
      floorSeconds.push(seconds - entered);
      entered = seconds;
    }

    if (game.screen === "lost") {
      firstLoss = firstLoss === "" ? `${floor + 1} ${game.lossReason}` : firstLoss;

      if (retries >= mostRetries) {
        break;
      }

      retries += 1;
    }
  }

  return {
    won: game.screen === "won",
    retries,
    floor: game.levelIndex + 1,
    firstLoss,
    spare: minutesLeft(game),
    seconds,
    kills: game.kills,
    launches: game.launches,
    longestBowl: game.longestBowl,
    floorSeconds,
  };
};
