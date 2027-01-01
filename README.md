# Mini Piano

Un petit piano web pensé pour les choristes : chaque pupitre (soprano, alto,
ténor par défaut, basse) peut afficher sa tessiture complète et jouer les
notes en notation solfège (Do, Ré, Mi…), avec un son de piano synthétisé en Web Audio.

## Fonctionnalités

- Sélecteur de tessiture : **Soprano** (Do4–Do6), **Alto** (Sol3–Sol5), **Ténor** (Do3–Do5), **Basse** (Mi2–Mi4)
- Clavier étendu automatiquement en paysage, compact en portrait (détection automatique de l'orientation)
- Lecture de fichiers MIDI : choisir sa piste (son pupitre), mise en avant avec les autres pistes jouées plus doucement en fond (par défaut) ou piste seule, vitesse ×0,5 à ×1,5, touches illuminées en rythme, pause/reprise à la position courante et curseur de navigation dans le morceau
- Pupitre et piste en un geste : la piste de chaque pupitre est reconnue d'après son nom (S, S I, Canto, Tenore, B2…) et mise en avant quand on choisit son pupitre
- Paroles synchronisées : un fichier `<morceau>.paroles.txt` à côté du MIDI, une syllabe par note de la piste du pupitre ; défilement, texte complet (toucher une ligne pour y reprendre) et mode « de mémoire » pour réviser (voir `public/songs/README.md`). Les paroles intégrées aux MIDI sont aussi lues
- Lecture des morceaux comme un lecteur de musique : le morceau (piste mise en avant, autres pistes en fond, vitesse, timbre) est préparé en fichier audio sur l'appareil en quelques secondes, puis joué par un élément `<audio>` — il continue en arrière-plan et écran verrouillé (iOS compris), avec titre et commandes sur l'écran de verrouillage ; touches et paroles suivent la position du fichier
- L'écran reste allumé pendant la lecture d'un morceau
- Éditeur de paroles (page séparée, [`/editeur-paroles/`](https://quentinperry.github.io/mini-piano/editeur-paroles/)) : ouvre un MIDI, une partition MusicXML (`.mxl`, `.musicxml`) ou un morceau de la bibliothèque, montre chaque syllabe sous sa note et ce que déplace chaque correction ; écoute, brouillon gardé sur l'appareil, export en `.paroles.txt` ou dans le fichier d'origine (code dans `src/editeur-paroles/`, vérifié par `npm test`)
- Outil `outils/pdf2paroles` : extrait les paroles d'une partition PDF par pupitre et les aligne sur le MIDI (voir son README)
- Bibliothèque de morceaux intégrés : les fichiers MIDI déposés dans un dossier Google Drive, rangés en dossiers (compositeur, œuvre…), avec fil d'Ariane, recherche et dernier dossier retenu (voir « Ajouter des morceaux intégrés »)
- Listes de morceaux (onglet « Listes » de la bibliothèque) : le programme du moment, avec des morceaux de plusieurs dossiers dans l'ordre voulu, sans copie de fichier ; morceau précédent / suivant et enchaînement automatique. Les listes du chœur viennent de Drive (voir « Listes du chœur » dans `public/songs/README.md`), les listes personnelles restent sur l'appareil ; un morceau renommé ou déplacé dans Drive est à remettre dans la liste
- Notation solfège + équivalent international + fréquence affichée
- Son de vrai piano : échantillons du *Salamander Grand Piano* (Alexander Holm, CC BY 3.0), une note toutes les tierces mineures du La1 au Do7 (≈ 0,9 Mo, téléchargés au premier son puis disponibles hors ligne), avec une réverbération de salle discrète ; le synthé prend le relais le temps du chargement
- Autres instruments au choix, pour le clavier comme pour les morceaux : **Orgue**, **Cordes**, **Guitare** et **Synthé**, calculés sur l'appareil (rien à télécharger)
- **Batterie** : douze pads à la place des touches (au clavier : A Z E R, Q S D F, W X C V) ; un morceau lancé en même temps garde le dernier instrument mélodique choisi
- Jouable à la souris, au toucher, ou au clavier **AZERTY** : rangée du bas pour les blanches (Q S D F G H J K L M W X C V B), rangée du haut pour les noires
- Réglages volume, sustain et octave
- Bouton plein écran (là où le navigateur le permet) et PWA installable : une fois ajoutée à l'écran d'accueil, l'app démarre directement en plein écran et fonctionne hors ligne
- Contournement du mode silencieux iOS, désactivation de la loupe d'appui long et du zoom double-appui

## Ajouter des morceaux intégrés

Les morceaux se gèrent dans le
[dossier Google Drive de la bibliothèque](https://drive.google.com/drive/folders/14VwHgwUYLGm80a9_9wH8wKsG_0ESoVCq) :
y ajouter, renommer, déplacer ou supprimer des `.mid`, des `.paroles.txt` et
des dossiers suffit. Le dossier doit rester partagé en lecture avec « Tous les
utilisateurs disposant du lien ».

- Le site relit Drive **toutes les heures** (GitHub peut avoir un peu de
  retard). Pour publier tout de suite : onglet Actions → « Deploy site » →
  « Run workflow ».
- Si Drive est inaccessible, vide, ou a perdu plus de la moitié des morceaux
  en ligne, rien n'est publié. Si c'est voulu, cocher « force » dans
  « Run workflow ».
- Les paroles doivent être de vrais fichiers `.txt`, pas des Google Docs.
- `public/songs/` dans le dépôt n'est **plus publié** : c'est une copie qui
  sert au développement et aux tests. `node scripts/sync-drive.mjs` la remplace
  par le contenu de Drive.

Le nom du fichier sert de titre (« 04 Qui tollis.mid » s'affichera « 04 Qui
tollis ») ; un numéro en tête fixe l'ordre. Le rangement en dossiers et les
paroles sont détaillés dans [`public/songs/README.md`](public/songs/README.md).
Un morceau écouté une fois est mis en cache par le service worker et reste
disponible hors ligne.

## Lancer en local

```bash
npm install
npm run dev
```

Puis ouvrez l'URL affichée (http://localhost:5173).

## Déploiement automatique

Toute poussée sur la branche `main` (et, toutes les heures, la relecture de Google Drive) déclenche GitHub Actions : le site est
compilé (Vite) puis publié sur la branche `gh-pages`, qui sert
https://quentinperry.github.io/mini-piano/ — une à deux minutes. Modifier un
fichier de `src/` directement sur github.com suffit : le déploiement suit
automatiquement. La branche `gh-pages` est un artefact généré, ne pas
l'éditer à la main.

## Installer la PWA

Sur Android (Chrome) : ouvrez le site puis « Ajouter à l'écran d'accueil ».
L'app se lance en plein écran, avec sa propre icône. Sur iPhone (Safari) :
partage puis « Sur l'écran d'accueil » (lancement en mode autonome).

## Structure

```text
src/PianoApp.jsx  Logique principale : tessitures, clavier AZERTY, réglages
src/Piano.jsx     Rendu des touches (blanches / noires)
src/audio.js      Synthèse Web Audio (partiels, enveloppe, mode silencieux iOS)
src/instruments.js  Orgue, cordes, guitare et batterie, calculés sur l'appareil
src/DrumPads.jsx  Pads de la batterie
src/notes.js      Notes, solfège, fréquences, mappage clavier
src/midi.js       Analyse et lecture de fichiers MIDI (pause, reprise, navigation)
src/songs.js      Morceaux intégrés : découverte de la liste, chargement
src/setlists.js   Listes de morceaux : celles de l'appareil, celles du chœur
src/styles.css    Style visuel
public/           Manifeste PWA, icône, service worker, morceaux (public/songs/)
public/songs/     Copie locale des morceaux (la référence est sur Google Drive)
scripts/sync-drive.mjs  Copie de Google Drive vers public/songs/ avant le build
```

Aucune dépendance externe au-delà de React : tout le son est généré
côté navigateur avec l'API Web Audio.