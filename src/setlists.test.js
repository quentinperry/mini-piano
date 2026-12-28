import test from "node:test";
import assert from "node:assert/strict";
import { newSetlist, toggleSong, moveSong, queueAt, parseSharedList, sharedSetlists, sharedListFile } from "./setlists.js";

const list = { ...newSetlist("Concert"), songs: ["a.mid", "b.mid", "c.mid"] };

test("ajouter, retirer, déplacer", () => {
  assert.deepEqual(toggleSong(list, "d.mid").songs, ["a.mid", "b.mid", "c.mid", "d.mid"]);
  assert.deepEqual(toggleSong(list, "b.mid").songs, ["a.mid", "c.mid"]);
  assert.deepEqual(moveSong(list, 2, -1).songs, ["a.mid", "c.mid", "b.mid"]);
  assert.equal(moveSong(list, 0, -1), list);
  assert.equal(moveSong(list, 2, 1), list);
});

test("voisins : bornes, morceau disparu sauté, morceau hors liste", () => {
  assert.deepEqual(queueAt(list, "a.mid", list.songs), { position: 1, total: 3, prev: null, next: "b.mid" });
  assert.deepEqual(queueAt(list, "c.mid", ["a.mid", "c.mid"]), { position: 2, total: 2, prev: "a.mid", next: null });
  assert.equal(queueAt(list, "z.mid", ["z.mid"]), null);
  assert.equal(queueAt(undefined, "a.mid", ["a.mid"]), null);
});

const songs = ["Mozart/Messe/01 Kyrie.mid", "Fauré/Messe basse/01 Kyrie.mid", "Noël/13 - Stille Nacht.mid", "Rameau/Hymne à la nuit.mid"];

test("liste du chœur : chemins, titres, commentaires, lignes inconnues", () => {
  const text = "\uFEFF# Programme\r\nMozart/Messe/01 Kyrie.mid\r\n\r\nstille nacht\r\nRameau › Hymne a la nuit\r\nRameau/Hymne à la nuit\r\nKyrie\r\nInconnu\r\n";
  assert.deepEqual(parseSharedList(text, songs), [songs[0], songs[2], songs[3], "Kyrie", "Inconnu"]);
});

test("liste exportée puis relue depuis Drive : identique", () => {
  const { name, text } = sharedListFile({ name: "Concert 12/06", songs });
  assert.equal(name, "Concert 12-06.liste.txt");
  const [l] = sharedSetlists([{ file: "Listes/" + name, text }], songs);
  assert.deepEqual(l, { id: "drive:Listes/" + name, name: "Concert 12-06", songs, shared: true });
});
