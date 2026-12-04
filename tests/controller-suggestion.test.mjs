// Pin for Codex finding 4679132270 (PR #473, P1): the BOM controller suggestion
// must split on the required current, not on `suggestionAmps`, which is capped at
// the largest standard controller size (100 A) and would otherwise collapse a
// multi-tracker array into one undersized controller.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const UI = readFileSync(join(ROOT, "assets/js/sizing/ui.js"), "utf8");

test("controller suggestion splits on ampsRequired, not the capped suggestionAmps", () => {
  assert.match(UI, /const ampsRequired = controller\?\.ampsRequired \?\? 0;/);
  assert.match(
    UI,
    /t\("dControllerOne", \{ amps: controller\?\.suggestionAmps \?\? ampsRequired \}\)/,
  );
  assert.match(
    UI,
    /t\("dControllerSplit", \{ n: Math\.ceil\(ampsRequired \/ 100\) \}\)/,
  );
  assert.doesNotMatch(
    UI,
    /const amps = controller\?\.suggestionAmps \?\? controller\?\.ampsRequired \?\? 0;/,
  );
});
