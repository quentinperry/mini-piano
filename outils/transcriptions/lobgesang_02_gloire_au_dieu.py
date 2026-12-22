"""Mendelssohn, Lobgesang op. 52, n° 2 « Gloire au Dieu tout-puissant »
(réduction chant et piano, version française) -> MIDI SATB + piano, avec paroles.

Usage : python3 outils/transcriptions/lobgesang_02_gloire_au_dieu.py \\
          "public/songs/Mendelssohn/<dossier>/02 - ... (chœur et piano).mid"
Écrit le MIDI et, à côté, le fichier .paroles.txt.

Si bémol majeur, 4/4, 185 mesures précédées d'une levée d'une noire.
La musique est dans lobgesang_02/voix.txt et lobgesang_02/piano.txt.

Hauteurs : lettre + altération éventuelle + octave. L'armure est appliquée :
« b4 » = si bémol, « bn4 » = si bécarre, « a-4 » = la bémol, « f#4 » = fa dièse.
Durées en doubles croches ; « r » = silence ; « + » en tête = note liée à la
précédente.

voix.txt : « mesure notes | syllabes », une syllabe par note attaquée ;
« _ » = syllabe tenue, « ~ » = élision, tiret final = le mot continue,
« / » = nouvelle ligne, « // » = nouveau paragraphe. Une mesure absente est un
silence, une mesure courte est complétée par des silences.

piano.txt : « mesure main droite @ main gauche », voix superposées séparées
par « || ». Un accord s'écrit collé (« d4f4b4:4 »). Abréviations :
  X;      X:3 X:1            X>Y   X:3 Y:1
  ~A/B/C  A:1 B:1 r:1 C:1    X!:n  X répété en doubles croches (barres de trémolo)
  X%Y:n   X et Y alternés en triples croches          T*k   T joué k fois
"""
import os
import re
import struct
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from satb import PPQ, meta, vlq  # noqa: E402

DATA = os.path.join(HERE, "lobgesang_02")
TITLE = "Lobgesang, n° 2 - Gloire au Dieu tout-puissant"
SIX = PPQ // 4
BAR = 16
PICKUP = 4
LAST = 185

TEMPI = [(0, 100), (32, 108), (50, 132), (139, 104)]
# (mesure, vélocité) d'après les nuances de la réduction
PIANO_DYN = [(0, 48), (8, 58), (13, 66), (17, 78), (140, 46), (144, 70), (145, 52), (154, 68), (156, 50),
             (160, 72), (162, 50), (168, 72), (170, 46), (172, 66), (174, 50), (178, 72), (179, 52),
             (180, 72), (181, 52), (182, 72), (183, 60), (184, 50), (185, 40)]
VOICE_VEL = 92

STEP = {"c": 0, "d": 2, "e": 3, "f": 5, "g": 7, "a": 9, "b": 10}
NATURAL = {"e": 4, "b": 11}
PITCH = re.compile(r"([a-g])([n#-]?)(\d)")

# piste -> (sections de voix.txt à enchaîner, transposition)
VOICES = [
    ("Soprano solo", ("SOLO",), 0),
    ("Soprano I", ("S", "S1"), 0),
    ("Soprano II", ("S", "S2"), 0),
    ("Alto I", ("A", "A1"), 0),
    ("Alto II", ("A", "A2"), 0),
    ("Ténor", ("T",), -12),
    ("Basse", ("B",), 0),
]


def chord(s):
    if s == "r":
        return ()
    assert PITCH.sub("", s) == "", f"accord illisible : {s}"
    out = []
    for letter, acc, octave in PITCH.findall(s):
        n = STEP[letter]
        if acc in ("n", "#"):
            n = NATURAL.get(letter, n) + (acc == "#")
        elif acc == "-" and letter not in NATURAL:
            n -= 1
        out.append(n + 12 * (int(octave) + 1))
    return tuple(out)


def bar_start(bar):
    return 0 if bar == 0 else PICKUP + (bar - 1) * BAR


def bar_len(bar):
    return BAR if bar else PICKUP


