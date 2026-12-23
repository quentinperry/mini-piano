// npm test : le découpage de l'éditeur suit celui de l'app, sur des cas précis
// et sur tous les morceaux de public/songs/.
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { parseMidi } from "../midi.js";
import { alignSection, buildLyrics, parseLyricsText, linesFromMidiLyrics } from "../lyrics.js";
import * as D from "./doc.js";
import { writeMidiLyrics } from "./midi-write.js";

const SONGS = new URL("../../public/songs/", import.meta.url).pathname;
const songs = readdirSync(SONGS, { recursive: true }).filter((f) => /\.midi?$/i.test(f)).map((f) => {
  const b = readFileSync(SONGS + f);
  const buffer = b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
  const txt = (SONGS + f).replace(/\.midi?$/i, ".paroles.txt");
  return { f, buffer, midi: parseMidi(buffer), text: existsSync(txt) ? readFileSync(txt, "utf8") : null };
});

// Syllabes et instants, vus par l'app
const seen = (lyrics) => lyrics.lines.flatMap((l) => l.syllables.map((s) => `${s.text}${s.joinNext ? "-" : ""}@${s.start?.toFixed(2)}`));
// … et par l'éditeur
const mine = (body, notes) => {
  const on = D.noteOnsets(notes);
  return D.parseBody(body).cells.flatMap((c, i) => (c.hold ? [] : [`${c.text.replace(/~/g, " ")}${c.join ? "-" : ""}@${on[i]?.start.toFixed(2)}`]));
};

test("bibliothèque : mêmes syllabes sur les mêmes notes que l'app", () => {
  let n = 0;
  for (const { f, midi, text } of songs) {
    if (!text) continue;
    midi.tracks.forEach((t, i) => {
      const app = buildLyrics(midi, text, i);
      if (!app || app.source !== "file" || app.timed) return;
      const s = D.sectionFor(text, t.name);
      const body = D.sectionBody(text, s);
      assert.deepEqual(mine(body, t.notes), seen(app), `${f} / ${t.name}`);
      assert.equal(Math.max(0, app.noteCount - D.parseBody(body).cells.length), app.unusedNotes);
      n++;
    });
  }
  assert.ok(n > 20, `${n} pistes`);
});

test("bibliothèque : réécrire toutes les lignes ne change rien", () => {
  for (const { f, text } of songs) {
    if (!text) continue;
    for (const s of D.splitSections(text)) {
      const { lines, cells } = D.parseBody(D.sectionBody(text, s));
      const again = D.parseBody(lines.filter((l) => l.cells.length).map((l) => D.writeCells(l.cells)).join("\n")).cells;
      const key = (c) => [c.text, c.hold, c.join].join();
      assert.deepEqual(again.map(key), cells.map(key), f);
    }
  }
});

test("bibliothèque : paroles intégrées -> texte -> MIDI, sans perte", () => {
  let n = 0;
  for (const { f, buffer, midi } of songs) {
    const silent = [];
    const lyrics = new Map();
    midi.tracks.forEach((t) => {
      if (!t.lyrics.length) return;
      const { text: body, dropped } = D.textFromEvents(t.lyrics, t.notes);
      if (dropped) {
        silent.push(t.name);
        return;
      }
      const on = D.noteOnsets(t.notes);
      lyrics.set(t.index, D.syllablesOf(body, on.length).map((s) => ({ ...s, tick: on[s.i].tick })));
    });
    if (!lyrics.size) continue;
    const out = parseMidi(writeMidiLyrics(buffer, lyrics).buffer);
    midi.tracks.forEach((t, i) => {
      assert.deepEqual(out.tracks[i].notes, t.notes, `${f} / ${t.name} : notes`);
      if (!t.lyrics.length || silent.includes(t.name)) return;
      const plain = (l) => l.syllables.map((s) => s.text.replace(/\u2011/g, "-").replace(/\s+/g, " ")).join("|");
      const a = linesFromMidiLyrics(t.lyrics, t.notes).lines.map(plain);
      const b = linesFromMidiLyrics(out.tracks[i].lyrics, t.notes).lines.map(plain);
      const flat = (x) => x.join("|").replace(/[|~ ]/g, "");
      assert.equal(flat(b), flat(a), `${f} / ${t.name}`);
      n++;
    });
  }
  assert.ok(n > 20, `${n} pistes`);
});

