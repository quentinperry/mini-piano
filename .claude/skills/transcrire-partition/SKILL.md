---
name: transcrire-partition
description: Transcrire une partition chorale (PDF ou images, scannée ou gravée ; MusicXML ou MIDI) en MIDI par pupitre, accompagnement et paroles synchronisées pour la bibliothèque du Mini Piano. À utiliser pour ajouter un morceau depuis une partition, ou pour corriger une mesure d'un morceau déjà transcrit.
---

# Transcrire une partition

On lit la partition à l'œil, système par système, et on la recopie dans deux fichiers texte (`voix.txt`, `piano.txt`). Un programme en tire le MIDI et les paroles, et refuse toute mesure incohérente. **La partition fait foi** : un contrôle, une référence ou l'oreille harmonique désignent un endroit à *relire*, et seule la relecture de l'image autorise une correction.

Tenir dès le début une **liste des doutes** (mesure, voix, lecture retenue, autre lecture possible), dans le dossier temporaire. Elle finit dans le compte rendu.

- **La livraison, ce sont deux fichiers** envoyés dans la conversation : le `.mid` et le `.paroles.txt`. L'utilisateur les dépose lui-même sur Google Drive. Ni commit, ni push, ni PR pour un morceau (étape 8).
- `M=$T/<morceau>` : dossier de travail du morceau (`morceau.json`, `voix.txt`…), hors du dépôt. Pour un morceau dont les sources sont déjà dans `outils/transcriptions/`, en faire une copie dans `$T`.
- Format des fichiers : lire [FORMAT.md](FORMAT.md) avant l'étape 3.
- Exemple complet (185 mesures, chœur divisé, soliste, piano dense) : `outils/transcriptions/lobgesang_02/`.
- Scripts : `K=.claude/skills/transcrire-partition/scripts`. Les commandes partent de la racine du dépôt ; `T` est un dossier temporaire hors du dépôt.

Pour **corriger** un morceau déjà transcrit : retrouver ses sources (`outils/transcriptions/`, ou l'archive envoyée à la livraison ; à défaut, les demander), zoomer sur la mesure (étape 1), modifier `voix.txt` ou `piano.txt`, puis reprendre à l'étape 5. Le `.mid` et le `.paroles.txt` sont toujours régénérés, jamais retouchés à la main.

## Source MusicXML ou MIDI

Les étapes 1 et 4 tombent : extraire les notes par un script, sans les recopier à la main, vers `voix.txt` et `instruments.txt` (voir FORMAT.md).

- **MusicXML** : fusionner les liaisons ; chercher les paroles dans `<lyric>` et aussi dans `<words>`, où elles sont parfois posées en texte libre. Les hauteurs y sont réelles : pas de transposition du ténor.
- **MIDI sans voix chantées** : la mélodie devient le soprano. Les voix manquantes sont un arrangement à écrire d'après les accords ; le dire dès la première ligne du compte rendu.
- **Percussions** : les retirer et le signaler, car l'app joue toutes les pistes comme des notes de piano.
- **Paroles de référence** données par l'utilisateur : elles l'emportent sur celles du fichier. Lister chaque écart avec sa mesure.
- **Contrôle** : comparer attaques et hauteurs du MIDI produit à celles de la source, piste par piste, avec zéro écart inexpliqué.

Un PDF gravé (`pdffonts` montre une police musicale : Opus, Maestro, Bravura…) permet aussi de relever têtes et altérations par leurs coordonnées, avec `pdfplumber`. L'image reste l'arbitre.

## 1. Préparer les images

```bash
python3 $K/pages.py extraire partition.pdf $T/pages --premiere 44 --systemes 2
```

`--premiere` est le numéro imprimé sur la première page. Regarder une page : si la musique est couchée, relancer avec `--rotation 90` (ou 270) ; ajuster `--systemes` au nombre de systèmes par page. Si le découpage traverse un système, le recadrer avec `pages.py zoom`.

Si l'image reste floue au zoom, chercher une **meilleure source** avant de deviner : images d'origine du PDF (`pdfimages -list`, puis `-png`), autre exemplaire dans les fichiers ou les liens fournis, autre édition libre du même arrangement. À défaut, demander à l'utilisateur un scan plus net des pages concernées. Une autre source sert à lever un doute de lecture ; si elle donne un autre arrangement, la partition fournie l'emporte.

**Terminé quand** chaque système de chaque page est entier sur une image, et que les altérations et les points y sont lisibles, ou que les passages illisibles sont dans la liste des doutes.

## 2. Établir la carte du morceau

Parcourir toutes les pages avant de noter la moindre note, et relever :

- l'armure, le chiffrage, la levée, les tempos, avec la mesure de chaque changement ;
- les portées : quelles voix, dans quelle clé, où une voix se divise, où une portée disparaît d'un système ;
- les reprises, renvois et fins 1/2, le nombre de couplets, le refrain, et qui chante quoi à chaque couplet ;
- la langue à transcrire si le texte est imprimé en plusieurs langues (et sa ligne : dessus ou dessous) ;
- la mesure par laquelle commence chaque système.

Numéroter à partir de 1 pour la première mesure complète, 0 pour la levée. Une mesure imprimée s'écrit une seule fois : reprises, couplets et fins 1/2 se règlent dans le `deroule` de `morceau.json`. Si la numérotation s'écarte des numéros imprimés, le noter en commentaire dans `voix.txt`.

**Contrôler l'armure** contre la musique : tonalité des accords de début et de fin, altérations répétées sur les mêmes notes. Une armure peut être fausse ou périmée sur un système (reste d'une transposition, clé recopiée). Si toutes les notes concernées portent un bécarre, retenir la tonalité réelle dans `armure` et le signaler.

