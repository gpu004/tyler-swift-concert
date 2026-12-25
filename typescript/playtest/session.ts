import { MAX_FRAME_SECONDS } from "../src/config";
import { createGame, update } from "../src/game";
import type { Game } from "../src/state";
import { createWatcher } from "./checks";
import type { CheckName, Finding } from "./checks";
import { nextInput } from "./commands";
import type { Command } from "./commands";

export interface FoundAt extends Finding {
  readonly frame: number;
}

export interface Session {
  readonly game: Game;
  readonly fps: number;
  readonly findings: Map<CheckName, FoundAt>;
  frame: number;
}

export interface SessionOptions {
  readonly level: number;
  readonly fps: number;
}

export const BOOT: Command = { kind: "hold", buttons: [], frames: 1 };

export const frameTime = (frame: number, fps: number): number => (frame * 1000) / fps;

export const frameSeconds = (frame: number, fps: number): number =>
  Math.min(MAX_FRAME_SECONDS, (frameTime(frame, fps) - frameTime(frame - 1, fps)) / 1000);

export const recordFindings = (
  findings: Map<CheckName, FoundAt>,
  found: ReadonlyArray<Finding>,
  frame: number,
): void => {
  for (const finding of found) {
    if (!findings.has(finding.check)) {
      findings.set(finding.check, { ...finding, frame });
    }
  }
};

export interface Player {
  readonly session: Session;
  readonly run: (command: Command) => void;
}

export const createPlayer = ({ level, fps }: SessionOptions): Player => {
  const watch = createWatcher();
  const session: Session = { game: createGame(level - 1), fps, findings: new Map(), frame: 0 };
  const { game } = session;

  const run = (command: Command): void => {
    for (let elapsed = 0; ; elapsed += 1) {
      const dt = frameSeconds(session.frame + 1, fps);
      const input = nextInput(command, game, elapsed, dt);

      if (input === null) {
        return;
      }

      session.frame += 1;
      update(game, input, dt);
      game.sounds.length = 0;
      recordFindings(session.findings, watch(game, dt), session.frame);
    }
  };

  run(BOOT);

  return { session, run };
};
