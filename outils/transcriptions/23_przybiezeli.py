"""Przybieżeli do Betlejem (partoche du chœur, n° 23) -> MIDI SATB avec paroles.

Usage : python3 outils/transcriptions/23_przybiezeli.py "public/songs/Chants de Noël/23 - Przybieżeli do Betlejem.mid"

Fa majeur, 2/4. Couplet (m. 1-4, chanté deux fois) puis refrain « Chwała na
wysokości » (m. 5-12, chanté deux fois), trois couplets. Transcrit depuis la
partition nette du canvas « Chœur de Noël… » (la page 16 du PDF est floue).
Durées en croches ; "r" = silence.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from satb import build  # noqa: E402

VS = "F4:1 E4:1 F4:1 G4:1 | A4:1 G4:1 A4:1 Bb4:1 | C5:2 D5:2 | C5:2 r:2"
VA = "F4:1 E4:1 F4:1 G4:1 | F4:1 E4:1 F4:1 G4:1 | A4:1 G4:1 F4:1 E4:1 | F4:2 r:2"
VT = "A3:1 G3:1 A3:1 Bb3:1 | A3:1 G3:1 A3:1 Bb3:1 | C4:2 Bb3:2 | A3:2 r:2"
VB = "A3:1 G3:1 A3:1 Bb3:1 | F3:1 E3:1 F3:1 G3:1 | F3:1 E3:1 D3:1 C3:1 | F3:2 r:2"

RS = ("F5:2 C5:1 C5:1 | D5:1 C5:1 Bb4:1 A4:1 | Bb4:2 C5:1 E5:1 | C5:1 Bb4:1 A4:1 G4:1 | "
      "A4:2 Bb4:2 | D5:4 | A4:2 G4:2 | F4:4")
RA = ("A4:2 G4:1 A4:1 | Bb4:1 A4:1 G4:1 F4:1 | E4:2 G4:1 F4:1 | E4:1 C4:1 D4:1 F4:1 | "
      "G4:1 A4:1 F4:1 E4:1 | F4:4 | G4:2 F4:1 E4:1 | F4:4")
RT = "C4:4 | C4:4 | C4:4 | C4:4 | C4:2 D4:2 | C4:2 D4:2 | C4:1 Bb3:1 Bb3:2 | A3:4"
RB = "F3:4 | F3:4 | C3:4 | C3:4 | F3:1 E3:1 D3:1 C3:1 | Bb2:2 C3:2 | C3:1 D3:1 E3:1 C3:1 | F3:4"

REF = "Chwa- ła na wy- so- ko- ści, chwa- ła na wy- so- ko- ści, a po- kój na zie- mi. "
COUPLETS = [
    ("Przy- bie- że- li do Be- tle- jem pa- ste- rze, ",
     "gra- ją sko- cznie dzie- cią- tecz- ku na li- rze. "),
    ("A- nioł Pań- ski sam o- gło- sił te dzi- wy, ",
     "któ- rych o- ni nie sły- sze- li, jak ży- wi. "),
    ("My go tak- że Bo- giem, Zbaw- cą już zna- my, ",
     "I~z ca- łe- go ser- ca wszyst- ko ko- cha- my. "),
]

if __name__ == "__main__":
    build(
        sys.argv[1],
        "Przybieżeli do Betlejem",
        [("Soprano", " | ".join([VS, VS, RS, RS])), ("Alto", " | ".join([VA, VA, RA, RA])),
         ("Ténor", " | ".join([VT, VT, RT, RT])), ("Basse", " | ".join([VB, VB, RB, RB]))],
        [a + b + REF + REF for a, b in COUPLETS],
        line_starts={11, 29, 36, 49, 56},
        para_starts={22, 42},
        tempo=112,
        timesig=(2, 4),
        gap=4,
    )
