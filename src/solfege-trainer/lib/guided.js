export const QUESTIONS_PER_LESSON = 5;
export const PASSING_SCORE = 3;

export const GUIDED_STEPS = [
  {
    id: "sol-repere",
    title: "Trouve le Sol",
    clef: "treble",
    range: [32, 32],
    description: "Commence par un repère stable en clé de Sol.",
    tip: "Le Sol se trouve sur la deuxième ligne en partant du bas.",
  },
  {
    id: "autour-sol",
    title: "Autour du Sol",
    clef: "treble",
    range: [30, 34],
    description: "Ajoute les notes voisines, une marche à la fois.",
    tip: "Une note voisine est sur la ligne ou dans l’espace juste à côté.",
  },
  {
    id: "portee-sol",
    title: "Toute la portée en clé de Sol",
    clef: "treble",
    range: [30, 38],
    description: "Lis les neuf notes de la portée sans altération.",
    tip: "Pars du Sol reconnu, puis compte les lignes et les espaces.",
  },
  {
    id: "lignes-sol",
    title: "Au-delà de la portée",
    clef: "treble",
    range: [26, 42],
    description: "Retrouve tes repères avec les lignes supplémentaires.",
    tip: "Les petites lignes prolongent la portée sans changer les noms des notes.",
  },
  {
    id: "fa-repere",
    title: "Trouve le Fa en clé de Fa",
    clef: "bass",
    range: [24, 24],
    description: "Change de clé et installe un nouveau repère.",
    tip: "En clé de Fa, le Fa est sur la quatrième ligne en partant du bas.",
  },
  {
    id: "portee-fa",
    title: "Toute la portée en clé de Fa",
    clef: "bass",
    range: [18, 26],
    description: "Termine le parcours avec les neuf notes graves.",
    tip: "Pars du Fa reconnu, puis descends ou monte d’une note à la fois.",
  },
];

export function randomGuidedQuestion(step) {
  const [min, max] = step.range;
  const index = min + Math.floor(Math.random() * (max - min + 1));
  return { index, accidental: 0 };
}
