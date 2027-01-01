// Instruments calculés sur l'appareil : orgue, cordes, guitare et batterie.
// Rien à télécharger : chaque son est fabriqué une fois, à la première
// utilisation, sous forme d'échantillon. Il suit ensuite le même chemin que
// les échantillons du piano, au clavier (audio.js) comme dans les morceaux
// (render.js).

// Choix proposés dans le panneau « Son ».
export const INSTRUMENTS = [
  { id: "piano", label: "Piano" },
  { id: "organ", label: "Orgue" },
  { id: "strings", label: "Cordes" },
  { id: "guitar", label: "Guitare" },
  { id: "synth", label: "Synthé" },
  { id: "drums", label: "Batterie" },
];

const RATE = 32000;
const DRUM_RATE = 44100;
const LOW = 30; // première note calculée, puis une toutes les STEP demi-tons
const HIGH = 99;
const STEP = 3;

const midiFreq = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

// Hasard reproductible : un même son est identique d'un appareil à l'autre.
function makeRandom(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Amène le son à un niveau moyen donné (même référence que le piano, mesurée
// sur la première demi-seconde).
function normalize(data, rate, rms = 0.1) {
  const n = Math.min(data.length, Math.round(rate / 2));
  let sum = 0;
  for (let i = 0; i < n; i++) sum += data[i] * data[i];
  const g = rms / (Math.sqrt(sum / n) || 1);
  for (let i = 0; i < data.length; i++) data[i] *= g;
  return data;
}

// Son tenu : somme de sinus faisant tous un nombre entier de périodes dans la
// boucle, qui se répète donc sans raccord audible.
// partials : [{ harmonic, gain, spread }] ; spread = raies voisines (en
// multiples de 1/durée) qui font « battre » l'harmonique, comme un pupitre.
function makeLoop(freq, seconds, partials, seed) {
  const cycles = Math.max(1, Math.round(freq * seconds));
  const len = Math.round((cycles * RATE) / freq);
  const data = new Float32Array(len);
  const random = makeRandom(seed);
  for (const { harmonic, gain, spread = [0] } of partials) {
    if (harmonic * freq > RATE * 0.4) continue;
    for (const offset of spread) {
      const w = (2 * Math.PI * (harmonic * cycles + offset)) / len;
      const phase = 2 * Math.PI * random();
      const a = gain / (1 + Math.abs(offset) * 0.5);
      // sinus par récurrence, bien plus rapide que Math.sin à chaque point
      const k = 2 * Math.cos(w);
      let y1 = a * Math.sin(phase - w);
      let y2 = a * Math.sin(phase - 2 * w);
      for (let i = 0; i < len; i++) {
        const y = k * y1 - y2;
        data[i] += y;
        y2 = y1;
        y1 = y;
      }
    }
  }
  return normalize(data, RATE);
}

// Orgue : jeux de 8', 4', 2 2/3', 2' et 1', stables et sans vibrato.
function organ(midi) {
  const gains = { 1: 1, 2: 0.7, 3: 0.35, 4: 0.4, 5: 0.06, 6: 0.14, 8: 0.16 };
  const partials = Object.entries(gains).map(([h, gain]) => ({
    harmonic: Number(h),
    gain,
    spread: h === "1" ? [0] : [0, 1],
  }));
  return { data: makeLoop(midiFreq(midi), 1.5, partials, midi), tuning: 1 };
}

// Cordes : spectre riche dont chaque harmonique est un petit groupe de raies,
// de plus en plus large vers l'aigu (ensemble de violons légèrement décalés).
function strings(midi) {
  const freq = midiFreq(midi);
  const partials = [];
  for (let h = 1; h <= 20 && h * freq < 9000; h++) {
    const width = Math.max(1, Math.round(h * freq * 0.0022));
    partials.push({
      harmonic: h,
      gain: (1 / h) / Math.sqrt(1 + Math.pow((h * freq) / 2800, 2)),
      spread: [-2 * width, -width, 0, width, 2 * width].filter((v, i, all) => all.indexOf(v) === i),
    });
  }
  return { data: makeLoop(freq, 1.5, partials, midi), tuning: 1 };
}

// Guitare : corde pincée (Karplus-Strong). Un éclat de bruit tourne dans une
// ligne à retard et perd ses aigus à chaque tour. Le retard étant entier, la
// justesse exacte est rétablie par la vitesse de lecture (tuning).
function guitar(midi) {
  const freq = midiFreq(midi);
  const blend = freq > 500 ? 0.2 : 0.4; // part du point voisin : amortissement des aigus
  const period = Math.max(8, Math.round(RATE / freq - blend));
  const actual = RATE / (period + blend);
  const len = Math.round(RATE * 3.5);
  const data = new Float32Array(len);
  const random = makeRandom(midi);

  // pincement : bruit adouci, sans composante continue, avec le creux dû à la
  // position du doigt (1/5 de la corde)
  const burst = new Float32Array(period);
  let lp = 0;
  for (let i = 0; i < period; i++) {
    lp += 0.45 * (random() * 2 - 1 - lp);
    burst[i] = lp;
  }
  const pick = Math.max(1, Math.round(period / 5));
  let mean = 0;
  for (let i = 0; i < period; i++) {
    data[i] = burst[i] - 0.8 * burst[(i - pick + period) % period];
    mean += data[i] / period;
  }
  for (let i = 0; i < period; i++) data[i] -= mean;

  const loss = Math.pow(0.001, 1 / (freq * Math.min(6, 900 / freq + 1.5)));
  for (let i = period; i < len; i++) {
    const before = i - period - 1 >= 0 ? data[i - period - 1] : 0;
    data[i] = loss * ((1 - blend) * data[i - period] + blend * before);
  }
  const fade = Math.round(RATE * 0.2);
  for (let i = 0; i < fade; i++) data[len - 1 - i] *= i / fade;
  return { data: normalize(data, RATE), tuning: freq / actual };
}

// attack : montée du son (s) ; gain : niveau perçu comparable au piano.
const MELODIC = {
  organ: { make: organ, loop: true, attack: 0.03, gain: 2.6 },
  strings: { make: strings, loop: true, attack: 0.09, gain: 3 },
  guitar: { make: guitar, loop: false, attack: 0.002, gain: 4.4 },
};

// Calcul brut d'une note, sans Web Audio (utilisé aussi par les tests).
export function makeTone(id, midi) {
  return { ...MELODIC[id].make(midi), sampleRate: RATE };
}

function toBuffer(ctx, data, rate) {
  const buffer = ctx.createBuffer(1, data.length, rate);
  buffer.getChannelData(0).set(data);
  return buffer;
}

const tones = new Map(); // « instrument-note » -> { buffer, tuning }

function toneAt(ctx, id, midi) {
  const key = `${id}-${midi}`;
  let tone = tones.get(key);
  if (!tone) {
    const { data, tuning } = makeTone(id, midi);
    tone = { buffer: toBuffer(ctx, data, RATE), tuning };
    tones.set(key, tone);
  }
  return tone;
}

const nearest = (midi) =>
  Math.min(HIGH, Math.max(LOW, LOW + Math.round((midi - LOW) / STEP) * STEP));

// Échantillon à jouer pour une note, ou null si l'instrument n'en a pas
// (synthé). Même forme que sampleFor (piano.js), plus loop, attack et gain.
export function instrumentSample(ctx, id, midi) {
  const def = MELODIC[id];
  if (!def || !ctx) return null;
  const base = nearest(midi);
  const tone = toneAt(ctx, id, base);
  return {
    buffer: tone.buffer,
    rate: tone.tuning * Math.pow(2, (midi - base) / 12),
    loop: def.loop,
    attack: def.attack,
    gain: def.gain,
  };
}

// Calcule les sons d'avance, un par un pour ne pas figer l'interface, du
// médium vers les extrêmes : la première note jouée répond tout de suite.
let preparing = 0;
export function prepareInstrument(ctx, id) {
  const job = ++preparing;
  const todo = [];
  if (id === "drums") for (const pad of DRUM_PADS) todo.push(() => drumSample(ctx, pad.midi));
  else if (MELODIC[id]) {
    const midis = [];
    for (let m = LOW; m <= HIGH; m += STEP) midis.push(m);
    midis.sort((a, b) => Math.abs(a - 57) - Math.abs(b - 57));
    for (const m of midis) todo.push(() => toneAt(ctx, id, m));
  }
  const next = () => {
    if (job !== preparing || !todo.length) return; // autre instrument choisi
    todo.shift()();
    setTimeout(next, 0);
  };
  setTimeout(next, 0);
}

// ---- Batterie ----

// Pads dans l'ordre d'affichage (4 × 3). « midi » est le numéro General MIDI ;
// les lettres reprennent la disposition physique d'un clavier AZERTY.
export const DRUM_PADS = [
  { midi: 49, label: "Crash", keyLabel: "A" },
  { midi: 51, label: "Ride", keyLabel: "Z" },
  { midi: 46, label: "Charley ouvert", keyLabel: "E" },
  { midi: 42, label: "Charley fermé", keyLabel: "R" },
  { midi: 48, label: "Tom aigu", keyLabel: "Q" },
  { midi: 45, label: "Tom médium", keyLabel: "S" },
  { midi: 41, label: "Tom basse", keyLabel: "D" },
  { midi: 39, label: "Clap", keyLabel: "F" },
  { midi: 36, label: "Grosse caisse", keyLabel: "W" },
  { midi: 38, label: "Caisse claire", keyLabel: "X" },
  { midi: 37, label: "Cercle", keyLabel: "C" },
  { midi: 56, label: "Cloche", keyLabel: "V" },
].map((pad) => ({ ...pad, id: `drum${pad.midi}`, drum: true }));

// Peau frappée : sinus dont la hauteur chute juste après le coup.
function addSkin(out, { from, to, drop, decay, gain }) {
  let phase = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / DRUM_RATE;
    phase += (2 * Math.PI * (to + (from - to) * Math.exp(-t / drop))) / DRUM_RATE;
    out[i] += Math.sin(phase) * Math.exp(-t / decay) * gain;
  }
}

// Bruit filtré (passe-haut puis passe-bas, deux pôles chacun) ; « metal » y
// mêle des ondes carrées inharmoniques, le timbre des cymbales.
function addNoise(out, { low, high = 16000, decay, gain, metal = 0, at = 0, seed = 1 }) {
  const random = makeRandom(seed);
  const freqs = [263, 400, 421, 474, 587, 845].map((f) => f * 1.6);
  const coef = (f) => 1 - Math.exp((-2 * Math.PI * f) / DRUM_RATE);
  const h = coef(low);
  const l = coef(high);
  let h1 = 0, h2 = 0, l1 = 0, l2 = 0;
  for (let i = Math.round(at * DRUM_RATE), n = 0; i < out.length; i++, n++) {
    const t = n / DRUM_RATE;
    let x = (random() * 2 - 1) * (1 - metal);
    if (metal) for (const f of freqs) x += ((f * t) % 1 < 0.5 ? metal : -metal) / 3;
    h1 += h * (x - h1);
    x -= h1;
    h2 += h * (x - h2);
    x -= h2;
    l1 += l * (x - l1);
    l2 += l * (l1 - l2);
    out[i] += l2 * Math.exp(-t / decay) * Math.min(1, n / 20) * gain;
  }
}

const tom = (freq) => [0.9, 0.75, (out) => {
  addSkin(out, { from: freq * 1.7, to: freq, drop: 0.04, decay: 0.2, gain: 1 });
  addNoise(out, { low: 300, high: 3000, decay: 0.02, gain: 0.4 });
}];

// [durée (s), niveau de crête, fabrication]
const DRUMS = {
  36: [0.7, 1, (out) => {
    addSkin(out, { from: 190, to: 50, drop: 0.03, decay: 0.16, gain: 1 });
    addNoise(out, { low: 800, high: 5000, decay: 0.006, gain: 0.5 }); // batte
  }],
  38: [0.5, 0.8, (out) => {
    addSkin(out, { from: 260, to: 185, drop: 0.02, decay: 0.07, gain: 0.7 });
    addSkin(out, { from: 400, to: 330, drop: 0.02, decay: 0.045, gain: 0.35 });
    addNoise(out, { low: 1200, high: 11000, decay: 0.09, gain: 0.9 }); // timbre
  }],
  37: [0.15, 0.6, (out) => {
    addSkin(out, { from: 1750, to: 1700, drop: 0.01, decay: 0.012, gain: 0.8 });
    addSkin(out, { from: 520, to: 480, drop: 0.01, decay: 0.018, gain: 0.6 });
    addNoise(out, { low: 1500, decay: 0.006, gain: 0.5 });
  }],
  39: [0.45, 0.65, (out) => {
    [0, 0.011, 0.023].forEach((at, i) =>
      addNoise(out, { low: 900, high: 3500, decay: 0.006, gain: 1, at, seed: i + 2 }));
    addNoise(out, { low: 900, high: 3500, decay: 0.07, gain: 0.8, at: 0.034, seed: 9 });
  }],
  41: tom(82),
  45: tom(118),
  48: tom(165),
  42: [0.2, 0.4, (out) => addNoise(out, { low: 7000, decay: 0.03, gain: 1, metal: 0.5 })],
  46: [1, 0.4, (out) => addNoise(out, { low: 6500, decay: 0.2, gain: 1, metal: 0.5 })],
  49: [2.5, 0.55, (out) => {
    addNoise(out, { low: 3500, decay: 0.55, gain: 1, metal: 0.3 });
    addNoise(out, { low: 1500, high: 8000, decay: 0.08, gain: 0.6, seed: 5 });
  }],
  51: [2, 0.38, (out) => {
    addNoise(out, { low: 5000, decay: 0.45, gain: 0.6, metal: 0.7 });
    addSkin(out, { from: 3150, to: 3150, drop: 1, decay: 0.05, gain: 0.25 });
  }],
  56: [0.6, 0.45, (out) => {
    addSkin(out, { from: 562, to: 562, drop: 1, decay: 0.09, gain: 0.7 });
    addSkin(out, { from: 845, to: 845, drop: 1, decay: 0.11, gain: 0.8 });
    addSkin(out, { from: 1690, to: 1690, drop: 1, decay: 0.03, gain: 0.3 });
  }],
};

export function makeDrum(midi) {
  const [seconds, level, build] = DRUMS[midi];
  const data = new Float32Array(Math.round(seconds * DRUM_RATE));
  build(data);
  let peak = 0;
  for (const v of data) peak = Math.max(peak, Math.abs(v));
  const fade = Math.round(data.length * 0.1);
  for (let i = 0; i < data.length; i++) {
    data[i] *= (level / peak) * Math.min(1, (data.length - 1 - i) / fade);
  }
  return data;
}

const drums = new Map();
export function drumSample(ctx, midi) {
  if (!drums.has(midi)) drums.set(midi, toBuffer(ctx, makeDrum(midi), DRUM_RATE));
  return drums.get(midi);
}
