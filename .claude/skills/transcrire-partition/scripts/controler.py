"""Contrôle musical d'une transcription : liste les endroits à relire.

  controler.py <dossier> [--mesures 34-70] [--ref autre.mid [--decalage D] [--piste "Alto I=Alto 1"]…]

Sans référence : silences, sauts et ambitus de chaque voix ; notes chantées
absentes du piano au même temps (une réduction double presque toujours le chœur).
Avec --ref (autre MIDI du même morceau) : hauteurs et attaques des voix, puis
notes du piano étrangères à l'harmonie de la référence. Les pistes sont
appariées par nom ; --decalage D : la mesure 1 commence D doubles croches plus
tard dans la référence (cherché automatiquement par défaut).

Chaque ligne est un endroit à relire sur la partition, pas une faute prouvée.
Dépendance : mido (seulement avec --ref).
"""
import argparse
import os
import sys

RACINE = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../.."))
sys.path.insert(0, os.path.join(RACINE, "outils/transcriptions"))
from partition import Morceau  # noqa: E402

NOMS = "do do# ré mib mi fa fa# sol lab la sib si".split()
AMBITUS = {"soprano": (57, 84), "alto": (52, 77), "tenor": (45, 72), "ténor": (45, 72), "basse": (38, 67)}


def nom(h):
    return f"{NOMS[h % 12]}{h // 12 - 1}"


def classes(notes, a, b):
    return {h % 12 for s, e, h in notes if s < b - 0.3 and e > a + 0.3}


def temps(mo, mesures):
    for m in mesures:
        a, n = mo.debut(m), 1
        while a < mo.debut(m + 1):
            yield m, n, a, min(a + 4, mo.debut(m + 1))
            a, n = a + 4, n + 1


def dire(ensemble):
    return " ".join(NOMS[c] for c in sorted(ensemble))


def seul(mo, voix, mesures):
    print("== Voix : silences, ambitus, sauts")
    for nom_v, notes in voix:
        chantees = {m for s, d, _, _ in notes for m in mesures if s < mo.debut(m + 1) and s + d > mo.debut(m)}
        blancs, vide = [], [m for m in mesures if m not in chantees]
        for m in vide:
            if blancs and blancs[-1][1] == m - 1:
                blancs[-1][1] = m
            else:
                blancs.append([m, m])
        print(f"{nom_v} : mesures vides {', '.join(f'{a}-{b}' if a != b else str(a) for a, b in blancs) or 'aucune'}")
        bas, haut = next((v for k, v in AMBITUS.items() if k in nom_v.lower()), (0, 127))
        prec = None
        for s, d, h, _ in notes:
            m = mo.mesure_de(s)
            if m in mesures:
                if not bas <= h <= haut:
                    print(f"  mesure {m} : {nom(h)} hors de l'ambitus habituel")
                if prec and abs(h - prec[1]) > 12 and s == prec[0]:
                    print(f"  mesure {m} : saut {nom(prec[1])} -> {nom(h)}")
            prec = (s + d, h)
    if mo.piano:
        print("== Notes chantées absentes du piano au même temps")
        for m, n, a, b in temps(mo, mesures):
            piano = classes(mo.piano, a, b)
            for nom_v, notes in voix:
                x = classes([(s, s + d, h) for s, d, h, _ in notes if d >= 2], a, b) - piano
                if x and piano:
                    print(f"mesure {m} temps {n} : {nom_v} {dire(x)} | piano {dire(piano)}")


