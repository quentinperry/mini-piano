// Ouverture d'un morceau, quel que soit son format, et export.
//
// Un morceau : { kind: "midi" | "xml", name, base, ext, key, tracks, verses,
// duration, repeats, initial: { couplet: texte } }. Une piste : { name, notes,
// onsets: [{ start, end, len, bar, glyphs }], clef, bars }, une attaque (donc
// une syllabe possible) par entrée de `onsets`.

import { parseMidi } from "../midi.js";
import { noteOnsets } from "../lyrics.js";
import { detectVoice } from "../voices.js";
import { readMeter, writeMidiLyrics } from "./midi-write.js";
import { openMusicXml, readScore, verseEvents, writeVerse } from "./musicxml.js";
import * as D from "./doc.js";

export const isSongFile = (name) => /\.(midi?|mxl|musicxml|xml)$/i.test(name);

export function decodeText(buffer) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buffer).replace(/\r\n?/g, "\n");
  } catch (err) {
    return new TextDecoder("windows-1252").decode(buffer).replace(/\r\n?/g, "\n");
  }
}

// ---------- écriture des hauteurs ----------

const FIFTHS = "FCGDAEB";
// Altération donnée par l'armure à une note (F, C…).
function keyAlter(letter, fifths) {
  const n = FIFTHS.indexOf(letter);
  if (fifths > 0) return n < fifths ? 1 : 0;
  return 6 - n < -fifths ? -1 : 0;
}

// Un MIDI ne dit pas « fa dièse » ou « sol bémol » : on prend l'écriture la
// plus proche de la tonalité sur le cycle des quintes.
function spell(midi, fifths) {
  let n = fifths - 3;
  while ((((n * 7) % 12) + 12) % 12 !== midi % 12) n++;
  const letter = FIFTHS[(((n + 1) % 7) + 7) % 7];
  const alter = Math.floor((n + 1) / 7);
  const octave = Math.floor((midi - alter) / 12) - 1;
  return { pos: octave * 7 + "CDEFGAB".indexOf(letter), alter };
}

const SIGNS = { "-2": "♭♭", "-1": "♭", 0: "♮", 1: "♯", 2: "𝄪" };
const glyph = ({ pos, alter }, fifths) => ({
  pos,
  sign: alter === keyAlter("CDEFGAB"[pos % 7], fifths) ? "" : SIGNS[alter] || "",
});

// Clé selon la tessiture ; `bottom` : position de la ligne du bas.
function clefFor(track) {
  const voice = detectVoice(track.name);
  const mean = track.notes.reduce((a, n) => a + n.midi, 0) / track.notes.length;
  if (voice === "tenor") return { name: "sol, une octave plus bas", bottom: 23 };
  if (voice === "basse" || (!voice && mean < 57)) return { name: "fa", bottom: 18 };
  return { name: "sol", bottom: 30 };
}

// ---------- ouverture ----------

