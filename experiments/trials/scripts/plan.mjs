/**
 * Works out how many people the trial needs, then tests the ranges on people made up for it. Run it after
 * `pnpm --filter @parergon/trials build`. The numbers in experiments/trials/protocol.md are its output.
 */
import { COMPARISONS, EXPERIMENT, KINDS, PEOPLE_NEEDED, randomFrom, rangeOf, rejectedOf } from "../dist/index.js";

const RUNS = Number(process.argv[2] ?? 4000);
const { alpha, power, base, gain } = EXPERIMENT;
const percent = (p) => `${(p * 100).toFixed(2)}%`;
/** The share, and how far chance alone may have moved it in this many runs. */
const measured = (hits) => `${percent(hits / RUNS)} ± ${percent(1.96 * Math.sqrt((Math.max(hits, 1) / RUNS) * (1 - hits / RUNS) / RUNS))}`;

console.log(`| | |\n|---|---|`);
console.log(`| Comparisons, and the chance of a false find each may have | ${COMPARISONS.length}, ${percent(alpha / COMPARISONS.length)} |`);
console.log(`| Right answers assumed, and the smallest gain worth finding | ${percent(base)}, ${gain * 100} points |`);
console.log(`| **People needed** for ${power * 100}% power | **${PEOPLE_NEEDED}** |`);

/** How a made-up person does with each kind, in either layout. */
const everyday = () => 0.7;
const uneven = (random) => { const own = random() < 0.5 ? 0.95 : 0.45; return () => own; };
const nearlyAll = () => 0.97;
const moods = (random) => { const own = 0.7 + (random() - 0.5) * 0.5; return () => own; };
const people = [
  ["Everyone right 70% of the time", () => everyday],
  ["Half of them strong and half weak, the same in all four kinds", uneven],
  ["Nearly everyone right, so few differences", () => nearlyAll],
  ["Each with a level of their own", moods],
];
console.log(`\nFalse finds in any of the four comparisons, where no layout is better. ${RUNS.toLocaleString("en-US")} runs of four times the people, looked at after every 25:\n`);
console.log("| People | Holds for every look | A common 95% interval, four comparisons, the same looks |\n|---|---|---|");
for (const [name, make] of people) {
  const random = randomFrom(name);
  let mine = 0;
  let theirs = 0;
  for (let run = 0; run < RUNS; run++) {
    const sums = COMPARISONS.map(() => [0, 0]);
    let [a, b] = [false, false];
    for (let n = 1; n <= PEOPLE_NEEDED * 4; n++) {
      const level = make(random)(random);
      for (const s of sums) {
        const gap = (random() < level ? 1 : 0) - (random() < level ? 1 : 0);
        s[0] += gap;
        s[1] += gap * gap;
      }
      if (n < PEOPLE_NEEDED || (n - PEOPLE_NEEDED) % 25 > 0) continue;
      for (const [sum, squares] of sums) {
        const value = sum / n;
        const spread = Math.sqrt((squares - n * value * value) / (n - 1));
        a ||= Math.abs(value) > spread * reach(n);
        b ||= Math.abs(value) > 1.96 * spread / Math.sqrt(n);
      }
      if (a && b) break;
    }
    mine += a ? 1 : 0;
    theirs += b ? 1 : 0;
  }
  console.log(`| ${name} | ${measured(mine)} | ${measured(theirs)} |`);
}
/** The reach of the real range for a spread of one, read from the code that reports use. */
function reach(n) {
  reach.known ??= new Map();
  if (!reach.known.has(n)) {
    const gaps = Array.from({ length: n }, (_, i) => (i % 2 ? 1 : -1));
    const { high, value } = rangeOf(gaps);
    const spread = Math.sqrt(gaps.reduce((s, g) => s + (g - value) ** 2, 0) / (n - 1));
    reach.known.set(n, (high - value) / spread);
  }
  return reach.known.get(n);
}

const random = randomFrom("power");
let found = 0;
for (let run = 0; run < RUNS; run++) {
  let [sum, squares] = [0, 0];
  for (let i = 0; i < PEOPLE_NEEDED; i++) {
    const gap = (random() < base + gain ? 1 : 0) - (random() < base ? 1 : 0);
    sum += gap;
    squares += gap * gap;
  }
  const value = sum / PEOPLE_NEEDED;
  if (value > reach(PEOPLE_NEEDED) * Math.sqrt((squares - PEOPLE_NEEDED * value * value) / (PEOPLE_NEEDED - 1))) found++;
}
console.log(`\nA gain of ${gain * 100} points is found by ${PEOPLE_NEEDED} people in ${measured(found)} of runs.`);

console.log(`\nMade-up questions thrown away because the answer was too close to call, before one was kept: ${KINDS.filter((k) => EXPERIMENT.kinds.includes(k)).map((k) => `${k} ${percent(rejectedOf(k, 2000))}`).join(", ")}.`);
