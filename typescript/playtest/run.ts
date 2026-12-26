import { Effect, Schema } from "effect";
import { BOT_STYLES } from "./bot";
import { CHECKS } from "./checks";
import { FRAME_RATES, JobResult, LEVEL_NUMBERS } from "./job-result";
import type { Evidence } from "./job-result";

const JOB_FILE = `${import.meta.dir}/job.ts`;
const SEEDS = [1, 2, 3, 4] as const;
const output = Bun.stdout.writer();
const decodeResult = Schema.decodeUnknownSync(Schema.fromJsonString(JobResult));

const print = (line: string): void => {
  void output.write(`${line}
`);
};

const runJob = (job: ReadonlyArray<string>): Effect.Effect<JobResult> =>
  Effect.promise(async () => {
    const child = Bun.spawn(["bun", JOB_FILE, ...job], { stdout: "pipe", stderr: "pipe" });

    const [result, problem, exitCode] = await Promise.all([
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
      child.exited,
    ]);

    if (exitCode !== 0) {
      throw new Error(`${job.join(" ")} crashed: ${problem}`);
    }

    return decodeResult(result);
  });

const botJobs = BOT_STYLES.flatMap((style) =>
  LEVEL_NUMBERS.flatMap((level) =>
    FRAME_RATES.map((fps) => ["bot", style, String(level), String(fps)]),
  ),
);

const surveyJobs = SEEDS.map((seed) => ["survey", String(seed)]);

const runJobs = (jobs: ReadonlyArray<ReadonlyArray<string>>): Promise<ReadonlyArray<JobResult>> =>
  Effect.runPromise(
    Effect.forEach(jobs, runJob, {
      concurrency: Math.max(1, Math.floor(navigator.hardwareConcurrency / 2)),
    }),
  );

const cornerJobs = LEVEL_NUMBERS.map((level) => ["corners", String(level)]);
const results = await runJobs([...surveyJobs, ...cornerJobs, ...botJobs]);
const surveyed = results.slice(0, surveyJobs.length);
const played = results.slice(surveyJobs.length + cornerJobs.length);
const cornered = results.slice(surveyJobs.length, surveyJobs.length + cornerJobs.length);

const shrinkJobs = Object.keys(CHECKS).flatMap((check) => {
  const seedIndex = surveyed.findIndex(({ evidence }) =>
    evidence.some(({ finding }) => finding.check === check),
  );

  return seedIndex === -1 ? [] : [["shrink", check, String(SEEDS[seedIndex])]];
});

const shrunk = await runJobs(shrinkJobs);

print("bot         level  fps  result  clock    health  staples  kills  launches  seconds");

for (const { row } of played) {
  print(row ?? "");
}

print("");

const find = (from: ReadonlyArray<JobResult>, check: string): ReadonlyArray<Evidence> =>
  from.flatMap(({ evidence }) => evidence.filter(({ finding }) => finding.check === check));

let failures = 0;

for (const [check, rule] of Object.entries(CHECKS)) {
  const inBotRuns = find(played, check);
  const [found] = [...find(shrunk, check), ...find(cornered, check), ...inBotRuns];

  if (found === undefined) {
    print(`ok    ${check}`);
    continue;
  }

  const { finding, replay } = found;
  failures += 1;
  print(`FAIL  ${check}: ${rule}`);
  print(`      seen in ${inBotRuns.length} of ${played.length} bot runs`);
  print(
    `      level ${finding.level}, ${finding.clock}, frame ${finding.frame}: ${finding.detail}`,
  );
  print(`      ${replay}`);
}

for (const { stalled } of played) {
  if (stalled !== null) {
    failures += 1;
    print(`FAIL  the bot never finished: ${stalled}`);
  }
}

await output.end();
process.exitCode = failures > 0 ? 1 : 0;
