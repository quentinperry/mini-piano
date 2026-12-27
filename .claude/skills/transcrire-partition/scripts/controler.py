"""Contrôle musical d'une transcription : liste les endroits à relire.

  controler.py <dossier> [--mesures 34-70] [--ref autre.mid [--decalage D] [--piste "Alto I=Alto 1"]…]

Sans référence : silences, sauts et ambitus de chaque voix ; notes chantées
absentes du piano au même temps (une réduction double presque toujours le chœur).
Mesures telles qu'écrites, sans les reprises du déroulé.
Avec --ref (autre MIDI du même morceau) : hauteurs et attaques des voix, puis
notes du piano étrangères à l'harmonie de la référence. Les pistes sont
appariées par nom, dans l'ordre joué (« c2 » = couplet 2) ; --decalage D : la mesure 1 commence D doubles croches plus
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


def noms(hauteurs):
    return "+".join(nom(h) for h in sorted(hauteurs))


def classes(notes, a, b):
    return {h % 12 for s, e, h in notes if s < b - 0.3 and e > a + 0.3}


def temps(plages):
    for m, a, fin in plages:
        n = 1
        while a < fin:
            yield m, n, a, min(a + 4, fin)
            a, n = a + 4, n + 1


def une_a_une(notes):
    """Accords d'une voix divisée -> [(début, fin, hauteur)]"""
    return [(s, s + d, q) for s, d, h, _ in notes for q in h]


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
        instrument = any(p["nom"] == nom_v and "programme" in p for p in mo.cfg["pistes"])
        bas, haut = next((v for k, v in AMBITUS.items() if k in nom_v.lower() and not instrument), (0, 127))
        prec = None
        for s, d, h, _ in notes:
            m = mo.mesure_de(s)
            if m in mesures:
                for q in h:
                    if not bas <= q <= haut:
                        print(f"  mesure {m} : {nom(q)} hors de l'ambitus habituel")
                if prec and not instrument and s == prec[0] and min(abs(x - y) for x in h for y in prec[1]) > 12:
                    print(f"  mesure {m} : saut {noms(prec[1])} -> {noms(h)}")
            prec = (s + d, h)
    if mo.piano:
        print("== Notes chantées absentes du piano au même temps")
        for m, n, a, b in temps([(m, mo.debut(m), mo.debut(m + 1)) for m in mesures]):
            piano = classes(mo.piano, a, b)
            for nom_v, notes in voix:
                x = classes(une_a_une(n for n in notes if n[1] >= 2), a, b) - piano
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
    plusieurs = len({c for _, _, _, c, _ in mo.jouer()}) > 1
    plages, base = [], None
    for _, x, y, couplet, d in mo.jouer():
        for m in range(x, y + 1):
            if m == 1 and base is None:
                base = mo.debut(1) + d
            if m in mesures:
                plages.append((f"{m} c{couplet}" if plusieurs else str(m), mo.debut(m) + d, mo.debut(m + 1) + d))
    base = base or 0
    ref = lire_ref(a.ref)
    apparies = dict(x.split("=", 1) for x in a.piste)
    paires = []
    for nom_v, notes in voix:
        cible = apparies.get(nom_v, nom_v)
        r = [n for t, n in ref if t == cible and n]
        if r:
            paires.append((nom_v, notes, r[0]))
        else:
            print(f"! pas de piste « {cible} » dans la référence ; pistes : {[t for t, n in ref if n]}")
    if not paires:
        sys.exit("Aucune piste commune : préciser --piste \"Nom ici=Nom dans la référence\".")

    def accord(dec):
        return sum(len({(round(s), h) for s, _, h in une_a_une(n)} & {(round(s - dec), h) for s, _, h in r}) for _, n, r in paires)

    dec = a.decalage - base if a.decalage is not None else max(range(-128, 129), key=lambda d: (accord(d), -abs(d)))
    total = sum(len(une_a_une(n)) for _, n, _ in paires)
    fin_ref = max(e for _, _, r in paires for _, e, _ in r) - dec
    if any(deb >= fin_ref for _, deb, _ in plages):
        print("! la référence s'arrête avant la fin : les mesures jouées ensuite ne sont pas comparées")
        plages = [p for p in plages if p[1] < fin_ref]
    print(f"== Référence : décalage {dec + base}, {accord(dec)}/{total} notes chantées identiques (attaque et hauteur)")
    print("== Hauteurs différentes à la même attaque ; + seulement ici ; - seulement dans la référence")
    for nom_v, notes, r in paires:
        for m, deb, fin in plages:
            ici, la = {}, {}
            for s, _, h, _ in notes:
                if deb <= s < fin:
                    ici[round(float(s - deb), 1)] = set(h)
            for s, _, h in r:
                if deb - 0.05 <= s - dec < fin - 0.05:
                    u = round(s - dec - deb, 1)  # attaque jouée légèrement en avance ou en retard
                    u = next((v for v in ici if abs(v - u) <= 0.3), u)
                    la.setdefault(u, set()).add(h)
            x = [f"{t:g}:{noms(ici[t])}≠{noms(la[t])}" for t in sorted(ici.keys() & la.keys()) if ici[t] != la[t]]
            x += [f"+{t:g}:{noms(ici[t])}" for t in sorted(ici.keys() - la.keys())]
            x += [f"-{t:g}:{noms(la[t])}" for t in sorted(la.keys() - ici.keys())]
            if x:
                print(f"mesure {m} {nom_v} : {'  '.join(x)}")
    if mo.piano:
        print("== Piano : notes étrangères à la référence et aux voix")
        tout = [(s - dec, e - dec, h) for _, n in ref for s, e, h in n]
        tout += [x for _, n in voix for x in une_a_une(n)]
        piano = [n[:3] for n in mo.piano_joue()]
        for m, n, x, y in temps(plages):
            autour = classes(tout, x, y)
            z = classes(piano, x, y) - autour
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
    avec_ref(morceau, morceau.pistes_jouees(), plage, args)
