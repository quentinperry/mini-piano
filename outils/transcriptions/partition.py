"""Partition chœur + piano transcrite en texte -> MIDI avec paroles + .paroles.txt.

Usage : python3 outils/transcriptions/partition.py <dossier> [sortie.mid]
Sans second argument, écrit le « fichier » indiqué dans morceau.json.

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

RACINE = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../.."))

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
        self.passages = self._lire_deroule()
        self.voix = self._lire_voix()
        self.voix.update(self._lire_instruments())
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

    # ----- déroulé : ordre dans lequel les mesures écrites sont jouées -----

    def _lire_deroule(self):
        """[(première, dernière, couplet, silence après)]"""
        toutes = [self.premiere, self.derniere]
        out = []
        for p in self.cfg.get("deroule", [{"mesures": toutes}]):
            inconnues = set(p) - {"mesures", "couplet", "silence"}
            assert not inconnues, f"déroulé : clés inconnues {sorted(inconnues)}"
            a, b = p["mesures"]
            assert self.premiere <= a <= b <= self.derniere, f"déroulé : mesures {a}-{b} hors du morceau"
            out.append((a, b, p.get("couplet", 1), duree(str(p.get("silence", 0)))))
        jouees = {m for a, b, _, _ in out for m in range(a, b + 1)}
        oubli = sorted(set(range(self.premiere, self.derniere + 1)) - jouees)
        assert not oubli, f"déroulé : mesures jamais jouées {oubli}"
        return out

    def _enchaine(self, i):
        """Le passage i suit-il le précédent sans saut ni silence ?"""
        return 0 < i < len(self.passages) and self.passages[i - 1][1] + 1 == self.passages[i][0] \
            and not self.passages[i - 1][3]

    def jouer(self):
        """[(indice, première, dernière, couplet, décalage)] : temps joué = temps écrit + décalage."""
        t, out = 0, []
        for i, (a, b, couplet, silence) in enumerate(self.passages):
            out.append((i, a, b, couplet, t - self.debut(a)))
            t += self.debut(b + 1) - self.debut(a) + silence
        return out

    def derouler(self, notes, quoi):
        """Notes (début, durée, …) dans l'ordre joué : [(indice, couplet, décalage, note)]"""
        out = []
        for i, a, b, couplet, dec in self.jouer():
            x, y = self.debut(a), self.debut(b + 1)
            for n in notes:
                s, e = n[0], n[0] + n[1]
                assert not s < x < e or self._enchaine(i), f"{quoi} : note tenue coupée par le saut à la mesure {a}"
                if x <= s < y:
                    assert e <= y or self._enchaine(i + 1), f"{quoi} : note tenue coupée par le saut après la mesure {b}"
                    out.append((i, couplet, dec, n))
        return out

    def table_jouee(self, table):
        """Table [[mesure, valeur], …] -> [(temps joué, valeur)], sans répétition."""
        out = []
        for _, a, b, _, dec in self.jouer():
            for m in range(a, b + 1):
                v = en_vigueur(table, m)
                if not out or out[-1][1] != v:
                    out.append((self.debut(m) + dec, v))
        return out

    # ----- voix -----

    def _syllabes(self, texte, attaques, ou):
        """Une (marque, syllabe) par note attaquée."""
        out, marque = [], ""
        for mot in re.sub(r" ([!?;:])", r"~\1", texte).split():
            if mot in ("/", "//"):
                marque = mot
            else:
                out.append((marque, mot))
                marque = ""
        assert len(out) >= attaques, f"{ou} : il manque des syllabes ({len(out)} pour {attaques} notes)"
        assert len(out) == attaques and not marque, f"{ou} : syllabes en trop {[s for _, s in out[attaques:]] or marque}"
        return out

    def _lire_voix(self):
        """{section: [(début, durée, hauteurs, ((marque, syllabe) par couplet))]}"""
        sections, cur, deja, nom = {}, None, [], ""
        instruments = {x for p in self.cfg["pistes"] if "programme" in p for x in p["sections"]}
        for ligne in self._lignes("voix.txt"):
            if ligne.startswith("["):
                nom = ligne.strip("[]")
                assert nom not in sections, f"section [{nom}] en double"
                cur, deja = sections.setdefault(nom, []), []
                continue
            musique, *textes = ligne.split("|")
            num, *notes = musique.split()
            m = self._numero(num, deja, f"[{nom}]")
            ou = f"[{nom}] mesure {m}"
            attaques = sum(not n.startswith(("r:", "+")) for n in notes)
            if nom in instruments:
                assert not textes, f"{ou} : paroles sous un instrument"
                textes = [" ".join("_" * attaques)]
            couplets = [self._syllabes(x, attaques, f"{ou}, couplet {i}" if len(textes) > 1 else ou)
                        for i, x in enumerate(textes or [""], 1)]
            voulus = {c for a, b, c, _ in self.passages if a <= m <= b}
            assert len(couplets) == 1 or voulus <= set(range(1, len(couplets) + 1)), (
                f"{ou} : {len(couplets)} couplets écrits, le déroulé demande {sorted(voulus)}")
            assert len(couplets) == 1 or len(couplets) <= max(voulus), (
                f"{ou} : {len(couplets)} couplets écrits, le déroulé s'arrête au {max(voulus)}")
            paroles = iter(zip(*couplets))
            t = self.debut(m)
            for tok in notes:
                liee = tok.startswith("+")
                h, d = tok.lstrip("+").split(":")
                d = duree(d)
                if h != "r":
                    hauteurs = self.accord(h, m)
                    if liee:
                        assert cur, f"{ou} : liaison sans note ({tok})"
                        s0, d0, h0, x0 = cur[-1]
                        assert h0 == hauteurs and s0 + d0 == t, f"{ou} : liaison sans note ({tok})"
                        cur[-1] = (s0, d0 + d, h0, x0)
                    else:
                        cur.append((t, d, hauteurs, next(paroles)))
                t += d
            assert t == self.debut(m + 1), f"{ou} : {t - self.debut(m)} doubles croches au lieu de {self.longueur(m)}"
        return sections

    def _lire_instruments(self):
        """instruments.txt (facultatif) -> {section: notes}, chaque note placée par sa position dans la mesure."""
        if not os.path.exists(os.path.join(self.dossier, "instruments.txt")):
            return {}
        sections, deja, nom = {}, [], ""
        for ligne in self._lignes("instruments.txt"):
            if ligne.startswith("["):
                nom, deja = ligne.strip("[]"), []
                assert nom not in sections and nom not in self.voix, f"section [{nom}] en double"
                sections[nom] = []
                continue
            num, *notes = ligne.split()
            m = self._numero(num, deja, f"[{nom}]")
            for tok in notes:
                position, note = tok.split("@")
                h, d = note.split(":")
                position, d = duree(position), duree(d)
                assert 0 <= position < self.longueur(m) and d > 0, f"[{nom}] mesure {m} : {tok} hors de la mesure"
                sections[nom].append((self.debut(m) + position, d, self.accord(h, m), (("", "_"),)))
        for notes in sections.values():
            notes.sort(key=lambda n: n[0])
        return sections

    def pistes(self):
        """[(nom, notes)] telles qu'écrites : sections enchaînées, à la hauteur réelle."""
        out = []
        for p in self.cfg["pistes"]:
            tr = p.get("transposition", 0)
            notes = [(s, d, tuple(q + tr for q in h), x) for sec in p["sections"] for s, d, h, x in self.voix[sec]]
            for a, b in zip(notes, notes[1:]):
                assert "programme" in p or a[0] + a[1] <= b[0], f"{p['nom']} : sections qui se chevauchent, mesure {self.mesure_de(b[0])}"
            out.append((p["nom"], notes))
        return out

    def pistes_jouees(self):
        """[(nom, notes)] dans l'ordre joué, chaque note avec sa (marque, syllabe)."""
        out = []
        for nom, notes in self.pistes():
            jouees, avant = [], None
            for i, couplet, dec, (s, d, h, x) in self.derouler(notes, nom):
                marque, syl = x[0] if len(x) == 1 else x[couplet - 1]
                if avant is not None and i != avant and not self._enchaine(i):
                    marque = "//"
                avant = i
                jouees.append((s + dec, d, h, (marque, syl)))
            out.append((nom, couper_lignes(jouees)))
        return out

    def piano_joue(self):
        """[(début, fin, hauteur, vélocité)] dans l'ordre joué."""
        nuances = self.cfg.get("nuances_piano", [[0, 66]])
        tr = self.cfg.get("accompagnement", {}).get("transposition", 0)
        return [(s + dec, s + d + dec, h + tr, en_vigueur(nuances, self.mesure_de(s)))
                for _, _, dec, (s, d, h) in self.derouler([(s, e - s, h) for s, e, h in self.piano], "piano")]

    def instrument_joue(self, p):
        """[(début, fin, hauteur, vélocité)] d'une piste d'instrument, dans l'ordre joué."""
        nuances, tr = p.get("nuances", [[0, 66]]), p.get("transposition", 0)
        notes = [n for sec in p["sections"] for n in self.voix[sec]]
        return [(s + dec, s + d + dec, q + tr, en_vigueur(nuances, self.mesure_de(s)))
                for _, _, dec, (s, d, h, _) in self.derouler(notes, p["nom"]) for q in h]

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