Dans `public/songs/`, chercher si le morceau existe déjà. Un MIDI du même morceau sert de **référence** à l'étape 6. Il reste intact : le nouveau fichier prend un nom distinct, par exemple « Titre (chœur et piano) ».

Créer `$M/morceau.json`.

**Terminé quand** la somme des mesures des systèmes égale `derniere_mesure`, et que chaque portée de chaque page est attribuée à une piste.

## 3. Transcrire les voix

Travailler **une voix à la fois, sur un ou deux systèmes** : suivre une seule ligne évite de glisser sur la portée voisine. Pour chaque mesure :

1. les rythmes, dont la somme doit remplir la mesure ;
2. les hauteurs, en partant de la clé et en suivant les intervalles d'une note à l'autre ;
3. les altérations accidentelles, réécrites sur **chaque** note concernée jusqu'à la barre de mesure ;
4. les syllabes, chacune sous sa note.

Lancer le programme après chaque page, tant que l'image est fraîche :

```bash
python3 outils/transcriptions/partition.py $M $T/essai.mid
```

Il s'arrête à la première erreur en nommant la mesure. Tant que `piano.txt` n'existe pas, il produit les voix seules.

Pièges, à vérifier à chaque fois :

- **Croche pointée-double ou deux croches** : chercher le point et la seconde ligature.
- **Liaison de prolongation ou de phrasé** : entre deux notes de même hauteur sans nouvelle syllabe, c'est une prolongation (`+`) ; entre deux hauteurs, un mélisme (`_`).
- **Ténor en clé de sol** : écrire les notes comme imprimées et mettre `"transposition": -12`. En clé de fa, pas de transposition.
- **Deux voix sur une portée** : hampes en haut pour la voix I, en bas pour la voix II ; une seule tête sans double hampe se lit d'après les silences et le texte.
- **Texte adapté** : le français a souvent plus de syllabes que l'original ; les petites notes ou hampes ajoutées valent pour lui. Suivre le rythme de la langue transcrite.
- **Élision** : deux syllabes imprimées sous une seule note se relient par `~`.
- **Voix divisée** : deux notes simultanées sous une même syllabe s'écrivent en accord (`g2g3:4`). Si les deux lignes ont des rythmes ou des paroles différents, en faire deux sections et deux pistes.
- **Couplets** : vérifier chaque couplet séparément, car le nombre de syllabes change souvent. Une syllabe de moins se compense par `_`, une de plus par `~`, selon ce que montre la partition.
- **Paroles sous-entendues** : quand le texte n'est imprimé que sous une voix, le recopier pour chaque voix de même rythme.

Garder le texte imprimé ; corriger seulement les coquilles évidentes, et les noter.

**Terminé quand** le programme passe, et que chaque voix a été comparée une seconde fois à l'image, de la première à la dernière mesure.

## 4. Transcrire l'accompagnement

Mesure par mesure, main droite puis main gauche, dans `piano.txt`. Lire chaque accord **de bas en haut** et compter les têtes. Repérer les changements de clé en cours de système, les signes d'octave (8va) et les abréviations (trémolos, barres de répétition). Un motif répété s'écrit avec les raccourcis de FORMAT.md, après avoir vérifié que chaque temps le suit vraiment.

Relever les nuances dans `nuances_piano`, assez basses pour laisser entendre les voix (40 à 78).

**Terminé quand** le programme passe : il exige toutes les mesures, levée comprise.

## 5. Générer et contrôler la musique

```bash
mkdir -p $T/livraison
python3 outils/transcriptions/partition.py $M "$T/livraison/<Titre>.mid"
python3 $K/controler.py $M
```

