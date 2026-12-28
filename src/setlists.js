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
