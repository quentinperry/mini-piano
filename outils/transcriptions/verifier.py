"""Régénère tous les morceaux transcrits et les compare à ceux de public/songs.

Usage : python3 outils/transcriptions/verifier.py

À lancer après toute modification de partition.py ou de satb.py. N'écrit que
dans un dossier temporaire ; sort en erreur si un morceau diffère.
"""
import glob
import json
import os
import re
import subprocess
import sys
import tempfile

ICI = os.path.dirname(os.path.abspath(__file__))
RACINE = os.path.dirname(os.path.dirname(ICI))


def morceaux():
    """(nom, commande sans la sortie, chemin publié)"""
    for f in sorted(glob.glob(f"{ICI}/*/morceau.json")):
        with open(f, encoding="utf-8") as g:
            yield os.path.basename(os.path.dirname(f)), [f"{ICI}/partition.py", os.path.dirname(f)], json.load(g)["fichier"]
    for f in sorted(glob.glob(f"{ICI}/*.py")):
        with open(f, encoding="utf-8") as g:
            usage = re.search(r'^Usage : python3 \S+ "(public/songs/.+\.mid)"', g.read(), re.M)
        if usage:
            yield os.path.basename(f), [f], usage[1]


def lire(chemin):
    if not os.path.exists(chemin):
        return None
    with open(chemin, "rb") as f:
        return f.read()


ecarts = total = 0
with tempfile.TemporaryDirectory() as tmp:
    for nom, commande, publie in morceaux():
        total += 1
        sortie = f"{tmp}/{total}.mid"
        r = subprocess.run([sys.executable, *commande, sortie], capture_output=True, text=True)
        etat = "identique"
        if r.returncode:
            etat = f"ÉCHEC {r.stderr.strip().splitlines()[-1]}"
        elif lire(sortie) != lire(f"{RACINE}/{publie}"):
            etat = "MIDI DIFFÉRENT"
        elif lire(sortie[:-4] + ".paroles.txt") not in (None, lire(f"{RACINE}/{publie[:-4]}.paroles.txt")):
            etat = "PAROLES DIFFÉRENTES"
        ecarts += etat != "identique"
        print(f"{nom} : {etat}")
print(f"{total - ecarts}/{total} identiques")
sys.exit(bool(ecarts))