def lines(name):
    with open(os.path.join(DATA, name), encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if line and not line.startswith("#"):
                yield line


# ---------- voix ----------

def load_voices():
    """{section: [(début, durée, hauteur, syllabe)]}, durées en doubles croches."""
    sections, cur = {}, None
    for line in lines("voix.txt"):
        if line.startswith("["):
            cur = sections.setdefault(line.strip("[]"), [])
            continue
        music, _, text = line.partition("|")
        bar, *toks = music.split()
        bar = int(bar)
        syl = re.sub(r" ([!?;:])", r"~\1", text).split()
        t = bar_start(bar)
        mark = ""
        for tok in toks:
            tied = tok.startswith("+")
            p, d = tok.lstrip("+").split(":")
            d = int(d)
            if p != "r":
                (pitch,) = chord(p)
                if tied:
                    s0, d0, p0, x0 = cur[-1]
                    assert p0 == pitch and s0 + d0 == t, f"mesure {bar} : liaison sans note ({tok})"
                    cur[-1] = (s0, d0 + d, p0, x0)
                else:
                    while syl and syl[0] in ("/", "//"):
                        mark = syl.pop(0)
                    assert syl, f"mesure {bar} : il manque des syllabes"
                    cur.append((t, d, pitch, (mark, syl.pop(0))))
                    mark = ""
            t += d
        assert not syl, f"mesure {bar} : syllabes en trop {syl}"
        assert t <= bar_start(bar + 1), f"mesure {bar} : trop longue"
    return sections


# ---------- piano ----------

def expand(tok):
    """Un symbole de piano.txt -> [(liée ?, hauteurs, durée)]."""
    tok, _, times = tok.partition("*")
    tied = tok.startswith("+")
    tok = tok.lstrip("+")
    if tok.startswith("~"):
        a, b, c = map(chord, tok[1:].split("/"))
        out = [(tied, a, 1), (False, b, 1), (False, (), 1), (False, c, 1)]
    elif tok.endswith(";"):
        x = chord(tok[:-1])
        out = [(tied, x, 3), (False, x, 1)]
    elif ">" in tok:
        x, y = map(chord, tok.split(">"))
        out = [(tied, x, 3), (False, y, 1)]
    else:
        x, d = tok.split(":")
        d = int(d)
        if x.endswith("!"):
            out = [(False, chord(x[:-1]), 1)] * d
        elif "%" in x:
            x, y = map(chord, x.split("%"))
            out = [(False, x, 0.5), (False, y, 0.5)] * d
        else:
            out = [(tied, chord(x), d)]
    return out * int(times or 1)


def load_piano():
    """[(début, fin, hauteur)] ; une note rejouée coupe la précédente."""
    notes = []  # [début, fin, hauteur]
    seen = set()
    for line in lines("piano.txt"):
        bar, music = line.split(None, 1)
        bar = int(bar)
        seen.add(bar)
        for hand in music.split("@"):
            for stream in hand.split("||"):
                t = bar_start(bar)
                for tied, pitches, d in (e for tok in stream.split() for e in expand(tok)):
                    for p in pitches:
                        held = [n for n in notes if n[2] == p and n[1] == t] if tied else []
                        if held:
                            held[-1][1] = t + d
                        else:
                            assert not tied, f"mesure {bar} : liaison sans note"
                            notes.append([t, t + d, p])
                    t += d
                assert t == bar_start(bar + 1) if bar else t == PICKUP, (
                    f"piano, mesure {bar} : « {stream.strip()} » dure {t - bar_start(bar)}")
    assert seen == set(range(LAST + 1)), "mesures de piano manquantes"
    best = {}
    for s, e, p in notes:
        best[s, p] = max(e, best.get((s, p), 0))
    out, following = [], {}
    for (s, p), e in sorted(best.items(), reverse=True):
        out.append((s, min(e, following.get(p, e)), p))
        following[p] = s
    return out[::-1]


# ---------- sorties ----------

def track(events):
    events.sort(key=lambda e: (e[0], e[1]))
    out, last = b"", 0
    for tick, _, data in events:
        out += vlq(tick - last) + data
        last = tick
    out += vlq(0) + meta(0x2F, b"")
    return b"MTrk" + struct.pack(">I", len(out)) + out


def note_events(notes, ch, program):
    """notes : [(début, fin, hauteur, vélocité)] en doubles croches."""
    ev = [(0, 1, bytes([0xC0 | ch, program]))]
    for s, e, p, vel in notes:
        a, b = round(s * SIX), round(e * SIX)
        ev.append((a, 3, bytes([0x90 | ch, p, vel])))
        ev.append((b - min(10, (b - a) // 4), 1, bytes([0x80 | ch, p, 0])))
    return ev


def wrap(notes, width=45):
    """Coupe après une virgule les lignes de paroles trop longues pour l'écran."""
    out, size, after_comma = [], 0, False
    for s, d, p, (mark, syl) in notes:
        if mark:
            size = 0
        elif size >= width and after_comma and syl != "_":
            mark, size = "/", 0
        out.append((s, d, p, (mark, syl)))
        if syl != "_":
            size += len(syl.rstrip("-")) + (not syl.endswith("-"))
            after_comma = syl.endswith(",")
    return out


def lyric_events(notes):
    ev = []
    for i, (s, _, _, (mark, syl)) in enumerate(notes):
        if syl == "_":
            continue
        txt = syl.replace("~", " ")
        txt = txt if txt.endswith("-") else txt + " "
        prefix = "/" if i == 0 else {"": "", "/": "/", "//": "\\"}[mark]
        ev.append((s * SIX, 2, meta(5, (prefix + txt).encode("utf-8"))))
    return ev


def lyric_text(notes):
    out = ""
    for i, (_, _, _, (mark, syl)) in enumerate(notes):
        if i and mark:
            out = out.rstrip() + ("\n\n" if mark == "//" else "\n")
        if syl == "_":  # note de plus sur la syllabe : « gloi- _ » -> « gloi_- »
            out = out[:-1] + "_-" if out.endswith("-") else out.rstrip() + "_ "
        else:
            out += syl if syl.endswith("-") else syl + " "
    return out.rstrip() + "\n"


def velocity(bar):
    return [v for b, v in PIANO_DYN if b <= bar][-1]


def main(path):
    voix = load_voices()
    head = [(0, 0, meta(3, TITLE.encode("utf-8"))), (0, 1, meta(0x58, bytes([4, 2, 24, 8]))),
            (0, 1, meta(0x59, bytes([0x100 - 2, 0])))]
    head += [(bar_start(b) * SIX, 2, meta(0x51, round(60_000_000 / bpm).to_bytes(3, "big"))) for b, bpm in TEMPI]
    tracks = [track(head)]
    texte = ["# Mendelssohn, Lobgesang op. 52, n° 2 — Gloire au Dieu tout-puissant (chœur et piano)",
             "# Paroles françaises de la réduction chant et piano, une syllabe par note du MIDI.",
             "# Fichier produit par outils/transcriptions/lobgesang_02_gloire_au_dieu.py.",
             "# « _ » = la syllabe tient une note de plus ; « ~ » = élision (deux syllabes sur une note)."]
    for ch, (name, sections, transpose) in enumerate(VOICES):
        notes = wrap([n for s in sections for n in voix[s]])
        ev = [(0, 0, meta(3, name.encode("utf-8")))]
        ev += note_events([(s, s + d, p + transpose, VOICE_VEL) for s, d, p, _ in notes], ch, 0)
        tracks.append(track(ev + lyric_events(notes)))
        texte.append(f"\n[{name}]\n{lyric_text(notes)}".rstrip())
        print(f"{name} : {len(notes)} notes")
    piano = load_piano()
    ev = [(0, 0, meta(3, b"Piano"))]
    ev += note_events([(s, e, p, velocity(0 if s < PICKUP else int((s - PICKUP) // BAR) + 1)) for s, e, p in piano],
                      len(VOICES), 0)
    tracks.append(track(ev))
    print(f"Piano : {len(piano)} notes")
    with open(path, "wb") as f:
        f.write(b"MThd" + struct.pack(">IHHH", 6, 1, len(tracks), PPQ) + b"".join(tracks))
    with open(os.path.splitext(path)[0] + ".paroles.txt", "w", encoding="utf-8") as f:
        f.write("\n".join(texte) + "\n")


if __name__ == "__main__":
    main(sys.argv[1])
