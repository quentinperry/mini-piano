// Mesures d'entraînement rythmique. Les durées sont exprimées en temps.

export const RHYTHM_METERS = [
  { id: "4/4", beats: 4 },
  { id: "3/4", beats: 3 },
];

const METER_BEATS = { "4/4": 4, "3/4": 3 };

function makePattern(meter, difficulty, id, name, events, rests = []) {
  return {
    id: `${meter}-${difficulty}-${id}`,
    meter,
    difficulty,
    beats: METER_BEATS[meter],
    name,
    events: events.map(([beat, duration]) => ({ beat, duration })),
    rests: rests.map(([beat, duration]) => ({ beat, duration })),
  };
}

export const RHYTHM_PATTERNS = {
  "4/4": {
    easy: [
      makePattern("4/4", "easy", "quarters", "Quatre noires", [[0, 1], [1, 1], [2, 1], [3, 1]]),
      makePattern("4/4", "easy", "eighths", "Noire, deux croches, deux noires", [[0, 1], [1, 0.5], [1.5, 0.5], [2, 1], [3, 1]]),
      makePattern("4/4", "easy", "rest", "Noire, silence, deux noires", [[0, 1], [2, 1], [3, 1]], [[1, 1]]),
      makePattern("4/4", "easy", "halves", "Deux blanches", [[0, 2], [2, 2]]),
    ],
    hard: [
      makePattern("4/4", "hard", "all-eighths", "Huit croches", [[0, 0.5], [0.5, 0.5], [1, 0.5], [1.5, 0.5], [2, 0.5], [2.5, 0.5], [3, 0.5], [3.5, 0.5]]),
      makePattern("4/4", "hard", "dotted", "Noire pointée, croche, blanche", [[0, 1.5], [1.5, 0.5], [2, 2]]),
      makePattern("4/4", "hard", "syncopation", "Contretemps après le deuxième temps", [[0, 1], [1, 0.5], [1.5, 1], [2.5, 0.5], [3, 1]]),
      makePattern("4/4", "hard", "rest-eighths", "Croches, silence, noire et croches", [[0, 0.5], [0.5, 0.5], [2, 1], [3, 0.5], [3.5, 0.5]], [[1, 1]]),
    ],
  },
  "3/4": {
    easy: [
      makePattern("3/4", "easy", "quarters", "Trois noires", [[0, 1], [1, 1], [2, 1]]),
      makePattern("3/4", "easy", "half", "Blanche et noire", [[0, 2], [2, 1]]),
      makePattern("3/4", "easy", "eighths", "Deux croches puis deux noires", [[0, 0.5], [0.5, 0.5], [1, 1], [2, 1]]),
      makePattern("3/4", "easy", "rest", "Deux noires et un silence", [[0, 1], [1, 1]], [[2, 1]]),
    ],
    hard: [
      makePattern("3/4", "hard", "all-eighths", "Six croches", [[0, 0.5], [0.5, 0.5], [1, 0.5], [1.5, 0.5], [2, 0.5], [2.5, 0.5]]),
      makePattern("3/4", "hard", "dotted", "Noire pointée, croche, noire", [[0, 1.5], [1.5, 0.5], [2, 1]]),
      makePattern("3/4", "hard", "syncopation", "Noire sur le dernier contretemps", [[0, 1], [1, 0.5], [1.5, 1], [2.5, 0.5]]),
      makePattern("3/4", "hard", "rest", "Noire, silence, deux croches", [[0, 1], [2, 0.5], [2.5, 0.5]], [[1, 1]]),
    ],
  },
};

const pick = (items) => items[Math.floor(Math.random() * items.length)];

function shuffle(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function randomRhythmQuestion(meter, difficulty) {
  const pool = RHYTHM_PATTERNS[meter]?.[difficulty] || RHYTHM_PATTERNS["4/4"].easy;
  const correct = pick(pool);
  const distractors = shuffle(pool.filter((pattern) => pattern.id !== correct.id)).slice(0, 2);
  return { ...correct, options: shuffle([correct, ...distractors]) };
}

export function rhythmDurationSeconds(pattern, bpm, countIn = true) {
  const measures = countIn ? 2 : 1;
  return measures * pattern.beats * (60 / bpm);
}
