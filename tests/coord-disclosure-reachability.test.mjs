// Reachability contract for the manual coordinate entry (Codex 4657368070).
//
// The defect this pins: `#coordDetails` shipped with an inline
// `display: none` while both reveal paths only set `.open`. A `display: none`
// element is out of the layout and out of the accessibility tree, so the
// disclosure that holds `#latInput` / `#lonInput` was unreachable for every
// visitor — including keyboard and screen-reader users — and the property the
// code set could never show it.
//
// The contract, in four parts:
//   1. markup does not hide the block (no inline display:none / visibility /
//      hidden attribute) — the disclosure's collapsed state is `open`;
//   2. it starts collapsed, so the resting UI and the collapse behaviour are
//      unchanged;
//   3. nothing in the stylesheet hides it either, so the `.open` property the
//      code sets is actually sufficient;
//   4. every writer reveals it through `.open` and no writer sets a second,
//      competing hidden state (`.style.display`, `.hidden`).
//
// Part 1 fails on the pre-fix tree and passes after the cure; parts 2-4 keep a
// third competing mechanism from creeping back.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const HTML = readFileSync(path.join(ROOT, "index.html"), "utf8");
const CSS = readFileSync(path.join(ROOT, "assets/site.css"), "utf8");
const ID = 'id="coordDetails"';

function bounds() {
  const at = HTML.indexOf(ID);
  assert.notEqual(at, -1, "index.html must contain #coordDetails");
  const openStart = HTML.lastIndexOf("<details", at);
  assert.notEqual(openStart, -1, "#coordDetails must be a native <details>");
  const tagEnd = HTML.indexOf(">", at);
  const closeEnd = HTML.indexOf("</details>", tagEnd);
  assert.ok(tagEnd > at && closeEnd > tagEnd, "#coordDetails must close");
  return {
    openTag: HTML.slice(openStart, tagEnd + 1),
    inner: HTML.slice(tagEnd + 1, closeEnd),
  };
}

test("the coordinate disclosure is not hidden by its own markup", () => {
  const { openTag } = bounds();
  assert.doesNotMatch(
    openTag,
    /display\s*:\s*none/i,
    "an inline display:none makes the reveal paths' .open inert",
  );
  assert.doesNotMatch(openTag, /visibility\s*:\s*hidden/i);
  assert.doesNotMatch(openTag, /(^|\s)hidden(\s|>)/i);
  assert.doesNotMatch(openTag, /\.hidden\b/i);
});

test("the coordinate disclosure rests collapsed and holds the manual inputs", () => {
  const { openTag, inner } = bounds();
  // Native <details> without `open` renders collapsed: the resting UI keeps
  // one summary line and nothing else, so the cure does not force it open.
  assert.doesNotMatch(openTag, /(^|\s)open(\s|=|>)/i, "must not ship open");
  assert.match(
    inner,
    /<summary\b/,
    "the block needs its keyboard-focusable summary",
  );
  assert.match(inner, /id="latInput"/);
  assert.match(inner, /id="lonInput"/);
  assert.match(inner, /for="latInput"/, "the latitude input needs its label");
  assert.match(inner, /for="lonInput"/, "the longitude input needs its label");
});

test("no stylesheet rule hides the coordinate disclosure", () => {
  // A rule that hides the block would defeat `.open` exactly as the inline
  // style did, so the stylesheet is held to the same standard.
  for (const rule of CSS.match(/#coordDetails[^{]*\{[^}]*\}/gi) || []) {
    assert.doesNotMatch(rule, /display\s*:\s*none/i, rule);
    assert.doesNotMatch(rule, /visibility\s*:\s*hidden/i, rule);
  }
});

function sourceFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...sourceFiles(full));
    else if (/\.(js|mjs)$/.test(entry)) out.push(full);
  }
  return out;
}

test("every reveal sets .open and no writer sets a second hidden state", () => {
  const files = [
    ...sourceFiles(path.join(ROOT, "assets/js")),
    ...sourceFiles(path.join(ROOT, "scripts")),
  ];
  let writers = 0;
  for (const file of files) {
    const lines = readFileSync(file, "utf8").split(/\r?\n/);
    lines.forEach((line, i) => {
      if (!line.includes("coordDetails")) return;
      writers += 1;
      const rel = path.relative(ROOT, file);
      assert.match(
        line,
        /\.open\s*=\s*true/,
        `${rel}:${i + 1} must reveal through .open, the property the markup leaves in charge`,
      );
      assert.doesNotMatch(
        line,
        /style\.display|classList\.(add|remove)|\.hidden\s*=/,
        `${rel}:${i + 1} must not add a competing hidden-state writer`,
      );
    });
  }
  // The share restore and the geolocate path both reveal it; if this drops to
  // one, a path lost its reveal.
  assert.ok(
    writers >= 2,
    `expected at least two reveal paths, found ${writers}`,
  );
});
