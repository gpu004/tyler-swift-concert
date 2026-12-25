import { Effect } from "effect";
import { BOT_STYLES } from "./bot";
import type { BotStyle } from "./bot";
import { isFrontRow, playCampaign } from "./campaign";
import type { Campaign, SkillName } from "./campaign";

const RUNS = Number(Bun.env["RUNS"] ?? "12");
const RETRIES = 6;

const SKILL_NAMES: ReadonlyArray<SkillName> = ["novice", "regular", "expert"];

const mean = (values: ReadonlyArray<number>): string =>
  values.length === 0
    ? "-"
    : (values.reduce((total, value) => total + value, 0) / values.length).toFixed(1);

const share = (count: number, total: number): string => `${Math.round((count / total) * 100)}%`;

const commonLoss = (campaigns: ReadonlyArray<Campaign>): string => {
  const counts = new Map<string, number>();

  for (const { firstLoss } of campaigns) {
    if (firstLoss !== "") {
      counts.set(firstLoss, (counts.get(firstLoss) ?? 0) + 1);
    }
  }

  const [most] = [...counts].toSorted(([, left], [, right]) => right - left);

  return most === undefined ? "never lost" : `${most[0]} (${most[1]})`;
};

const summarise = (style: BotStyle, skill: SkillName): string => {
  const campaigns = Array.from({ length: RUNS }, (_, seed) =>
    playCampaign(style, skill, seed + 1, RETRIES),
  );

  const wins = campaigns.filter(({ won }) => won);
  const clean = wins.filter(({ retries }) => retries === 0);

  return [
    style.padEnd(11),
    skill.padEnd(8),
    share(clean.length, RUNS).padEnd(10),
    share(wins.length, RUNS).padEnd(8),
    share(campaigns.filter(isFrontRow).length, RUNS).padEnd(10),
    mean(clean.map(({ spare }) => spare)).padEnd(6),
    mean(wins.map(({ seconds }) => seconds)).padEnd(8),
    mean(campaigns.map(({ kills }) => kills)).padEnd(6),
    mean(campaigns.map(({ launches }) => launches)).padEnd(9),
    mean(campaigns.map(({ longestBowl }) => longestBowl)).padEnd(5),
    commonLoss(campaigns),
  ].join(" ");
};

const [wantedStyle, wantedSkill] = Bun.argv.slice(2);
const style = BOT_STYLES.find((name) => name === wantedStyle);
const skill = SKILL_NAMES.find((name) => name === wantedSkill);

const report = (line: string): Promise<number> => Bun.write(Bun.stdout, `${line}\n`);

if (style !== undefined && skill !== undefined) {
  await report(summarise(style, skill));
} else {
  const styles =
    style === undefined ? BOT_STYLES.filter((name) => name !== "gatecrasher") : [style];

  const jobs = styles.flatMap((name) => SKILL_NAMES.map((level) => [name, level]));

  const rows = await Effect.runPromise(
    Effect.forEach(
      jobs,
      (job) =>
        Effect.promise(() => {
          const child = Bun.spawn(["bun", import.meta.path, ...job], { stdout: "pipe" });

          return new Response(child.stdout).text();
        }),
      { concurrency: Math.max(1, Math.floor(navigator.hardwareConcurrency / 2)) },
    ),
  );

  await report(
    "style       skill    first-try  retried  front-row  spare  seconds  KOs    launches  bowl  first loss",
  );

  await report(rows.join("").trimEnd());
}