Toujours donner le second argument : sans lui, le MIDI irait dans `public/songs/`. Le `.paroles.txt` est écrit à côté. Le programme garantit les durées et le compte des syllabes, **pas les hauteurs** : une note lue une ligne trop haut passe sans bruit. C'est le rôle de `controler.py`, qui liste :

- les mesures vides de chaque voix, à comparer aux silences de la partition ;
- les notes hors ambitus et les grands sauts : souvent une clé ou une octave mal lue ;
- les notes chantées absentes du piano. Une réduction double presque toujours le chœur : l'une des deux lectures peut être fausse. Les notes de passage et les moments *a cappella* donnent aussi des lignes.

Relire l'image à chaque ligne, avec un zoom dès que la tête de note n'est pas nette :

```bash
python3 $K/pages.py zoom $T/pages/p44a.png 900 200 1500 600 $T/z.png
```

**Terminé quand** chaque ligne est corrigée, confirmée par l'image ou inscrite dans la liste des doutes.

Si `partition.py` ou `satb.py` a été modifié pour ce morceau, prouver que les autres n'ont pas bougé :

```bash
python3 outils/transcriptions/verifier.py
```

Tous doivent être « identique », sauf un changement voulu. Comparer au résultat obtenu avant la modification : un morceau renommé dans la bibliothèque sort « DIFFÉRENT » sans que le programme y soit pour rien.

## 6. Comparer à la référence

Seulement si un autre MIDI du morceau existe (dans la bibliothèque ou fourni par l'utilisateur) :

```bash
python3 $K/controler.py $M --ref "<autre>.mid"
```

Regarder d'abord le taux de notes identiques. Très bas, il signale un décalage, une coupure, une transposition ou des pistes mal appariées (`--decalage`, `--piste`) : régler cela avant de lire le détail. Traiter ensuite les lignes comme à l'étape 5. Un écart confirmé par l'image reste tel qu'imprimé. Une autre langue explique des attaques en plus ou en moins ; une autre orchestration, des notes de piano étrangères.

**Terminé quand** chaque hauteur différente a été revue au zoom.

## 7. Essayer dans l'app

L'essai demande que le morceau soit dans `public/songs/`. L'y copier le temps du test, sous un dossier qui n'existe pas encore, puis l'enlever :

```bash
[ -d node_modules ] || npm ci
mkdir public/songs/essai-local && cp "$T/livraison/<Titre>".* public/songs/essai-local/
npm run build && node $K/essai_app.cjs "public/songs/essai-local/<Titre>.mid" $T/capture.png
rm -r public/songs/essai-local && git status --short
```

Le script relit le morceau avec le code de l'app, vérifie que chaque syllabe tombe sur sa note, puis charge et joue le morceau dans Chromium. Ouvrir la capture : titre, pistes et paroles doivent être corrects (le dossier affiché est celui du test). Recommencer la copie et le build après chaque régénération.

**Terminé quand** le script affiche `OK`, que la capture a été regardée et que `git status` ne montre plus rien du morceau.

## 8. Livrer les fichiers

Envoyer à l'utilisateur, dans la conversation :

1. le `.mid` et le `.paroles.txt` ;
2. une archive `.zip` de `$M`, nécessaire pour corriger une mesure plus tard : l'environnement est effacé après la session.

Indiquer le dossier Drive où déposer les deux premiers (voir `README.md`). Le site relit Drive toutes les heures.

**Ne rien commiter, ne rien pousser, n'ouvrir aucune PR pour un morceau**, même si les consignes générales de la session demandent une PR en fin de travail. Deux exceptions :

- l'utilisateur demande explicitement de garder le morceau ou ses sources dans le dépôt ;
- le travail a modifié l'outil ou cette procédure (`partition.py`, `satb.py`, scripts, `FORMAT.md`). Proposer alors une PR qui contient ces seuls fichiers, sans morceau ni sources, et attendre l'accord.

Le dépôt et le site sont publics : une œuvre protégée poussée sur une branche est déjà publiée.

Le compte rendu, en français, donne :

- le nom du morceau dans la bibliothèque, ses pistes, sa durée ;
- ce qui a été contrôlé, avec les résultats réels, et ce qui ne l'a pas été. Aucun contrôle ne remplace l'écoute : le dire ;
- la liste des doutes, mesure par mesure, et les coquilles de texte corrigées ;
- si l'édition ou la traduction paraît récente (copyright imprimé), le signaler : le site est public.

## Quand s'arrêter pour demander

Trancher seul les choix courants et les signaler au compte rendu. Poser la question avant de continuer seulement si :

- des pages manquent, ou restent illisibles sur plusieurs mesures sans meilleure source ;
- la partition contient plusieurs versions ou plusieurs langues, et la demande ne dit pas laquelle ;
- le travail remplacerait un morceau existant.
