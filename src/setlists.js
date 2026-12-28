// Listes de morceaux (« programme du moment ») : chaque liste ne garde que
// les chemins des morceaux de la bibliothèque, dans l'ordre choisi. Rien
// n'est dupliqué, et un même morceau peut figurer dans plusieurs listes.
// Elles sont enregistrées sur l'appareil (localStorage).
//
//   [{ id, name, songs: ["Mozart/Messe/01 Kyrie.mid", …] }]

const LISTS_KEY = "mini-piano-setlists";

export function readSetlists() {
  try {
    const raw = JSON.parse(localStorage.getItem(LISTS_KEY));
    if (!Array.isArray(raw)) return [];
    return raw.filter((l) => l && l.id && typeof l.name === "string" && Array.isArray(l.songs));
  } catch (err) {
    return [];
  }
}

export function saveSetlists(lists) {
  try {
    localStorage.setItem(LISTS_KEY, JSON.stringify(lists));
  } catch (err) {
    /* stockage indisponible (mode privé, quota) : listes perdues à la fermeture */
  }
}

export const newSetlist = (name) => ({
  id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
  name,
  songs: [],
});

// Ajoute le morceau en fin de liste, ou l'en retire s'il y est déjà.
export const toggleSong = (list, song) => ({
  ...list,
  songs: list.songs.includes(song) ? list.songs.filter((s) => s !== song) : [...list.songs, song],
});

// Monte (delta -1) ou descend (delta +1) un morceau d'un rang.
export function moveSong(list, index, delta) {
  const to = index + delta;
  if (to < 0 || to >= list.songs.length) return list;
  const songs = [...list.songs];
  [songs[index], songs[to]] = [songs[to], songs[index]];
  return { ...list, songs };
}

// Place du morceau dans la liste, et ses voisins. Les morceaux disparus de la
// bibliothèque (renommés ou déplacés dans Drive) sont sautés.
export function queueAt(list, song, available) {
  if (!list) return null;
  const known = new Set(available);
  const songs = list.songs.filter((s) => known.has(s));
  const i = songs.indexOf(song);
  if (i < 0) return null;
  return { position: i + 1, total: songs.length, prev: songs[i - 1] || null, next: songs[i + 1] || null };
}

// ---------------------------------------------------------------------
// Listes du chœur : fichiers « Concert de Noël.liste.txt » déposés dans le
// dossier Google Drive, un morceau par ligne. Tout le monde les voit ; elles
// ne se modifient que dans Drive.

export const isListFile = (path) => /\.liste\.txt$/i.test(path);

const lineKey = (s) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/’/g, "'")
    .replace(/\s*[/›]\s*/g, "/")
    .replace(/\.midi?$/, "")
    .replace(/[\s_]+/g, " ")
    .trim();
const withoutNumber = (key) => key.replace(/(^|\/)\d+[\s.-]*(?=[^/]+$)/, "$1");

// Texte d'une liste -> chemins des morceaux. Une ligne est un chemin
// (« Mozart/Messe/01 Kyrie ») ou un simple titre, numéro facultatif, s'il n'y
// a qu'un morceau de ce nom. Une ligne non reconnue est gardée telle quelle :
// l'app l'affiche « Introuvable » au lieu de la taire.
export function parseSharedList(text, songNames) {
  const keys = songNames.map((name) => [name, lineKey(name)]);
  const find = (line) => {
    const k = lineKey(line);
    const tests = [
      (key) => key === k,
      (key) => key.endsWith("/" + k),
      (key) => ("/" + withoutNumber(key)).endsWith("/" + k),
    ];
    for (const ok of tests) {
      const hits = keys.filter(([, key]) => ok(key));
      if (hits.length === 1) return hits[0][0];
      if (hits.length > 1) break; // plusieurs morceaux possibles : on ne devine pas
    }
    return line;
  };
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).map((l) => l.trim());
  return [...new Set(lines.filter((l) => l && !l.startsWith("#")).map(find))];
}

// Listes de l'index du site ([{ file, text }]) -> listes de l'app.
export const sharedSetlists = (files, songNames) =>
  files.map(({ file, text }) => ({
    id: "drive:" + file,
    name: file.split("/").pop().replace(/\.liste\.txt$/i, ""),
    songs: parseSharedList(text, songNames),
    shared: true,
  }));

// Liste de l'appareil -> fichier à déposer dans Drive.
export const sharedListFile = (list) => ({
  name: `${list.name.replace(/[/\\:*?"<>|]/g, "-")}.liste.txt`,
  text: list.songs.map((s) => s.replace(/\.midi?$/i, "")).join("\n") + "\n",
});
