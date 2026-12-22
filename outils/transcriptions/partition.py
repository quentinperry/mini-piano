"""Partition chœur + piano transcrite en texte -> MIDI avec paroles + .paroles.txt.

Usage : python3 outils/transcriptions/partition.py <dossier> "public/songs/.../Titre.mid"

<dossier> contient morceau.json, voix.txt et, s'il y a un accompagnement,
piano.txt. Format : .claude/skills/transcrire-partition/FORMAT.md
Exemple complet : outils/transcriptions/lobgesang_02/

Toute incohérence (mesure trop longue ou trop courte, syllabe manquante ou en
trop, liaison sans note) arrête le programme en nommant la mesure.
"""
import json
import os
import re
import struct
import sys
from fractions import Fraction

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from satb import PPQ, meta, vlq  # noqa: E402

SIX = PPQ // 4  # durées comptées en doubles croches
NATUREL = {"c": 0, "d": 2, "e": 4, "f": 5, "g": 7, "a": 9, "b": 11}
ALTERATION = {"n": 0, "#": 1, "##": 2, "-": -1, "--": -2}
HAUTEUR = re.compile(r"([a-g])(n|##?|--?)?(\d)")
NOTE_VOIX = 92
CANAUX = [c for c in range(16) if c != 9]  # le canal 10 est celui des percussions


def duree(s):
    f = Fraction(s)
    return int(f) if f.denominator == 1 else f


def en_vigueur(table, mesure):
    """Dernière valeur d'une table [[mesure, valeur], …] à cette mesure."""
    return [v for m, v in table if m <= mesure][-1]


