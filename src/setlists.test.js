import test from "node:test";
import assert from "node:assert/strict";
import { newSetlist, toggleSong, moveSong, queueAt } from "./setlists.js";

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
