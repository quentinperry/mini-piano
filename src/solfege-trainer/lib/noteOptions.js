import { SHARP_NAMES, FLAT_NAMES } from "./theory";

const BLACK_KEY_LAYOUT = {
  1: { whiteBefore: 0 },
  3: { whiteBefore: 1 },
  6: { whiteBefore: 3 },
  8: { whiteBefore: 4 },
  10: { whiteBefore: 5 },
};

export const CHROMATIC_OPTIONS = SHARP_NAMES.map((sharp, pitchClass) => {
  const flat = FLAT_NAMES[pitchClass];
  const layout = BLACK_KEY_LAYOUT[pitchClass];
  const altered = sharp !== flat;
  return {
    id: pitchClass,
    label: altered ? `${sharp} / ${flat}` : sharp,
    shortLabel: altered ? `${sharp}\n${flat}` : sharp,
    isBlack: Boolean(layout),
    whiteBefore: layout ? layout.whiteBefore : null,
  };
});

export const NATURAL_OPTIONS = CHROMATIC_OPTIONS.filter((option) => !option.isBlack);
