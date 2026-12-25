import cloudflare from "@cloudflare/oxlint-config";
import { defineConfig } from "oxlint";

export default defineConfig({
  extends: [cloudflare],
  ignorePatterns: [
    ...cloudflare.ignorePatterns,
    ".agent/**",
    ".agents/**",
    ".claude/**",
    ".codex/**",
    ".continue/**",
    ".cursor/**",
    ".gemini/**",
    ".opencode/**",
    ".pi/**",
    ".roo/**",
    ".windsurf/**",
    "dist/**",
  ],
  options: { ...cloudflare.options, denyWarnings: true },
  plugins: ["typescript", "unicorn", "oxc", "import"],
  jsPlugins: [
    {
      name: "project",
      specifier: "./tools/oxlint/project/index.ts",
    },
  ],
  categories: {
    correctness: "error",
    suspicious: "error",
    perf: "error",
  },
  rules: {
    "project/no-comments": "error",
    "import/no-nodejs-modules": "error",
    "eslint/no-console": "error",
    "eslint/eqeqeq": "error",
    "eslint/no-var": "error",
    "eslint/prefer-const": "error",
    "typescript/no-explicit-any": "error",
    "typescript/no-non-null-assertion": "error",
    "oxc/no-accumulating-spread": "error",
    "vitest/no-standalone-expect": ["error", { additionalTestBlockFunctions: ["it.effect"] }],
  },
  env: {
    browser: true,
    builtin: true,
  },
});
