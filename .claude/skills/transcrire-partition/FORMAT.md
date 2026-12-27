# Format des fichiers de transcription

Un dossier `outils/transcriptions/<morceau>/` contient `morceau.json`, `voix.txt` et, s'il y a un accompagnement, `piano.txt`. `partition.py` les lit.

## Notes et durées (communs aux deux fichiers)

- Hauteur : lettre anglaise minuscule, altération, octave. `c4` est le do du milieu du piano.
- Les durées se comptent en **doubles croches** : noire `4`, noire pointée `6`, blanche `8`, croche `2`, ronde `16`. Une fraction est admise : triolet de croches `4/3`, triple croche `1/2`.
- L'armure s'applique toute seule : en si bémol majeur, `b4` est un si bémol.
- Une altération s'écrit sur chaque note où elle agit, car elle **ne se propage pas** dans la mesure : `n` bécarre, `#`, `-` bémol, `##`, `--`. Exemples : `en5`, `c#5`, `a-4`. Elle remplace l'armure.
- `r` est un silence. `+` devant une note la lie à la précédente de même hauteur, y compris par-dessus une barre de mesure : `+f5:4`.
- Une ligne par mesure, dans l'ordre, commençant par son numéro. `#` en début de ligne : commentaire.

## morceau.json

```json
{
  "titre": "Titre inscrit dans le MIDI",
  "fichier": "public/songs/<Compositeur>/<Œuvre>/<Titre>.mid",
  "source": "compositeur, œuvre, édition, pages",
  "armure": [[0, -2], [57, 1]],
  "chiffrage": [[0, "3/4"]],
  "levee": 4,
  "derniere_mesure": 64,
  "tempi": [[0, 96], [57, 72]],
  "nuances_piano": [[0, 50], [17, 70]],
  "pistes": [
    {"nom": "Soprano I", "sections": ["S", "S1"]},
    {"nom": "Soprano II", "sections": ["S", "S2"]},
    {"nom": "Ténor", "sections": ["T"], "transposition": -12}
  ],
  "entete_paroles": ["Lignes de commentaire en tête du .paroles.txt"]
}
```

- Les tables sont des listes `[mesure, valeur]` ; chaque valeur vaut jusqu'à la suivante. La première entrée porte toujours sur la mesure `0`, même sans levée.
- `armure` : nombre de dièses, ou de bémols en négatif.
- `levee` : durée de la levée en doubles croches, `0` s'il n'y en a pas. La levée est la mesure `0`.
- `tempi` : toujours en **noires** par minute (blanche = 60 s'écrit `120`, noire pointée = 60 s'écrit `90`). Sans indication métronomique, choisir d'après le mouvement et le signaler.
- `nuances_piano` : vélocité MIDI.
- `deroule` (facultatif) : ordre des mesures jouées, voir « Reprises et couplets ».
- `pistes` : une piste enchaîne une ou plusieurs sections de `voix.txt`. Une section peut servir à deux pistes, tant que les voix chantent à l'unisson.
- `nom` : l'app reconnaît le pupitre au nom de la piste. Employer `Soprano`, `Alto`, `Ténor`, `Basse`, suivis de `I`/`II` en cas de division, et `Soprano solo` pour un soliste.
- Instrument mélodique (flûte, violoncelle…) : une piste avec `"programme"` (numéro General MIDI, de 0 à 127) et, si besoin, `"nuances"` (comme `nuances_piano`). Sa section de `voix.txt` s'écrit sans `|` ni paroles. Dire « Guitare basse » et non « Basse électrique », que l'app prendrait pour le pupitre.
- `accompagnement` (facultatif) : `{"nom": "Guitare acoustique", "programme": 24, "transposition": -12}` quand `piano.txt` contient un autre instrument que le piano.
- Guitare et guitare basse sonnent une octave plus bas que l'écrit : `"transposition": -12`.

## voix.txt

```
[S]
0 f4:4 | Que
1 b4:3 c5:1 d5:4 b4:4 | tout ce qui res-
2 +b4:4 a4:2 g4:2 f4:4 | pi- _ re,
3 r:4 en5:4 f5:4 | / chan- te~au
4 f5:12 | ciel !
```

