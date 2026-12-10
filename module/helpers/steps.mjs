/**
 * Pure dice-step maths for Sanction. No Foundry globals, so it can be unit tested in Node.
 *
 * Every die in Sanction is stored as a Step:
 *   -1 = below D4 (Call to Fail / no defence / depleted), 0 = D4, 1 = D6, 2 = D8, 3 = D10, 4 = D12.
 */

export const MIN_STEP = -1;
export const MAX_STEP = 4;
export const FACES = [4, 6, 8, 10, 12];

/** Clamp a step into the legal range -1..4. */
export function clampStep(step) {
  const n = Number(step);
  if (!Number.isFinite(n)) return 0;
  return Math.max(MIN_STEP, Math.min(MAX_STEP, Math.trunc(n)));
}

/** Number of faces for a step, or null when the step is below D4. */
export function stepFaces(step) {
  const s = clampStep(step);
  return s < 0 ? null : FACES[s];
}

/** "D8" style label. Below D4 shows as an em dash. */
export function stepLabel(step) {
  const f = stepFaces(step);
  return f ? `D${f}` : "—";
}

/** Roll formula for a step, e.g. "1d8". Null when below D4. */
export function stepFormula(step) {
  const f = stepFaces(step);
  return f ? `1d${f}` : null;
}

/** The step for a number of faces (4 -> 0, 12 -> 4). Unknown sizes return null. */
export function facesToStep(faces) {
  const i = FACES.indexOf(Number(faces));
  return i < 0 ? null : i;
}

/**
 * Work out the final die of a Challenge.
 * @param {number} base       The Resource (or other) die step.
 * @param {number[]} modifiers Signed step modifiers (+1 Step Up, -1 Step Down).
 * @returns {{net:number, raw:number, step:number, callToFail:boolean, capped:boolean}}
 *   raw is base + modifiers before clamping; step is clamped to -1..4.
 */
export function resolveSteps(base, modifiers = []) {
  const net = modifiers.reduce((a, m) => a + (Number(m) || 0), 0);
  const raw = (Number(base) || 0) + net;
  const step = clampStep(raw);
  return { net, raw, step, callToFail: raw < 0, capped: raw > MAX_STEP };
}

/** Sanction's universal Falter principle: 1 or 2 Falters, 3+ succeeds. */
export function isFalter(total) {
  return Number(total) <= 2;
}

/** Take a Chance: D6, 4+ succeeds. */
export function takeAChanceSucceeds(total) {
  return Number(total) >= 4;
}

/**
 * Hits caused by a stack of like-named Consequences.
 * The 3rd, 5th and 7th (and every second one after that) each cost one Hit.
 */
export function consequenceHits(count) {
  const c = Math.max(0, Math.trunc(Number(count) || 0));
  return c >= 3 ? Math.floor((c - 1) / 2) : 0;
}

/** How many more of this Consequence before the next Hit lands. */
export function consequencesToNextHit(count) {
  const c = Math.max(0, Math.trunc(Number(count) || 0));
  if (c < 3) return 3 - c;
  return c % 2 === 1 ? 2 : 1;
}

/** Hits gained when the count goes from `before` to `after`. */
export function hitsCrossed(before, after) {
  return Math.max(0, consequenceHits(after) - consequenceHits(before));
}

/**
 * A Supply Die (or a Track die) after a roll: a Falter Steps it Down; a Falter on D4 empties it (-1).
 */
export function stepAfterUsage(step, total) {
  const s = clampStep(step);
  if (!isFalter(total)) return s;
  return Math.max(MIN_STEP, s - 1);
}

/**
 * Paired dice test (e.g. Virtue against Sin): roll the die and try to beat the target.
 * On a failure the target rises by one; if it would exceed the die's faces,
 * it resets to `resetTo` and the die Steps Down.
 * @returns {{success:boolean, step:number, target:number, steppedDown:boolean}}
 */
export function pairedTestOutcome({ step, target, total, modifier = 0, resetTo = 3 }) {
  const effectiveTarget = Number(target) + Number(modifier || 0);
  const success = Number(total) > effectiveTarget;
  if (success) return { success, step: clampStep(step), target: Number(target), steppedDown: false };
  let nextTarget = Number(target) + 1;
  let nextStep = clampStep(step);
  let steppedDown = false;
  const faces = stepFaces(nextStep) ?? 0;
  if (nextTarget > faces) {
    nextTarget = resetTo;
    nextStep = Math.max(MIN_STEP, nextStep - 1);
    steppedDown = true;
  }
  return { success, step: nextStep, target: nextTarget, steppedDown };
}

/** Parse a table range like "3-4", "3–4", "7" or "[5,6]" into [min, max]. */
export function parseRange(text) {
  if (Array.isArray(text)) return text.map(Number);
  const nums = String(text ?? "").match(/\d+/g)?.map(Number) ?? [];
  if (!nums.length) return [1, 1];
  return [Math.min(...nums), Math.max(...nums)];
}

/** Find the row of a table whose [min,max] contains total. */
export function findRow(rows, total) {
  return (rows ?? []).find(r => Number(total) >= Number(r.min) && Number(total) <= Number(r.max)) ?? null;
}

/** Experience cost to buy one more Hit: equal to the current maximum Hits times a multiplier. */
export function hitCost(currentHits, multiplier = 1) {
  return Math.max(0, Math.trunc(Number(currentHits) || 0)) * (Number(multiplier) || 1);
}

/**
 * A formula that may name the die a track die was before it Stepped Down: "1@die" with a D10 becomes "1d10".
 * Returns null for a blank formula or a die below D4.
 */
export function dieFormula(formula, step) {
  const text = String(formula ?? "").trim();
  if (!text) return null;
  if (!text.includes("@die")) return text;
  const faces = stepFaces(step);
  return faces ? text.replaceAll("@die", `d${faces}`) : null;
}

/**
 * Exhausting a track die (it falls below D4) with a counter of past exhaustions, e.g. Shades' lapses in Decorum.
 * The first time there is no check. After that, roll the check: under the number of exhaustions to date
 * (this one included) means the worst happens.
 * @returns {{ count:number, needsCheck:boolean, worst:(boolean|null) }}
 */
export function exhaustOutcome(previous, checkTotal = null) {
  const count = previous + 1;
  const needsCheck = previous > 0;
  return { count, needsCheck, worst: needsCheck && checkTotal !== null ? checkTotal < count : null };
}
