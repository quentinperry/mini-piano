"""PDF scanné -> images lisibles : une image par système, puis zooms.

  pages.py extraire <pdf> <dossier> [--rotation 90] [--systemes 2] [--pages 3-7] [--premiere 44]
      pNN.png (page entière) et pNNa.png, pNNb.png… (systèmes agrandis, avec
      recouvrement). --premiere : numéro imprimé de la première page du PDF.
  pages.py zoom <image> <x0> <y0> <x1> <y1> <sortie.png>
      agrandit un rectangle, en pixels de <image>.

Dépendances : pdftoppm (poppler-utils), Pillow.
"""
import argparse
import glob
import os
import subprocess
import tempfile

from PIL import Image, ImageOps

LARGEUR = 1900


def agrandir(im, largeur=LARGEUR):
    return im.resize((largeur, round(im.height * largeur / im.width)), Image.LANCZOS)


def rogner(im):
    """Retire les marges blanches (en gardant un peu d'air)."""
    boite = ImageOps.invert(im).point(lambda v: 255 if v > 96 else 0).getbbox()
    if not boite:
        return im
    a, b, c, d = boite
    return im.crop((max(0, a - 20), max(0, b - 20), min(im.width, c + 20), min(im.height, d + 20)))


def extraire(a):
    os.makedirs(a.dossier, exist_ok=True)
    options = []
    debut = 1
    if a.pages:
        debut, _, fin = a.pages.partition("-")
        options = ["-f", debut, "-l", fin or debut]
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run(["pdftoppm", "-gray", "-r", "300", *options, "-png", a.pdf, f"{tmp}/p"], check=True)
        for i, f in enumerate(sorted(glob.glob(f"{tmp}/p*.png"))):
            im = Image.open(f).convert("L")
            if a.rotation:
                im = im.rotate(a.rotation, expand=True)
            im = rogner(im)
            n = a.premiere + int(debut) - 1 + i
            agrandir(im, 1400).save(f"{a.dossier}/p{n:02d}.png")
            pas, marge = im.height / a.systemes, im.height * 0.06
            for s in range(a.systemes):
                y0, y1 = max(0, round(s * pas - marge)), min(im.height, round((s + 1) * pas + marge))
                nom = f"{a.dossier}/p{n:02d}{chr(97 + s)}.png"
                agrandir(im.crop((0, y0, im.width, y1))).save(nom)
                print(nom)


def zoom(a):
    im = Image.open(a.image).crop((a.x0, a.y0, a.x1, a.y1))
    agrandir(im, 1700).save(a.sortie)


p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
sp = p.add_subparsers(required=True)
e = sp.add_parser("extraire")
e.add_argument("pdf")
e.add_argument("dossier")
e.add_argument("--rotation", type=int, default=0, help="degrés, sens inverse des aiguilles d'une montre")
e.add_argument("--systemes", type=int, default=2)
e.add_argument("--pages")
e.add_argument("--premiere", type=int, default=1)
e.set_defaults(f=extraire)
z = sp.add_parser("zoom")
z.add_argument("image")
for c in ("x0", "y0", "x1", "y1"):
    z.add_argument(c, type=int)
z.add_argument("sortie")
z.set_defaults(f=zoom)
args = p.parse_args()
args.f(args)