class Morceau:
    def __init__(self, dossier):
        self.dossier = dossier
        with open(os.path.join(dossier, "morceau.json"), encoding="utf-8") as f:
            self.cfg = c = json.load(f)
        self.levee = duree(str(c.get("levee", 0)))
        self.derniere = c["derniere_mesure"]
        self.premiere = 0 if self.levee else 1
        self.debuts = {0: 0, 1: self.levee}
        for m in range(1, self.derniere + 1):
            num, den = map(int, en_vigueur(c["chiffrage"], m).split("/"))
            self.debuts[m + 1] = self.debuts[m] + duree(str(Fraction(16 * num, den)))
        self.voix = self._lire_voix()
        self.piano = self._lire_piano()

    # ----- repères -----

    def debut(self, mesure):
        return self.debuts[mesure]

    def longueur(self, mesure):
        return self.debuts[mesure + 1] - self.debuts[mesure]

    def mesure_de(self, t):
        return max(m for m in range(self.premiere, self.derniere + 1) if self.debuts[m] <= t)

    def accord(self, s, mesure):
        """« d4f#4b4 » -> hauteurs MIDI, armure appliquée ; « r » -> ()."""
        if s == "r":
            return ()
        assert s and HAUTEUR.sub("", s) == "", f"mesure {mesure} : accord illisible « {s} »"
        k = en_vigueur(self.cfg["armure"], mesure)
        armure = {x: 1 for x in "fcgdaeb"[:k]} if k > 0 else {x: -1 for x in "beadgcf"[:-k]}
        return tuple(NATUREL[l] + (ALTERATION[a] if a else armure.get(l, 0)) + 12 * (int(o) + 1)
                     for l, a, o in HAUTEUR.findall(s))

    def _lignes(self, nom):
        with open(os.path.join(self.dossier, nom), encoding="utf-8") as f:
            for ligne in f:
                ligne = ligne.strip()
                if ligne and not ligne.startswith("#"):
                    yield ligne

    def _numero(self, mot, deja, ou):
        m = int(mot)
        assert self.premiere <= m <= self.derniere, f"{ou} : mesure {m} hors du morceau"
        assert not deja or m > deja[-1], f"{ou} : mesure {m} en double ou dans le désordre"
        deja.append(m)
        return m

    # ----- voix -----

    def _lire_voix(self):
        """{section: [(début, durée, hauteur, (marque, syllabe))]}"""
        sections, cur, deja, nom = {}, None, [], ""
        for ligne in self._lignes("voix.txt"):
            if ligne.startswith("["):
                nom = ligne.strip("[]")
                assert nom not in sections, f"section [{nom}] en double"
                cur, deja = sections.setdefault(nom, []), []
                continue
            musique, _, texte = ligne.partition("|")
            num, *notes = musique.split()
            m = self._numero(num, deja, f"[{nom}]")
            ou = f"[{nom}] mesure {m}"
            syl = re.sub(r" ([!?;:])", r"~\1", texte).split()
            t, marque = self.debut(m), ""
            for tok in notes:
                liee = tok.startswith("+")
                h, d = tok.lstrip("+").split(":")
                d = duree(d)
                if h != "r":
                    (hauteur,) = self.accord(h, m)
                    if liee:
                        assert cur, f"{ou} : liaison sans note ({tok})"
                        s0, d0, h0, x0 = cur[-1]
                        assert h0 == hauteur and s0 + d0 == t, f"{ou} : liaison sans note ({tok})"
                        cur[-1] = (s0, d0 + d, h0, x0)
                    else:
                        while syl and syl[0] in ("/", "//"):
                            marque = syl.pop(0)
                        assert syl, f"{ou} : il manque des syllabes"
                        cur.append((t, d, hauteur, (marque, syl.pop(0))))
                        marque = ""
                t += d
            assert not syl, f"{ou} : syllabes en trop {syl}"
            assert t == self.debut(m + 1), f"{ou} : {t - self.debut(m)} doubles croches au lieu de {self.longueur(m)}"
        return sections

    def pistes(self):
        """[(nom, notes)] : sections enchaînées et transposées à la hauteur réelle."""
        out = []
        for p in self.cfg["pistes"]:
            tr = p.get("transposition", 0)
            notes = [(s, d, h + tr, x) for sec in p["sections"] for s, d, h, x in self.voix[sec]]
            for a, b in zip(notes, notes[1:]):
                assert a[0] + a[1] <= b[0], f"{p['nom']} : sections qui se chevauchent, mesure {self.mesure_de(b[0])}"
            out.append((p["nom"], couper_lignes(notes)))
        return out

    # ----- piano -----

    def _symbole(self, tok, m):
        """Un symbole de piano.txt -> [(liée ?, hauteurs, durée)]"""
        tok, _, fois = tok.partition("*")
        liee = tok.startswith("+")
        tok = tok.lstrip("+")
        ac = lambda s: self.accord(s, m)  # noqa: E731
        if tok.startswith("~"):
            a, b, c = map(ac, tok[1:].split("/"))
            out = [(liee, a, 1), (False, b, 1), (False, (), 1), (False, c, 1)]
        elif tok.endswith(";"):
            x = ac(tok[:-1])
            out = [(liee, x, 3), (False, x, 1)]
        elif ">" in tok:
            x, y = map(ac, tok.split(">"))
            out = [(liee, x, 3), (False, y, 1)]
        else:
            x, d = tok.split(":")
            d = duree(d)
            if x.endswith("!"):
                out = [(False, ac(x[:-1]), 1)] * d
            elif "%" in x:
                x, y = map(ac, x.split("%"))
                out = [(False, x, 0.5), (False, y, 0.5)] * d
            else:
                out = [(liee, ac(x), d)]
        return out * int(fois or 1)

    def _lire_piano(self):
        """[(début, fin, hauteur)] ; une note rejouée coupe la précédente."""
        if not os.path.exists(os.path.join(self.dossier, "piano.txt")):
            return []
        notes, deja = [], []
        for ligne in self._lignes("piano.txt"):
            num, musique = ligne.split(None, 1)
            m = self._numero(num, deja, "piano")
            for flux in (f for main in musique.split("@") for f in main.split("||")):
                t = self.debut(m)
                for liee, hauteurs, d in (e for tok in flux.split() for e in self._symbole(tok, m)):
                    for h in hauteurs:
                        tenue = [n for n in notes if n[2] == h and n[1] == t] if liee else []
                        if tenue:
                            tenue[-1][1] = t + d
                        else:
                            assert not liee, f"piano, mesure {m} : liaison sans note"
                            notes.append([t, t + d, h])
                    t += d
                assert t == self.debut(m + 1), (
                    f"piano, mesure {m} : « {flux.strip()} » dure {t - self.debut(m)} au lieu de {self.longueur(m)}")
        manque = sorted(set(range(self.premiere, self.derniere + 1)) - set(deja))
        assert not manque, f"piano : mesures manquantes {manque}"
        fins = {}
        for s, e, h in notes:
            fins[s, h] = max(e, fins.get((s, h), 0))
        out, suivante = [], {}
        for (s, h), e in sorted(fins.items(), reverse=True):
            out.append((s, min(e, suivante.get(h, e)), h))
            suivante[h] = s
        return out[::-1]


# ---------- sorties ----------

