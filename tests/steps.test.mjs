import { test } from "node:test";
import assert from "node:assert/strict";
import * as S from "../module/helpers/steps.mjs";

test("step labels and formulas", () => {
  assert.equal(S.stepLabel(0), "D4");
  assert.equal(S.stepLabel(4), "D12");
  assert.equal(S.stepLabel(-1), "—");
  assert.equal(S.stepFormula(2), "1d8");
  assert.equal(S.stepFormula(-1), null);
  assert.equal(S.facesToStep(10), 3);
  assert.equal(S.clampStep(9), 4);
  assert.equal(S.clampStep(-5), -1);
});

test("Rowan's lockpicking: D6 Mental stepped up twice is a D10 (core p 8)", () => {
  const r = S.resolveSteps(1, [1, 1]);
  assert.equal(S.stepLabel(r.step), "D10");
  assert.equal(r.callToFail, false);
});

test("below D4 is a Call to Fail", () => {
  const r = S.resolveSteps(0, [-1]);
  assert.equal(r.callToFail, true);
  assert.equal(r.step, -1);
});

test("Step Ups beyond D12 are capped", () => {
  const r = S.resolveSteps(4, [1]);
  assert.equal(r.step, 4);
  assert.equal(r.capped, true);
});

test("Falter principle: 1-2 Falters, 3+ succeeds", () => {
  assert.equal(S.isFalter(1), true);
  assert.equal(S.isFalter(2), true);
  assert.equal(S.isFalter(3), false);
  assert.equal(S.takeAChanceSucceeds(4), true);
  assert.equal(S.takeAChanceSucceeds(3), false);
});

test("3rd, 5th and 7th of one Consequence each cost a Hit (core p 12)", () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map(S.consequenceHits), [0, 0, 1, 1, 2, 2, 3]);
  assert.equal(S.hitsCrossed(2, 3), 1);
  assert.equal(S.hitsCrossed(3, 4), 0);
  assert.equal(S.hitsCrossed(2, 5), 2);
  assert.equal(S.consequencesToNextHit(0), 3);
  assert.equal(S.consequencesToNextHit(3), 2);
  assert.equal(S.consequencesToNextHit(4), 1);
});

test("Supply Die Steps Down on a Falter and empties from D4 (core p 21)", () => {
  assert.equal(S.stepAfterUsage(2, 5), 2);
  assert.equal(S.stepAfterUsage(2, 2), 1);
  assert.equal(S.stepAfterUsage(0, 1), -1);
});

test("Virtue against Sin: fail raises the Sin; past the die's faces it resets and the die Steps Down", () => {
  let o = S.pairedTestOutcome({ step: 2, target: 4, total: 5 });
  assert.equal(o.success, true);
  o = S.pairedTestOutcome({ step: 2, target: 4, total: 3 });
  assert.deepEqual([o.success, o.target, o.step], [false, 5, 2]);
  o = S.pairedTestOutcome({ step: 2, target: 8, total: 2 });
  assert.deepEqual([o.success, o.target, o.step, o.steppedDown], [false, 3, 1, true]);
  o = S.pairedTestOutcome({ step: 2, target: 4, total: 5, modifier: 2 });
  assert.equal(o.success, false);
});

test("table rows and ranges", () => {
  assert.deepEqual(S.parseRange("[5,6]"), [5, 6]);
  assert.deepEqual(S.parseRange("7"), [7, 7]);
  const rows = [{ min: 1, max: 2, a: "x" }, { min: 3, max: 8, a: "y" }];
  assert.equal(S.findRow(rows, 2).a, "x");
  assert.equal(S.findRow(rows, 8).a, "y");
  assert.equal(S.findRow(rows, 9), null);
});

test("Hit cost equals current Hits", () => {
  assert.equal(S.hitCost(3), 3);
  assert.equal(S.hitCost(4, 2), 8);
});

test("track die outcome formula can use the die before it Stepped Down (Shades Decorum)", () => {
  assert.equal(S.dieFormula("1@die", 3), "1d10");
  assert.equal(S.dieFormula("1@die", 0), "1d4");
  assert.equal(S.dieFormula("1d6", 3), "1d6");
  assert.equal(S.dieFormula("", 3), null);
  assert.equal(S.dieFormula("1@die", -1), null);
});

test("lapses: first is free, then under the count on the check is the worst (Shades p 11)", () => {
  assert.deepEqual(S.exhaustOutcome(0), { count: 1, needsCheck: false, worst: null });
  assert.equal(S.exhaustOutcome(1, 1).worst, true);
  assert.equal(S.exhaustOutcome(1, 2).worst, false);
  assert.equal(S.exhaustOutcome(2, 2).worst, true);
  assert.equal(S.exhaustOutcome(2, 3).worst, false);
});
