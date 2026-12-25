import { describe, expect, it } from "vitest";
import cppLevels from "../../cpp/src/levels.cpp?raw";
import design from "../../DESIGN.md?raw";
import packageJson from "../package.json?raw";
import { LEVEL_SOURCES } from "../src/levels";

const ALLOWED_RUNTIME_DEPENDENCIES = new Set(["effect"]);

const designLevels = [...design.matchAll(/^### Level \d+: (.+)\n+```text\n([^`]+)\n```/gm)].map(
  ([, name = "", rows = ""]) => ({ name, rows: rows.split("\n") }),
);

describe("level parity", () => {
  it("finds the maps in DESIGN.md", () => {
    expect(designLevels, "DESIGN.md needs '### Level N: name' and a text block").toHaveLength(5);
  });

  it("matches DESIGN.md in typescript/src/levels.ts", () => {
    expect(
      LEVEL_SOURCES.map(({ name, rows }) => ({ name, rows })),
      "Copy the level names and maps from DESIGN.md into typescript/src/levels.ts",
    ).toEqual(designLevels);
  });

  it("matches DESIGN.md in cpp/src/levels.cpp", () => {
    const [, definitions = ""] = /kLevels\{([\s\S]+?)\};/.exec(cppLevels) ?? [];
    const exitNames = new Set(LEVEL_SOURCES.map(({ exitName }) => exitName));

    const strings = [...definitions.matchAll(/"([^"]*)"/g)].flatMap(([, text = ""]) =>
      exitNames.has(text) ? [] : [text],
    );

    expect(
      strings,
      "Copy the level names and maps from DESIGN.md into kLevels in cpp/src/levels.cpp",
    ).toEqual(designLevels.flatMap(({ name, rows }) => [name].concat(rows)));
  });
});

describe("repository rules", () => {
  it("has no image files", () => {
    const images = import.meta.glob([
      "../**/*.{png,jpg,jpeg,gif,webp,avif,svg,bmp,ico}",
      "!../node_modules/**",
      "!../dist/**",
    ]);

    expect(Object.keys(images), "Draw images in code, as src/assets.ts does").toEqual([]);
  });

  it("has no unapproved runtime dependencies", () => {
    const unapproved = Object.keys(JSON.parse(packageJson).dependencies ?? {}).filter(
      (name) => !ALLOWED_RUNTIME_DEPENDENCIES.has(name),
    );

    expect(unapproved, "Use browser APIs, or move build tools to devDependencies").toEqual([]);
  });

  it("has no lint suppressions", () => {
    const sources = import.meta.glob<string>(
      ["../{src,test}/**/*.ts", "../*.ts", "../tools/oxlint/project/**/*.ts"],
      { eager: true, import: "default", query: "?raw" },
    );

    const suppressed = Object.keys(sources).filter((path) =>
      /(?:ox|es)lint-disable/.test(sources[path] ?? ""),
    );

    expect(suppressed, "Fix the code instead of disabling the lint rule").toEqual([]);
  });
});