const T = "# note\nKy-ri-e e-lei__-son,\n\nChri-ste _ e-lei-son";
const notes = Array.from({ length: 20 }, (_, i) => ({ start: i, end: i + 1 }));
const read = (b) => seen(alignSection(parseLyricsText("[S]\n" + b)[0], notes)).join(" ").replace(/\.00/g, "");

test("corrections", () => {
  assert.equal(D.setCell(T, 1, "ro-"), T.replace("ri", "ro"));
  assert.equal(D.setCell(T, 1, ""), "# note\nKy_-e e-lei__-son,\n\nChri-ste _ e-lei-son");
  assert.equal(D.setCell(T, 5, "a"), T.replace("lei__-son", "lei- a_ son").replace("lei- a_", "lei-a_"));
  assert.equal(D.pushRight(T, 3), T.replace("Ky-ri-e e", "Ky-ri-e_ e"));
  assert.equal(D.pushRight(T, 8), T.replace("son,", "son,_"));
  assert.equal(D.pullLeft(D.pushRight(T, 8), 8), T);
  assert.equal(D.mergeNext(T, 2), T.replace("e e-", "e~e-"));
  assert.equal(D.splitCell(D.mergeNext(T, 2), 2), T);
  assert.equal(D.toggleBreak(T, 3), T.replace("e e-lei", "e\ne-lei"));
  assert.equal(D.toggleBreak(D.toggleBreak(T, 3), 3), T);
  assert.equal(D.toggleBreak(T, 8), "# note\nKy-ri-e e-lei__-son, Chri-ste_ e-lei-son");
  assert.equal(D.setCell("", 2, "Ah"), "_ _ Ah");
  assert.equal(D.setCell("Ky-ri-", 4, "e"), "Ky-ri__-e");
  assert.equal(D.tidyPunctuation("ciel ! « Oui » : a"), "ciel~! «~Oui~»~: a");
  assert.deepEqual([...D.changedCells(T, D.pushRight(T, 12))], [12, 13, 14]);
});

test("après toute correction, l'éditeur et l'app lisent la même chose", () => {
  let seed = 7;
  const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n;
  const ops = [D.pushRight, D.pullLeft, D.mergeNext, D.splitCell, D.toggleJoin, D.toggleBreak, (b, i) => D.setCell(b, i, ["la", "", "a-men", "ô-", "ciel !"][rnd(5)])];
  for (let run = 0; run < 300; run++) {
    let b = T;
    for (let k = 0; k < 12; k++) {
      const before = b;
      const i = rnd(16);
      const op = rnd(ops.length);
      b = ops[op](b, i);
      const m = mine(b, notes).join(" ").replace(/\.00/g, "");
      assert.equal(m, D.parseBody(b).cells.some((c) => !c.hold) ? read(b) : "", `op ${op} case ${i}\n${before}\n=>\n${b}`);
      assert.ok(b.startsWith("# note"));
    }
  }
});

test("sections", () => {
  const f = "# titre\n\n[Soprano]\nA men\n\n[Alto, Ténor]\nO men\n";
  const s = D.sectionFor(f, "Ténor");
  assert.equal(D.sectionBody(f, s), "O men");
  assert.equal(D.replaceSection(f, s, "O_ men"), f.replace("O men", "O_ men"));
  assert.equal(D.replaceSection(f, D.sectionFor(f, "Soprano"), "A la"), f.replace("A men", "A la"));
  assert.equal(D.sectionFor(f, "Basse"), null);
  assert.equal(D.sectionBody("Ky-ri-e", D.sectionFor("Ky-ri-e", "Basse")), "Ky-ri-e");
  const own = D.detachSection(f, s, "Ténor");
  assert.equal(D.sectionBody(own, D.sectionFor(own, "Ténor")), "O men");
  assert.deepEqual(D.sectionFor(own, "Ténor").names, ["Ténor"]);
  assert.deepEqual(D.sectionFor(own, "Alto").names, ["Alto", "Ténor"]);
});
