import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const collectFiles = (directory) => readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
  const path = join(directory, entry.name);
  if (entry.isDirectory()) return collectFiles(path);
  return /\.(jsx?|tsx?)$/.test(entry.name) ? [path] : [];
});

const ROOT = resolve(__dirname, "..");
const FILES = collectFiles(resolve(ROOT, "src/components/hq-agency-catalog"))
  .map((path) => path.replace(`${ROOT}\\`, "").replaceAll("\\", "/"));

const PROHIBITED_PATTERNS = [
  /\b(?:text|bg|border|ring|divide|placeholder|decoration|from|via|to)-(?:slate|gray|zinc|neutral|teal|emerald|green|amber|yellow|red|rose|sky|blue|indigo|violet|purple)-\d/,
  /\bbg-white\b/,
  /\bbg-black\b/,
  /dark:/,
  /backdrop-blur/,
  /bg-gradient-/,
  /transition-all/,
  /#[0-9a-fA-F]{3,8}\b/,
];

describe("HQ agency catalog surface tokens (mst-assignment-periods F2)", () => {
  for (const file of FILES) {
    describe(file, () => {
      const source = readFileSync(resolve(__dirname, "..", file), "utf8");
      for (const pattern of PROHIBITED_PATTERNS) {
        it(`không chứa anti-pattern ${pattern.source}`, () => {
          expect(source).not.toMatch(pattern);
        });
      }
    });
  }
});
