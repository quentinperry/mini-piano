"""Twelve Days of Christmas (partoche du chœur, n° 12) -> MIDI SATB avec paroles.

Usage : python3 outils/transcriptions/12_twelve_days.py "public/songs/Chants de Noël/12 - Twelve Days of Christmas.mid"

Fa majeur. Chant cumulatif : chaque couplet « On the … day of Christmas, my
true love sent to me » (tutti) énumère les cadeaux du jour n jusqu'au
premier, chacun chanté par le pupitre indiqué sur la partoche :
12 S/A, 11 T/B, 10 S, 9 A, 8 T, 7 B, 6 S (mesure à 3/4 « C G A Bb G »),
5 tutti (« Five golden rings »), 4 A, 3 T, 2 B, 1 S (« And a partridge… »),
le dernier couplet finissant tutti (2e fin, rit.).
Ténors à la hauteur réelle. Durées en croches ; "r" = silence.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from satb import build  # noqa: E402

V = ["S", "A", "T", "B"]
ORD = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh",
       "eighth", "ninth", "tenth", "eleventh", "twelfth"]
ORD_SYL = {"seventh": "sev~enth", "eleventh": "e~lev~enth"}

INTRO = {
    "S": "C4:2 F4:1 F4:1 F4:2 E4:1 F4:1 | G4:1 A4:1 Bb4:1 G4:1 A4:4",
    "A": "C4:2 C4:1 C4:1 D4:2 D4:1 D4:1 | D4:1 D4:1 E4:1 E4:1 F4:4",
    "T": "A3:2 A3:1 A3:1 A3:2 A3:1 A3:1 | Bb3:1 Bb3:1 G3:1 G3:1 A3:4",
    "B": "F3:2 F3:1 F3:1 D3:2 D3:1 D3:1 | Bb2:1 Bb2:1 C3:1 C3:1 F3:4",
}
GIFT_HI = "C5:2 G4:1 A4:1 Bb4:1 G4:1"
GIFT_LO = "C4:2 G3:1 A3:1 Bb3:1 G3:1"
GIFTS = {  # jour : (pupitres, paroles)
    12: ("SA", "Twelve drum- mers drum- ming, "),
    11: ("TB", "E~lev~en pi- pers pi- ping, "),
    10: ("S", "Ten lords- a- leap- ing, "),
    9: ("A", "Nine la- dies dan- cing, "),
    8: ("T", "Eight maids- a- milk- ing, "),
    7: ("B", "Sev~en swans- a- swim- ming, "),
    6: ("S", "Six geese- a- lay- ing, "),
}
FIVE = {
    "S": ("C5:4 D5:2 B4:2 | C5:8", "Five gold- en rings, "),
    "A": ("F4:4 G4:2 G4:2 | G4:8", "Five gold- en rings, "),
    "T": ("A3:4 B3:2 D4:2 | E4:8", "Five gold- en rings, "),
    "B": ("F3:2 E3:2 D3:2 G3:2 | C3:8", "Five _ gold- en rings, "),
}
FOUR = ("A", "C5:1 Bb4:1 A4:1 G4:1 F4:2", "Four _ call- ing birds, ")
THREE = ("T", "Bb3:2 D3:2 F3:2", "Three French hens, ")
TWO = ("B", "G3:1 F3:1 E3:1 D3:1 C3:2 r:2", "Two _ tur- tle doves, ")
# 1re fin : « And a partridge in a pear tree » au soprano, puis « On the » (tous)
PARTRIDGE_S = ("A4:1 Bb4:1 | C5:2 D5:1 Bb4:1 A4:1 F4:1 G4:2 | F4:6",
               "Par- tridge in a pear tree. _ ")
# 2e fin (dernier couplet), tutti
FINAL = {
    "S": ("r:6 A4:1 Bb4:1 | C5:2 D5:1 Bb4:1 A4+C5:1 F4+D5:1 G4+E5:2 | F4+F5:8",
          "And a Par- tridge in a pear tree. _ "),
    "A": ("r:6 F4:1 G4:1 | F#4:2 F4:1 D4:1 D4:1 D4:1 E4:2 | C4:8",
          "And a Par- tridge in a pear tree. _ "),
    "T": ("r:6 C4:1 C4:1 | A3:2 A3:1 Bb3:1 Bb3:1 D4:1 Bb3+G4:2 | A3+F4:8",
          "And a Par- tridge in a pear tree. _ "),
    "B": ("G3:1 F3:1 E3:1 D3:1 C3:2 F3:1 E3:1 | D3:2 D3:1 D3:1 G3:1 Bb2:1 C3:2 | F3:8",
          "Two _ tur- tle doves, and a Par- tridge in a pear tree. _ "),
}


def rests(e):
    return f"r:{e}"


def voice(v):
    music, text = [], ""
    music.append("r:6 C4:1 C4:1")          # levée « On the »
    for n in range(1, 13):
        last = n == 12
        d = ORD_SYL.get(ORD[n - 1], ORD[n - 1])
        music.append(INTRO[v])
        text += ("//" if n > 1 else "") + f"On the {d} day of Christ- mas, my true love sent to me: "
        for g in range(n, 5, -1):          # cadeaux 12 … 6 (mesures à 3/4)
            who, words = GIFTS[g]
            if v in who:
                music.append(GIFT_HI if v in "SA" else GIFT_LO)
                text += "/" + words
            else:
                music.append(rests(6))
        if n >= 5:
            m, words = FIVE[v]
            music.append(m)
            text += "/" + words
        for who, m, words, k in [(FOUR[0], FOUR[1], FOUR[2], 4), (THREE[0], THREE[1], THREE[2], 3)]:
            if n >= k:
                if v == who:
                    music.append(m)
                    text += "/" + words
                else:
                    music.append(rests(6))
        if last:
            m, words = FINAL[v]
            music.append(m)
            text += "/" + words
            continue
        # 1re fin
        if n >= 2 and v == "B":
            music.append(TWO[1])
            text += "/" + TWO[2]
        elif v == "S":
            music.append("r:6")
        else:
            music.append(rests(8))
        if v == "S":
            m, words = PARTRIDGE_S
            music.append(m + " C4:1 C4:1")
            text += "/" + ("And a " if n >= 2 else "A _ ") + words
        else:
            music.append("r:8 | r:6 C4:1 C4:1")
    return " | ".join(music), text


if __name__ == "__main__":
    parts = {v: voice(v) for v in V}
    build(
        sys.argv[1],
        "Twelve Days of Christmas",
        [(n, parts[v][0]) for v, n in zip(V, ["Soprano", "Alto", "Ténor", "Basse"])],
        [parts["S"][1]],
        voice_verses={1: [parts["A"][1]], 2: [parts["T"][1]], 3: [parts["B"][1]]},
        tempo=90,
        timesig=(4, 4),
    )
