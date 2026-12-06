"""Půjdem spolu do Betléma (partoche du chœur, n° 9) -> MIDI SATB avec paroles.

Usage : python3 outils/transcriptions/09_pujdem_spolu.py "public/songs/Chants de Noël/09 - Pujdem spolu do Betlema.mid"

Chant tchèque traditionnel, 4/4. Chaque couplet : une phrase chantée par un
groupe (B+T ou S+A, à l'unisson, les hommes à l'octave inférieure), la
réponse par l'autre groupe (« dujdaj… »), puis le refrain « Ježíšku,
panáčku » à quatre voix. Cinq couplets, groupes alternés comme sur la
partoche. Durées en doubles croches ; "r" = silence.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from satb import PPQ, build  # noqa: E402

PHRASE = ["F4", "F4", "C4", "C4", "A4", "A4", "F4", "F4"]          # m. 2, croches
REP_HI = ["B4", "C5", "D5", "C5"] * 2 + ["B4", "C5", "D5", "B4"]   # m. 3, doubles croches
REP_LO = ["G4"] * 12


def down(p):
    return p[:-1] + str(int(p[-1]) - 1)


def notes(ps, d):
    return " ".join(f"{p}:{d}" for p in ps)


# refrain m. 4-7 (S, A, T, B)
R_S = ("Bb4:2 D5:2 G4:4 A4:2 C5:2 F4:4 | r:1 G4:2 G4:1 F4:1 E4:1 D4:1 C4:1 F4:2 A4:2 F4:2 A4:2 | "
       "Bb4:2 D5:2 G4:4 A4:2 C5:2 F4:4 | r:1 G4:2 G4:1 F4:1 E4:1 D4:1 C4:1 F4:2 A4:2 F4:4")
R_A = ("G4:2 F4:2 E4:4 F4:2 E4:2 D4:4 | r:1 D4:2 D4:1 C4:1 E4:1 Bb3:1 C4:1 C4:2 F4:2 C4:2 F#4:2 | "
       "G4:2 F4:2 E4:4 F4:2 E4:2 D4:4 | r:1 G4:2 G4:1 F4:1 E4:1 D4:1 C4:1 F4:2 A4:2 F4:4")
R_T = ("D4:2 D4:2 C4:2 Bb3:2 C4:2 C4:2 A3:4 | r:1 G3:2 G3:1 G3:1 G3:1 G3:1 G3:1 A3:2 C4:2 A3:2 C4:2 | "
       "D4:2 D4:2 C4:2 Bb3:2 C4:2 C4:2 A3:4 | r:1 G3:2 G3:1 F3:1 E3:1 D3:1 C3:1 F3:2 A3:2 F3:4")
R_B = ("G3:2 Bb2:2 C3:4 F3:2 A2:2 D3:4 | r:1 Bb2:2 Bb2:1 C3:1 C3:1 C3:1 E3:1 F3:2 F3:2 F3:2 D3:2 | "
       "G3:2 Bb2:2 C3:4 F3:2 A2:2 D3:4 | r:1 G3:2 G3:1 F3:1 E3:1 D3:1 C3:1 F3:2 A3:2 F3:4")

REFRAIN = ("//Je- ží- šku, pa- náč- ku! /Já tě bu- du ko- lí- ba- _ ti _ "
           "/Je- ží- šku, pa- náč- ku! /Já tě bu- du ko- lí- bat _ _ ")
DUJDAJ = "duj- _ daj, _ duj- _ daj, _ duj- _ daj _ dá! "
# (groupe qui chante la phrase, phrase, réponse de l'autre groupe)
COUPLETS = [
    ("TB", "Půj- dem spo- lu do Bet- lé- ma, ", DUJDAJ),
    ("SA", "A ty Jan- ku na píš- ťal- ku, ", "did- li tyd- li did- li tyd- li did- li tyd- li dá! "),
    ("TB", "Za- čni Ku- bo na ty du- dy, ", DUJDAJ),
    ("SA", "A ty My- ši na hous- lič- ky, ", "fid- li šmid- li fid- li šmid- li fid- li šmid- li dá! "),
    ("TB", "A ty Váv- ro, na tu ba- su, ", "brum _ _ _ brum _ _ _ brum _ bru- ma dá! "),
]


def voice(v):
    """v : 0 S, 1 A, 2 T, 3 B -> (notes, paroles)"""
    music, text = [], ""
    men = v >= 2
    hi = v in (0, 2)
    for k, (grp, phrase, rep) in enumerate(COUPLETS):
        sings_phrase = (grp == "TB") == men
        pre = "//" if k else ""
        m2 = [down(p) if men else p for p in PHRASE]
        m3 = [down(p) if men else p for p in (REP_HI if hi else REP_LO)]
        last = down("C5" if hi else "G4") if men else ("C5" if hi else "G4")
        if sings_phrase:
            music += [notes(m2, 2), "r:16"]
            text += pre + phrase
        else:
            music += ["r:16", notes(m3, 1) + f" {last}:4"]
            text += pre + rep
        music.append([R_S, R_A, R_T, R_B][v])
        # ténor : une croche de plus sous « -šku » (m. 4 et 6)
        text += REFRAIN.replace("šku, ", "šku, _ ") if v == 2 else REFRAIN
    return " | ".join(music), text


if __name__ == "__main__":
    parts = [voice(v) for v in range(4)]
    build(
        sys.argv[1],
        "Půjdem spolu do Betléma",
        [(n, parts[i][0]) for i, n in enumerate(["Soprano", "Alto", "Ténor", "Basse"])],
        [parts[0][1]],
        voice_verses={1: [parts[1][1]], 2: [parts[2][1]], 3: [parts[3][1]]},
        tempo=112,
        timesig=(4, 4),
        unit=PPQ // 4,
    )
