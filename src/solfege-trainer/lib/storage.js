// Persistance de la progression dans localStorage.
const KEY = "solfege-trainer-progress-v1";

export function emptyProgress() {
  return {
    noteQuiz: { attempts: 0, correct: 0, bestStreak: 0, perNote: {} },
    intervals: { attempts: 0, correct: 0, bestStreak: 0, perType: {} },
    chords: { attempts: 0, correct: 0, bestStreak: 0, perType: {} },
    rhythm: { attempts: 0, correct: 0, bestStreak: 0, perType: {} },
    lessons: { completed: [] },
    records: { sprintBest: 0, sprintBestPerMinute: 0, sprintSessions: 0 },
  };
}

export function loadProgress() {
  const base = emptyProgress();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return base;
    const saved = JSON.parse(raw);
    for (const mod of Object.keys(base)) {
      if (saved && typeof saved[mod] === "object") {
        base[mod] = { ...base[mod], ...saved[mod] };
      }
    }
  } catch {
    /* stockage illisible : on repart de zéro */
  }
  return base;
}

export function saveProgress(progress) {
  try {
    localStorage.setItem(KEY, JSON.stringify(progress));
  } catch {
    /* stockage indisponible */
  }
}