def couper_lignes(notes, largeur=45):
    """Coupe après une virgule les lignes de paroles trop longues pour l'écran."""
    out, taille, virgule = [], 0, False
    for s, d, h, (marque, syl) in notes:
        if marque:
            taille = 0
        elif taille >= largeur and virgule and syl != "_":
            marque, taille = "/", 0
        out.append((s, d, h, (marque, syl)))
        if syl != "_":
            taille += len(syl.rstrip("-")) + (not syl.endswith("-"))
            virgule = syl.endswith(",")
    return out


def piste(ev):
    ev.sort(key=lambda e: (e[0], e[1]))
    out, dernier = b"", 0
    for tick, _, data in ev:
        out += vlq(tick - dernier) + data
        dernier = tick
    out += vlq(0) + meta(0x2F, b"")
    return b"MTrk" + struct.pack(">I", len(out)) + out


def evenements(notes, canal):
    """notes : [(début, fin, hauteur, vélocité)] en doubles croches."""
    ev = [(0, 1, bytes([0xC0 | canal, 0]))]
    for s, e, h, vel in notes:
        a, b = round(s * SIX), round(e * SIX)
        ev.append((a, 3, bytes([0x90 | canal, h, vel])))
        ev.append((b - min(10, (b - a) // 4), 1, bytes([0x80 | canal, h, 0])))
    return ev


def paroles_midi(notes):
    ev = []
    for i, (s, _, _, (marque, syl)) in enumerate(notes):
        if syl == "_":
            continue
        txt = syl.replace("~", " ")
        txt = txt if txt.endswith("-") else txt + " "
        prefixe = "/" if i == 0 else {"": "", "/": "/", "//": "\\"}[marque]
        ev.append((round(s * SIX), 2, meta(5, (prefixe + txt).encode("utf-8"))))
    return ev


def paroles_texte(notes):
    out = ""
    for i, (_, _, _, (marque, syl)) in enumerate(notes):
        if i and marque:
            out = out.rstrip() + ("\n\n" if marque == "//" else "\n")
        if syl == "_":  # note de plus sur la syllabe : « gloi- _ » -> « gloi_- »
            out = out[:-1] + "_-" if out.endswith("-") else out.rstrip() + "_ "
        else:
            out += syl if syl.endswith("-") else syl + " "
    return out.rstrip() + "\n"


def ecrire(mo, chemin):
    c = mo.cfg
    tete = [(0, 0, meta(3, c["titre"].encode("utf-8")))]
    for m, ch in c["chiffrage"]:
        num, den = map(int, ch.split("/"))
        tick = 0 if m <= 1 else round(mo.debut(m) * SIX)
        tete.append((tick, 1, meta(0x58, bytes([num, den.bit_length() - 1, 24, 8]))))
    for m, k in c["armure"]:
        tete.append((0 if m <= 1 else round(mo.debut(m) * SIX), 1, meta(0x59, bytes([k % 256, 0]))))
    for m, bpm in c["tempi"]:
        tete.append((round(mo.debut(m) * SIX), 2, meta(0x51, round(60_000_000 / bpm).to_bytes(3, "big"))))
    pistes, texte = [piste(tete)], [f"# {x}" for x in c["entete_paroles"]]
    voix = mo.pistes()
    for canal, (nom, notes) in zip(CANAUX, voix):
        ev = [(0, 0, meta(3, nom.encode("utf-8")))]
        ev += evenements([(s, s + d, h, NOTE_VOIX) for s, d, h, _ in notes], canal)
        pistes.append(piste(ev + paroles_midi(notes)))
        texte.append(f"\n[{nom}]\n{paroles_texte(notes)}".rstrip())
        print(f"{nom} : {len(notes)} notes")
    if mo.piano:
        nuances = c.get("nuances_piano", [[0, 66]])
        ev = [(0, 0, meta(3, b"Piano"))]
        ev += evenements([(s, e, h, en_vigueur(nuances, mo.mesure_de(s))) for s, e, h in mo.piano], CANAUX[len(voix)])
        pistes.append(piste(ev))
        print(f"Piano : {len(mo.piano)} notes")
    with open(chemin, "wb") as f:
        f.write(b"MThd" + struct.pack(">IHHH", 6, 1, len(pistes), PPQ) + b"".join(pistes))
    with open(os.path.splitext(chemin)[0] + ".paroles.txt", "w", encoding="utf-8") as f:
        f.write("\n".join(texte) + "\n")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    try:
        ecrire(Morceau(sys.argv[1]), sys.argv[2])
    except AssertionError as e:
        sys.exit(f"ERREUR {e}")
