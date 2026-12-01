// Champion Audit #358 - the sanity badge's decision surface.
//
// The audit cannot measure the two error rates offline (the model is remote),
// and says so. What it does measure - the surface - is pinned here, so a
// threshold edit that silently widens the silent band or lets a verdict grant a
// pass fails a test instead of shipping.
//
// Run: node --test tests/champion-audit-sanityBadge.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { SANITY_THRESHOLDS } from "../assets/js/sizing/validate.js";
import {
  BROKEN_CORPUS_FLOOR,
  BROKEN_MUTATIONS,
  SOUND_CORPUS_FLOOR,
  brokenCorpus,
  corpusSpace,
  decisionSurface,
} from "../scripts/champion-audit-sanityBadge.mjs";

test("#358: the shipped thresholds are the ones the surface describes", () => {
  assert.deepEqual(SANITY_THRESHOLDS, {
    flagPlausibleMax: 0.3,
    flagRedFlagMin: 1.5,
    flagImpossibleConfidence: 0.6,
    passPlausibleMin: 0.6,
    passRedFlagMax: 1.0,
  });
});

test("#358: every boundary sits where the shipped comparison puts it", () => {
  const s = decisionSurface();
  for (const [name, ok] of Object.entries(s.boundaries)) {
    assert.equal(ok, true, name);
  }
});

test("#358: the badge is silent on 30% of the plausible axis by construction", () => {
  const s = decisionSurface();
  assert.equal(s.plausibleAxis.silentWidth, 0.3);
  assert.equal(s.plausibleAxis.silentShareOfAxis, 0.3);
  // Only p >= 0.6 can ever pass: 41 of 101 sampled p values, so 60 of them are
  // excluded from a pass no matter how clean the rest of the answer is.
  assert.equal(s.plausibleAxis.pValuesEverPassing, 41);
  assert.equal(s.plausibleAxis.pValuesEverSilent, 70);
  // A pass is representable on only 14.4% of the (p, r) surface.
  assert.equal(s.plausibleAxis.passPossibleShare, 0.144);
});

test("#358: a flag can never be rescued, and a verdict can never grant a pass", () => {
  const s = decisionSurface();
  assert.equal(s.asymmetry.anyFlagWins, true);
  assert.equal(s.asymmetry.impossibleNeverPasses, true);
  // Nothing to judge means no badge at all, not a silent pass.
  assert.equal(s.asymmetry.missingPlausibleIsNull, true);
  assert.equal(s.asymmetry.unavailableIsNull, true);
});

test("#358: the corpus fixture is built from real states and documented mutations", () => {
  assert.equal(BROKEN_MUTATIONS.length, 5);
  const sound = [
    {
      label: "sound",
      city: "Test",
      mode: "gridtie",
      dailyKwh: 15,
      state: {
        battKwh: 10,
        pvKw: 4,
        paybackYearsLo: 5,
        paybackYearsHi: 9,
        cutPct: 80,
      },
    },
  ];
  const broken = brokenCorpus(sound);
  // Five mutations, one of which (coverage-saturated) also zeroes the bank; the
  // cutPct mutation must appear at least once.
  assert.ok(broken.length >= 4);
  assert.ok(
    broken.every((b) => b.label === "broken" && b.breaks && b.mutation),
  );
  const quartered = broken.find((b) => b.mutation === "bank-quartered");
  assert.equal(quartered.state.battKwh, 2.5);
  // A mutation that changes nothing is dropped rather than inflating the count.
  const noop = brokenCorpus([
    {
      label: "sound",
      city: "T",
      mode: "gridtie",
      dailyKwh: 15,
      state: { battKwh: 0 },
    },
  ]);
  assert.equal(
    noop.filter((b) => ["bank-quartered", "bank-tenth"].includes(b.mutation))
      .length,
    0,
  );
});

// #466 (Codex 4577060111): the corpus floors were widened but nothing pinned
// them. The floors are #358's own acceptance numbers; the space below is what
// the shipped generator can actually build, and the committed receipt may not
// claim more than that.
test("#466: the corpus generator space meets #358's declared floors", () => {
  assert.equal(SOUND_CORPUS_FLOOR, 50);
  assert.equal(BROKEN_CORPUS_FLOOR, 20);
  const space = corpusSpace();
  assert.ok(space.cities >= 9, `cities ${space.cities}`);
  assert.equal(space.modes, 2);
  assert.equal(space.loads, 3);
  assert.ok(
    space.soundMax >= SOUND_CORPUS_FLOOR,
    `sound space ${space.soundMax} < floor ${SOUND_CORPUS_FLOOR}`,
  );
  // A broken floor of 20 is reachable only if enough sound states exist to
  // carry five mutations each; four states is the minimum that clears it.
  assert.ok(
    space.mutationsPerState >= 4,
    `mutations ${space.mutationsPerState}`,
  );
  assert.ok(
    space.mutationsPerState * 4 >= BROKEN_CORPUS_FLOOR,
    `${space.mutationsPerState} mutations cannot reach ${BROKEN_CORPUS_FLOOR}`,
  );
  // The committed corpus receipt cannot claim more cases than the generator
  // can build: that would be a fabricated measurement.
  const receipt = JSON.parse(
    readFileSync(
      new URL(
        "../docs/lane/data-reads/2026-11-10-champion-audit-sanityCorpus.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  assert.ok(Array.isArray(receipt.sound) && Array.isArray(receipt.broken));
  assert.ok(
    receipt.sound.length <= space.soundMax,
    `receipt sound ${receipt.sound.length} > space ${space.soundMax}`,
  );
  assert.ok(
    receipt.broken.length <= receipt.sound.length * space.mutationsPerState,
    `receipt broken ${receipt.broken.length}`,
  );
});
