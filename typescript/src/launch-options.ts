import { Context, Layer } from "effect";
import { CLOCK_START_MINUTES, CONCERT_START_MINUTES } from "./config";
import { LEVELS } from "./levels";

export interface Interface {
  readonly startLevel: number;
  readonly startMinutes: number;
}

export class LaunchOptions extends Context.Service<LaunchOptions, Interface>()(
  "LaunchOptions.Service",
) {}

const startLevelFrom = (params: URLSearchParams): number => {
  const level = Number.parseInt(params.get("level") ?? "1", 10);

  return Number.isInteger(level) ? Math.min(LEVELS.length, Math.max(1, level)) - 1 : 0;
};

const startMinutesFrom = (params: URLSearchParams): number => {
  const match = /^(\d{1,2}):([0-5]\d)$/u.exec(params.get("clock") ?? "");

  if (match === null) {
    return CLOCK_START_MINUTES;
  }

  const minutes = Number.parseInt(match[1] ?? "", 10) * 60 + Number.parseInt(match[2] ?? "", 10);

  return minutes >= CLOCK_START_MINUTES && minutes < CONCERT_START_MINUTES
    ? minutes
    : CLOCK_START_MINUTES;
};

export const parseLaunchOptions = (search: string): Interface => {
  const params = new URLSearchParams(search);

  return { startLevel: startLevelFrom(params), startMinutes: startMinutesFrom(params) };
};

export const launchOptionsLayer = Layer.sync(LaunchOptions, () =>
  LaunchOptions.of(parseLaunchOptions(window.location.search)),
);
