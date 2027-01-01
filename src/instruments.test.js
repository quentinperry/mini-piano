import test from "node:test";
import assert from "node:assert/strict";
import { makeTone, makeDrum, DRUM_PADS } from "./instruments.js";

const rmsOf = (d, a, b) => Math.sqrt(d.subarray(a, b).reduce((s, v) => s + v * v, 0) / (b - a));

// Hauteur mesurée autour de la valeur attendue : énergie à la fondamentale,
// balayée au cent près.
function centsOff(data, rate, expected) {
  let best = 0, bestE = -1;
  const n = Math.min(data.length, rate * 1.4);
  for (let c = -40; c <= 40; c += 2) {
    const w = (2 * Math.PI * expected * Math.pow(2, c / 1200)) / rate;
    let re = 0, im = 0;
    for (let i = 0; i < n; i++) {
      const win = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n);
      re += data[i] * win * Math.cos(w * i);
      im += data[i] * win * Math.sin(w * i);
    }
    const e = re * re + im * im;
    if (e > bestE) { bestE = e; best = c; }
  }
  return best;
}

for (const id of ["organ", "strings", "guitar"]) {
  test(`${id} : juste sur toute l'étendue, niveau constant`, () => {
    for (const midi of [30, 42, 57, 69, 84, 99]) {
      const { data, tuning, sampleRate } = makeTone(id, midi);
      assert.ok(data.every(Number.isFinite));
      const played = (440 * Math.pow(2, (midi - 69) / 12)) / tuning;
      const off = centsOff(data, sampleRate, played);
      // dans l'extrême grave, le battement voulu des cordes (raies espacées de
      // 0,7 Hz) limite la précision de la mesure
      const tolerance = Math.max(8, 1200 * Math.log2(1 + 0.35 / played));
      assert.ok(Math.abs(off) <= tolerance, `${id} ${midi} : ${off} cents`);
      assert.ok(Math.abs(rmsOf(data, 0, sampleRate / 2) - 0.1) < 0.005);
    }
  });
}

test("orgue et cordes : la boucle se raccorde sans saut", () => {
  for (const id of ["organ", "strings"]) {
    const { data } = makeTone(id, 57);
    let max = 0;
    for (let i = 1; i < data.length; i++) max = Math.max(max, Math.abs(data[i] - data[i - 1]));
    assert.ok(Math.abs(data[0] - data[data.length - 1]) <= max);
  }
});

test("batterie : chaque pad a un son, qui finit au silence", () => {
  assert.equal(new Set(DRUM_PADS.map((p) => p.keyLabel)).size, DRUM_PADS.length);
  for (const pad of DRUM_PADS) {
    const data = makeDrum(pad.midi);
    assert.ok(data.every((v) => Number.isFinite(v) && Math.abs(v) <= 1));
    assert.ok(rmsOf(data, 0, 2000) > 0.01, pad.label);
    assert.ok(Math.abs(data[data.length - 1]) < 1e-3, pad.label);
  }
});
