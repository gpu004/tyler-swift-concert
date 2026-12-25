import { describe, expect, it } from "vitest";
import cppGame from "../../cpp/src/game.cpp?raw";
import design from "../../DESIGN.md?raw";
import packageJson from "../package.json?raw";
import { LEVEL_SOURCES } from "../src/levels";

const ALLOWED_RUNTIME_DEPENDENCIES = new Set(["effect"]);
const ANTI_SLOP_SHA256 = "7e7bd7800fbe6fa4dc93ba72f29d66fa2000ac139280ec5213e8d65e5cbb8d41";

const sha256 = async (text: string): Promise<string> => {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));

  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
};

const designLevels = [...design.matchAll(/^### Level \d+: (.+)\n+```text\n([^`]+)\n```/gm)].map(
  ([, name = "", rows = ""]) => ({ name, rows: rows.split("\n") }),
);

describe("level parity", () => {
  it("finds the maps in DESIGN.md", () => {
    expect(designLevels, "DESIGN.md needs '### Level N: name' and a text block").toHaveLength(3);
  });

  it("matches DESIGN.md in typescript/src/levels.ts", () => {
    expect(
      LEVEL_SOURCES.map(({ name, rows }) => ({ name, rows })),
      "Copy the level names and maps from DESIGN.md into typescript/src/levels.ts",
    ).toEqual(designLevels);
  });

  it("matches DESIGN.md in cpp/src/game.cpp", () => {
    const [, definitions = ""] = /kLevels\{([\s\S]+?)\};/.exec(cppGame) ?? [];
    const strings = [...definitions.matchAll(/"([^"]*)"/g)].map(([, text]) => text);

    expect(
      strings,
      "Copy the level names and maps from DESIGN.md into kLevels in cpp/src/game.cpp",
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

  it("keeps the vendored anti-slop rules unedited", async () => {
    const files = import.meta.glob<string>(
      ["../tools/oxlint/anti-slop/**/*", "!../tools/oxlint/anti-slop/UPSTREAM.md"],
      { eager: true, import: "default", query: "?raw" },
    );

    const contents = Object.keys(files)
      .toSorted()
      .map((path) => `${path}\n${files[path]}`)
      .join("\n");

    expect(
      await sha256(contents),
      "Revert edits to tools/oxlint/anti-slop. After re-vendoring from upstream, update UPSTREAM.md and ANTI_SLOP_SHA256",
    ).toBe(ANTI_SLOP_SHA256);
  });
});
