// Théorie musicale : notes diatoniques, altérations, MIDI et gammes de quiz.

export const NOTE_NAMES = ["Do", "Ré", "Mi", "Fa", "Sol", "La", "Si"];
const SEMITONES = [0, 2, 4, 5, 7, 9, 11];

export const SHARP_NAMES = ["Do", "Do♯", "Ré", "Ré♯", "Mi", "Fa", "Fa♯", "Sol", "Sol♯", "La", "La♯", "Si"];
export const FLAT_NAMES = ["Do", "Ré♭", "Ré", "Mi♭", "Mi", "Fa", "Sol♭", "Sol", "La♭", "La", "Si♭", "Si"];

// Un index diatonique = octave * 7 + degré (Do=0 … Si=6).
export const degreeOf = (index) => ((index % 7) + 7) % 7;
export const octaveOf = (index) => Math.floor(index / 7);

export function midiOf(index, accidental = 0) {
  return (octaveOf(index) + 1) * 12 + SEMITONES[degreeOf(index)] + accidental;
}

export const pitchClassOf = (index, accidental = 0) => ((midiOf(index, accidental) % 12) + 12) % 12;

export function noteNameOf(index, accidental = 0) {
  const symbol = accidental > 0 ? "♯" : accidental < 0 ? "♭" : "";
  return `${NOTE_NAMES[degreeOf(index)]}${symbol}`;
}

export function enharmonicNameOf(index, accidental = 0) {
  const pitchClass = pitchClassOf(index, accidental);
  if (accidental > 0) return FLAT_NAMES[pitchClass];
  if (accidental < 0) return SHARP_NAMES[pitchClass];
  return NOTE_NAMES[degreeOf(index)];
}

export function noteChoiceNameOf(index, accidental = 0) {
  const name = noteNameOf(index, accidental);
  if (accidental === 0) return name;
  return `${name} / ${enharmonicNameOf(index, accidental)}`;
}

export const freqOfMidi = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

// Ligne du bas de la portée pour chaque clé : Mi4 en clé de Sol, Sol2 en clé de Fa.
export const CLEF_BASE = { treble: 30, bass: 18 };

// Gammes de questions, en index diatoniques.
export const NOTE_RANGES = {
  treble: { easy: [30, 38], hard: [26, 42] }, // Mi4 à Fa5 / Do4 à La5
  bass: { easy: [18, 26], hard: [14, 28] }, // Sol2 à La3 / Do2 à Do4
};

export const INTERVALS = [
  { label: "Seconde", semitones: 2 },
  { label: "Tierce", semitones: 4 },
  { label: "Quarte", semitones: 5 },
  { label: "Quinte", semitones: 7 },
  { label: "Sixte", semitones: 9 },
  { label: "Septime", semitones: 11 },
  { label: "Octave", semitones: 12 },
];

export const CHORDS = [
  { label: "Majeur", intervals: [0, 4, 7] },
  { label: "Mineur", intervals: [0, 3, 7] },
  { label: "Diminué", intervals: [0, 3, 6] },
  { label: "Augmenté", intervals: [0, 4, 8] },
];

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const randomInt = (min, max) => min + Math.floor(Math.random() * (max - min + 1));

export function randomNoteIndex(clef, difficulty) {
  const [min, max] = NOTE_RANGES[clef][difficulty];
  return randomInt(min, max);
}

// Les altérations exclues retombent sur une note naturelle : Mi♯, Si♯, Do♭ et Fa♭.
const SHARP_DEGREES = new Set([0, 1, 3, 4, 5]);
const FLAT_DEGREES = new Set([1, 2, 4, 5, 6]);

function accidentalsFor(index, withAccidentals) {
  if (!withAccidentals) return [0];
  const degree = degreeOf(index);
  const accidentals = [0];
  if (SHARP_DEGREES.has(degree)) accidentals.push(1);
  if (FLAT_DEGREES.has(degree)) accidentals.push(-1);
  return accidentals;
}

export function randomNoteQuestion(clef, difficulty, withAccidentals = false) {
  const index = randomNoteIndex(clef, difficulty);
  return { index, accidental: pick(accidentalsFor(index, withAccidentals)) };
}

export function buildReviewPool(clef, difficulty, withAccidentals = false, perNote = {}) {
  const [min, max] = NOTE_RANGES[clef][difficulty];
  const pool = [];
  for (let index = min; index <= max; index += 1) {
    for (const accidental of accidentalsFor(index, withAccidentals)) {
      const stats = perNote[noteNameOf(index, accidental)];
      const attempts = Math.max(0, Number(stats?.attempts) || 0);
      const correct = Math.max(0, Math.min(attempts, Number(stats?.correct) || 0));
      const accuracy = attempts ? correct / attempts : null;
      let weight = 1;
      if (attempts > 0) {
        weight = 0.35 + (1 - accuracy) * 3 + Math.min(attempts, 8) * 0.08;
        if (accuracy >= 0.9) weight *= 0.35;
      }
      pool.push({ index, accidental, weight });
    }
  }
  return pool;
}

export function randomReviewQuestion(clef, difficulty, withAccidentals = false, perNote = {}) {
  const pool = buildReviewPool(clef, difficulty, withAccidentals, perNote);
  const totalWeight = pool.reduce((sum, candidate) => sum + candidate.weight, 0);
  let ticket = Math.random() * totalWeight;
  for (const candidate of pool) {
    ticket -= candidate.weight;
    if (ticket <= 0) return { index: candidate.index, accidental: candidate.accidental };
  }
  const last = pool[pool.length - 1];
  return { index: last.index, accidental: last.accidental };
}

export function randomIntervalQuestion() {
  return { root: randomInt(57, 64), interval: pick(INTERVALS) }; // La3 à Mi4
}

export function randomChordQuestion() {
  return { root: randomInt(55, 64), chord: pick(CHORDS) }; // Sol3 à Mi4
}