def evenements(notes, canal, programme=0):
    """notes : [(début, fin, hauteur, vélocité)] en doubles croches."""
    ev = [(0, 1, bytes([0xC0 | canal, programme]))]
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
    for s, ch in mo.table_jouee(c["chiffrage"]):
        num, den = map(int, ch.split("/"))
        tete.append((round(s * SIX), 1, meta(0x58, bytes([num, den.bit_length() - 1, 24, 8]))))
    for s, k in mo.table_jouee(c["armure"]):
        tete.append((round(s * SIX), 1, meta(0x59, bytes([k % 256, 0]))))
    for s, bpm in mo.table_jouee(c["tempi"]):
        tete.append((round(s * SIX), 2, meta(0x51, round(60_000_000 / bpm).to_bytes(3, "big"))))
    pistes, texte = [piste(tete)], [f"# {x}" for x in c["entete_paroles"]]
    voix = mo.pistes_jouees()
    for canal, (nom, notes), p in zip(CANAUX, voix, c["pistes"]):
        ev = [(0, 0, meta(3, nom.encode("utf-8")))]
        if "programme" in p:
            pistes.append(piste(ev + evenements(mo.instrument_joue(p), canal, p["programme"])))
            print(f"{nom} : {len(notes)} notes, instrument")
            continue
        ev += evenements([(s, s + d, q, NOTE_VOIX) for s, d, h, _ in notes for q in h], canal)
        pistes.append(piste(ev + paroles_midi(notes)))
        texte.append(f"\n[{nom}]\n{paroles_texte(notes)}".rstrip())
        print(f"{nom} : {len(notes)} notes")
    if mo.piano:
        acc = c.get("accompagnement", {})
        nom = acc.get("nom", "Piano")
        ev = [(0, 0, meta(3, nom.encode("utf-8")))]
        ev += evenements(mo.piano_joue(), CANAUX[len(voix)], acc.get("programme", 0))
        pistes.append(piste(ev))
        print(f"{nom} : {len(mo.piano)} notes")
    with open(chemin, "wb") as f:
        f.write(b"MThd" + struct.pack(">IHHH", 6, 1, len(pistes), PPQ) + b"".join(pistes))
    with open(os.path.splitext(chemin)[0] + ".paroles.txt", "w", encoding="utf-8") as f:
        f.write("\n".join(texte) + "\n")


if __name__ == "__main__":
    if len(sys.argv) not in (2, 3):
        sys.exit(__doc__)
    try:
        morceau = Morceau(sys.argv[1])
        ecrire(morceau, sys.argv[2] if len(sys.argv) == 3 else os.path.join(RACINE, morceau.cfg["fichier"]))
    except AssertionError as e:
        sys.exit(f"ERREUR {e}")