def lire_ref(chemin):
    import mido
    mid = mido.MidiFile(chemin)
    pistes = []
    for t in mid.tracks:
        tick, ouvertes, notes = 0, {}, []
        for x in t:
            tick += x.time
            if x.type == "note_on" and x.velocity:
                ouvertes.setdefault(x.note, []).append(tick)
            elif x.type in ("note_on", "note_off") and ouvertes.get(x.note):
                s = ouvertes[x.note].pop(0)
                notes.append((s * 4 / mid.ticks_per_beat, tick * 4 / mid.ticks_per_beat, x.note))
        nom_t = t.name
        try:
            nom_t = nom_t.encode("latin-1").decode("utf-8")
        except (UnicodeEncodeError, UnicodeDecodeError):
            pass
        pistes.append((nom_t, sorted(notes)))
    return pistes


def avec_ref(mo, voix, mesures, a):
    ref = lire_ref(a.ref)
    noms = dict(x.split("=", 1) for x in a.piste)
    paires = []
    for nom_v, notes in voix:
        cible = noms.get(nom_v, nom_v)
        r = [n for t, n in ref if t == cible and n]
        if r:
            paires.append((nom_v, notes, r[0]))
        else:
            print(f"! pas de piste « {cible} » dans la référence ; pistes : {[t for t, n in ref if n]}")
    if not paires:
        sys.exit("Aucune piste commune : préciser --piste \"Nom ici=Nom dans la référence\".")

    def accord(dec):
        return sum(len({(round(s), h) for s, _, h, _ in n} & {(round(s - dec), h) for s, _, h in r}) for _, n, r in paires)

    base = mo.debut(1)
    dec = a.decalage - base if a.decalage is not None else max(range(-128, 129), key=lambda d: (accord(d), -abs(d)))
    total = sum(len(n) for _, n, _ in paires)
    print(f"== Référence : décalage {dec + base}, {accord(dec)}/{total} notes chantées identiques (attaque et hauteur)")
    print("== Hauteurs différentes à la même attaque ; + seulement ici ; - seulement dans la référence")
    for nom_v, notes, r in paires:
        for m in mesures:
            deb, fin = mo.debut(m), mo.debut(m + 1)
            ici = {round(float(s - deb), 1): h for s, _, h, _ in notes if deb <= s < fin}
            la = {round(s - dec - deb, 1): h for s, _, h in r if deb - 0.05 <= s - dec < fin - 0.05}
            for t in list(la):  # attaques jouées légèrement en avance ou en retard
                proche = [u for u in ici if abs(u - t) <= 0.3]
                if proche and t not in ici:
                    la[proche[0]] = la.pop(t)
            x = [f"{t:g}:{nom(ici[t])}≠{nom(la[t])}" for t in sorted(ici.keys() & la.keys()) if ici[t] != la[t]]
            x += [f"+{t:g}:{nom(ici[t])}" for t in sorted(ici.keys() - la.keys())]
            x += [f"-{t:g}:{nom(la[t])}" for t in sorted(la.keys() - ici.keys())]
            if x:
                print(f"mesure {m} {nom_v} : {'  '.join(x)}")
    if mo.piano:
        print("== Piano : notes étrangères à la référence et aux voix")
        tout = [(s - dec, e - dec, h) for _, n in ref for s, e, h in n]
        tout += [(s, s + d, h) for _, n in voix for s, d, h, _ in n]
        for m, n, x, y in temps(mo, mesures):
            autour = classes(tout, x, y)
            z = classes(mo.piano, x, y) - autour
            if z:
                print(f"mesure {m} temps {n} : {dire(z)} | référence {dire(autour)}")


p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
p.add_argument("dossier")
p.add_argument("--mesures")
p.add_argument("--ref")
p.add_argument("--decalage", type=float)
p.add_argument("--piste", action="append", default=[])
args = p.parse_args()
try:
    morceau = Morceau(args.dossier)
    chant = morceau.pistes()
except AssertionError as err:
    sys.exit(f"ERREUR {err}")
d0, _, d1 = (args.mesures or f"{morceau.premiere}-{morceau.derniere}").partition("-")
plage = range(int(d0), int(d1 or d0) + 1)
seul(morceau, chant, plage)
if args.ref:
    avec_ref(morceau, chant, plage, args)