export async function openSong(name, buffer, companion = null) {
  const midi = /\.midi?$/i.test(name) || new TextDecoder("latin1").decode(buffer.slice(0, 4)) === "MThd";
  const song = midi ? openMidi(buffer) : await openScore(buffer);
  song.name = name;
  song.ext = name.match(/\.[^.]+$/)?.[0] || (midi ? ".mid" : ".musicxml");
  song.base = name.replace(/^.*\//, "").replace(/\.[^.]+$/, "");
  song.key = `editeur-paroles:${name}:${buffer.byteLength}`;
  if (companion !== null) song.initial[song.verses[0]] = companion;
  return song;
}

function openMidi(buffer) {
  const midi = parseMidi(buffer);
  const { quarter, signatures, fifths } = readMeter(buffer);
  const lastTick = Math.max(...midi.tracks.map((t) => t.notes.reduce((a, n) => Math.max(a, n.tick), 0)));
  const bars = [];
  signatures.forEach((s, i) => {
    const until = signatures[i + 1]?.tick ?? lastTick + 1;
    for (let t = s.tick; t < until; t += s.ticks) bars.push(t);
  });
  const tracks = midi.tracks.map((t) => {
    let bar = 0;
    const onsets = noteOnsets(t.notes).map((o) => {
      while (bar + 1 < bars.length && bars[bar + 1] <= o.tick) bar++;
      const chord = t.notes.filter((n) => n.start >= o.start && n.start - o.start < 0.03);
      return {
        ...o,
        at: o.tick / quarter,
        len: Math.max(...chord.map((n) => n.endTick - n.tick)) / quarter,
        bar,
        label: String(bar + 1),
        glyphs: [...new Set(chord.map((n) => n.midi))].map((m) => glyph(spell(m, fifths), fifths)),
      };
    });
    return { ...t, onsets, clef: clefFor(t) };
  });
  const { text, dropped } = D.textFromTracks(tracks);
  return { kind: "midi", buffer, tracks, duration: midi.duration, verses: ["1"], initial: { 1: text }, dropped };
}

async function openScore(buffer) {
  const file = await openMusicXml(buffer);
  const score = readScore(file.doc);
  const { fifths, measures } = score;
  const tracks = score.tracks.map((t) => {
    let bar = 0;
    const onsets = t.onsets.map((o) => {
      while (bar + 1 < measures.length && measures[bar + 1].q <= o.q + 1e-6) bar++;
      return {
        ...o,
        at: o.q,
        len: o.qEnd - o.q,
        bar,
        label: measures[bar].label,
        glyphs: o.pitches.map((p) => glyph(p, fifths)),
      };
    });
    return { ...t, onsets, clef: clefFor(t) };
  });
  const verses = score.verses.length ? score.verses : ["1"];
  const initial = {};
  for (const v of verses) {
    initial[v] = D.textFromTracks(tracks.map((t) => ({ ...t, lyrics: verseEvents(t, v) }))).text;
  }
  return { kind: "xml", file, tracks, duration: score.duration, repeats: score.repeats, verses, initial, embedded: { ...initial }, dropped: {} };
}

// ---------- export ----------

// Texte d'une piste, ou null si elle n'a pas de section (ou des lignes
// minutées, qui ne disent pas quelle note porte quelle syllabe).
function trackBody(text, track) {
  const s = D.sectionFor(text, track.name);
  if (!s) return null;
  const body = D.sectionBody(text, s);
  return D.parseBody(body).timed ? null : body;
}

// MIDI ou partition d'origine avec les paroles de l'éditeur :
// { data, tracks: noms des pistes dont les paroles ont changé }.
export async function exportSong(song, texts) {
  const done = new Set();
  if (song.kind === "midi") {
    const lyrics = new Map();
    for (const t of song.tracks) {
      const body = trackBody(texts[1] || "", t);
      if (body === null || body === D.textFromEvents(t.lyrics, t.notes).text) continue;
      lyrics.set(t.index, D.syllablesOf(body, t.onsets.length).map((s) => ({ ...s, tick: t.onsets[s.i].tick })));
      done.add(t.name);
    }
    return { data: lyrics.size ? writeMidiLyrics(song.buffer, lyrics) : new Uint8Array(song.buffer), tracks: [...done] };
  }
  // On écrit dans une copie : le même export peut être refait après coup.
  const doc = song.file.doc.cloneNode(true);
  const breaks = Boolean(doc.querySelector("lyric > end-line, lyric > end-paragraph"));
  const copy = readScore(doc);
  for (const [verse, text] of Object.entries(texts)) {
    copy.tracks.forEach((t, i) => {
      const body = trackBody(text, song.tracks[i]);
      const s = D.sectionFor(song.embedded[verse] || "", t.name);
      const before = s ? D.sectionBody(song.embedded[verse], s) : null;
      if (body === null || body === before) return;
      if (writeVerse(t, verse, body, breaks)) done.add(t.name);
    });
  }
  return { data: await song.file.pack(doc), tracks: [...done] };
}