Avant `|`, les notes ; après, une syllabe par note **attaquée** (ni silence, ni note liée) :

| Écriture | Sens |
|---|---|
| `gloi- re` | syllabes d'un même mot : tiret à la fin de chaque syllabe sauf la dernière |
| `_` | la syllabe précédente tient sur cette note (mélisme) |
| `re~au` | deux syllabes sur une seule note |
| `/` | la syllabe suivante ouvre une ligne à l'écran : une par vers ou membre de phrase |
| `//` | la syllabe suivante ouvre un paragraphe |

Les lignes trop longues sont coupées toutes seules après une virgule. Chaque ligne remplit exactement sa mesure, silences compris. Une mesure entière de silence peut être omise : `controler.py` liste ces mesures vides.

Un accord note une voix divisée sur la même syllabe : `g2g3:4`. Une liaison reprend alors l'accord entier.

### Reprises et couplets

Chaque mesure s'écrit une fois. Les couplets s'ajoutent sur la même ligne, séparés par `|`, et `deroule` donne l'ordre joué :

```
[S]
1 g4:4 a4:4 g4:4 | Dou- ce _ | Si- lent _
2 e4:12 | nuit, | night,
3 c5:4 b4:4 a4:4 | / Chan- tez No-
4 g4:12 | ël !
```

```json
"deroule": [
  {"mesures": [1, 4], "couplet": 1, "silence": 12},
  {"mesures": [1, 4], "couplet": 2}
]
```

- Une mesure qui n'a qu'un seul texte (refrain) le garde à tous les couplets. Sinon, elle doit avoir le texte de chaque couplet qui la joue.
- `couplet` vaut 1 par défaut. `silence` est une respiration en doubles croches après le passage.
- Fins 1/2 : `{"mesures": [1, 8]}, {"mesures": [1, 7]}, {"mesures": [9, 9]}`, la mesure 8 étant la première fin et la 9 la seconde.
- Avec une levée, chaque reprise rejoue la mesure `0`. La dernière mesure doit alors être raccourcie d'autant par un `chiffrage` (`[16, "3/4"]` pour une levée d'une noire à 4/4).
- Un saut ne peut pas couper une note tenue, ni partir ou arriver au milieu d'une liaison : le programme le refuse.
- Chaque saut ouvre un nouveau paragraphe de paroles. Sans `deroule`, le morceau est joué une fois, dans l'ordre.
- Si la musique d'une voix change d'un couplet à l'autre, écrire ces mesures à part, à la suite, avec leurs propres numéros.

## instruments.txt (facultatif)

Pour des instruments repris d'un MIDI existant, où des notes de durées différentes se chevauchent. Chaque section `[X]` sert à une piste avec `"programme"`. Une note s'écrit `position@hauteur:durée`, la position étant comptée depuis le début de la mesure, en doubles croches :

```
[Fl]
1 8/3@g4:4/3 4@c5e5:4/3
2 0@f5:20
```

Une note peut dépasser la barre de mesure ; les silences ne s'écrivent pas.

## piano.txt

```
<mesure> <main droite> @ <main gauche>
```

Dans une main, `||` sépare des voix simultanées. Chaque voix de chaque main remplit exactement la mesure ; toutes les mesures sont présentes.

| Écriture | Sens | Durée |
|---|---|---|
| `c4e4g4:4` | accord | 4 |
| `r:8` | silence | 8 |
| `+c4e4:4` | accord dont **toutes** les notes sont liées aux précédentes | 4 |
| `c4e4;` | croche pointée-double sur le même accord | 4 |
| `c4e4>d4f4` | croche pointée, puis double sur le second accord | 4 |
| `~f5/d5/b4` | double, double, quart de soupir, double | 4 |
| `c4e4!:8` | accord répété en doubles croches | 8 |
| `c4%e4:8` | trémolo en triples croches entre deux accords | 8 |
| `c4e4:2*4` | répète le symbole 4 fois | 8 |

Si une partie seulement d'un accord est liée, séparer les notes liées et les autres avec `||`.
