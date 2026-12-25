import { Schema } from "effect";
import { LEVELS } from "../src/levels";
import { CHECKS } from "./checks";

export const FRAME_RATES = [20, 60, 144] as const;

export const LEVEL_NUMBERS = LEVELS.map((_, index) => index + 1);

const Evidence = Schema.Struct({
  finding: Schema.Struct({
    check: Schema.Literals(Object.keys(CHECKS)),
    detail: Schema.String,
    level: Schema.Number,
    clock: Schema.String,
    frame: Schema.Number,
  }),
  replay: Schema.String,
});

export type Evidence = typeof Evidence.Type;

export const JobResult = Schema.Struct({
  evidence: Schema.Array(Evidence),
  row: Schema.NullOr(Schema.String),
  stalled: Schema.NullOr(Schema.String),
});

export type JobResult = typeof JobResult.Type;
