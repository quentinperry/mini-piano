// Modèle de l'éditeur : le texte du fichier .paroles.txt est la seule source.
// Chaque section est découpée en « cases », une par note : une syllabe ou une
// tenue (« _ »). Une correction faite sur une note réécrit seulement la ligne
// concernée ; commentaires et autres lignes restent tels quels.
//
// Le découpage doit rester le même que celui de l'app (src/lyrics.js) :
// doc.test.js compare les deux sur toute la bibliothèque.

import { parseLyricsText, pickSection, linesFromMidiLyrics, noteOnsets } from "../lyrics.js";
import { normalizeName } from "../voices.js";

const TIME = /^\[\d{1,3}:\d{1,2}(?:[.,]\d+)?\]/;
const HEADER = /^\[([^\]]+)\]$/;

// ---------- fichier <-> sections ----------

// [{ names, headerStart, start, end }] : `start`-`end` délimite le texte de la
// section dans le fichier. Le texte placé avant toute section vaut pour tous.
export function splitSections(text) {
  const out = [];
  let pos = 0;
  let current = { names: ["*"], headerStart: 0, start: 0, end: 0, implicit: true };
  for (const raw of text.split("\n")) {
    const line = raw.replace(/^\uFEFF/, "").trim();
    const m = line.match(HEADER);
    if (m && !TIME.test(line)) {
      current.end = pos;
      out.push(current);
      const next = Math.min(pos + raw.length + 1, text.length);
      current = { names: m[1].split(/[,/]/).map((s) => s.trim()).filter(Boolean), headerStart: pos, start: next, end: next };
    }
    pos += raw.length + 1;
  }
  current.end = text.length;
  out.push(current);
  return out.filter((s) => !s.implicit || hasLyrics(text.slice(s.start, s.end)));
}

const hasLyrics = (body) => body.split("\n").some((l) => l.trim() && !l.trim().startsWith("#"));

// Section du fichier utilisée par une piste : même choix que l'app.
export function sectionFor(text, trackName) {
  const sections = splitSections(text);
  const found = pickSection(sections, trackName);
  if (found && hasLyrics(text.slice(found.start, found.end))) return found;
  // L'app ignore les sections vides ; on n'en garde une que si elle porte
  // exactement le nom de la piste (texte effacé en cours de saisie).
  const filled = pickSection(sections.filter((s) => hasLyrics(text.slice(s.start, s.end))), trackName);
  const own = sections.find((s) => s.names.some((n) => normalizeName(n) === normalizeName(trackName)));
  return own || filled || null;
}

export const sectionBody = (text, s) => text.slice(s.start, s.end).replace(/\s+$/, "");

export function replaceSection(text, s, body) {
  const after = text.slice(s.end);
  let before = text.slice(0, s.start);
  if (before && !before.endsWith("\n")) before += "\n";
  return before + body + (after ? "\n\n" : "\n") + after;
}

export function addSection(text, name, body = "") {
  const head = text.replace(/\s+$/, "");
  return `${head}${head ? "\n\n" : ""}[${name}]\n${body}\n`;
}

// ---------- section <-> cases ----------

function lineCells(text, offset) {
  const cells = [];
  for (const w of text.matchAll(/\S+/g)) {
    const word = w[0];
    const parts = word.split("-");
    let pos = offset + w.index;
    parts.forEach((part, i) => {
      const holds = part.match(/_*$/)[0].length;
      const syl = part.slice(0, part.length - holds);
      if (syl) {
        const later = parts.slice(i + 1).some((p) => p.replace(/_/g, ""));
        cells.push({ text: syl, join: later || word.endsWith("-"), start: pos, end: pos + syl.length });
      }
      for (let k = 0; k < holds; k++) {
        const at = pos + syl.length + k;
        cells.push({ hold: true, start: at, end: at + 1 });
      }
      pos += part.length + 1;
    });
  }
  return cells;
}

// { lines: [{ raw, cells }], cells, timed } ; chaque case connaît sa ligne et
// sa position dans le texte. `brk` : "/" ou "//" si elle ouvre une ligne ou un
// paragraphe.
export function parseBody(body) {
  let pos = 0;
  let timed = false;
  let blank = false;
  const cells = [];
  const lines = body.split("\n").map((raw, li) => {
    const t = raw.trim();
    let own = [];
    if (!t) blank = true;
    else if (!t.startsWith("#")) {
      if (TIME.test(t)) timed = true;
      own = lineCells(raw, pos);
      own.forEach((c) => (c.line = li));
      if (own.length) {
        own[0].brk = !cells.length ? "" : blank ? "//" : "/";
        blank = false;
      }
      cells.push(...own);
    }
    pos += raw.length + 1;
    return { raw, cells: own };
  });
  return { lines, cells, timed };
}

export function writeCells(cells) {
  let out = "";
  let joined = false; // un tiret attend d'être écrit après les tenues
  cells.forEach((c, i) => {
    const next = cells[i + 1];
    if (c.hold) out += "_";
    else {
      out += c.text;
      joined = c.join;
    }
    if (next && next.hold && (!c.hold || i > 0)) return;
    if (joined) out += "-";
    else if (next) out += " ";
    joined = false;
  });
  return out;
}

const keyOf = (c) => (!c ? "" : c.hold ? "_" : c.text + (c.join ? "-" : ""));
const same = (a, b) => a.length === b.length && a.every((c, i) => keyOf(c) === keyOf(b[i]));

// Une ligne dont les cases n'ont pas bougé garde son écriture d'origine.
const rebuild = (lines) =>
  lines.map((l) => (l.dirty && !(l.raw && same(lineCells(l.raw, 0), l.cells)) ? writeCells(l.cells) : l.raw)).join("\n");

// Applique `change(cells, k, line)` à la ligne de la case n° i.
function onLine(body, i, change) {
  const doc = parseBody(body);
  const cell = doc.cells[i];
  if (!cell) return body;
  const line = doc.lines[cell.line];
  change(line.cells, line.cells.indexOf(cell), line, doc);
  line.dirty = true;
  // une ligne vidée disparaît, sinon elle deviendrait un paragraphe
  return rebuild(line.cells.length ? doc.lines : doc.lines.filter((l) => l !== line));
}

// ---------- corrections ----------

// Espace avant « ! ? ; : » » et après « « » : relié à la syllabe par « ~ »,
// sinon le signe prendrait une note. Même longueur : le curseur ne bouge pas.
export const tidyPunctuation = (s) => s.replace(/(\S)[ \u00a0\u202f](?=[!?;:»]+(\s|$))/g, "$1~").replace(/«[ \u00a0\u202f](?=\S)/g, "«~");

// Ce qu'on tape sur une note : une syllabe (tiret final = le mot continue),
// ou plusieurs d'un coup. Vide : la note tient la syllabe précédente.
export function setCell(body, i, value) {
  const typed = lineCells(tidyPunctuation(value.trim()), 0);
  if (!typed.length) typed.push({ hold: true });
  const doc = parseBody(body);
  if (i < doc.cells.length) return onLine(body, i, (cells, k) => cells.splice(k, 1, ...typed));
  // au-delà du texte : les notes sautées tiennent la dernière syllabe
  if (!doc.cells.length && typed.every((c) => c.hold)) return body;
  const fill = Array.from({ length: i - doc.cells.length }, () => ({ hold: true }));
  if (!doc.cells.length) return (body.trim() ? body.replace(/\s+$/, "") + "\n" : "") + writeCells([...fill, ...typed]);
  return onLine(body, doc.cells.length - 1, (cells) => cells.push(...fill, ...typed));
}

// La case i et toutes les suivantes avancent d'une note.
export const pushRight = (body, i) => onLine(body, i, (cells, k, line, doc) => {
  if (k > 0 || cells[0].hold || !i) return cells.splice(k, 0, { hold: true });
  // début de ligne : la tenue prolonge la fin de la ligne précédente
  const prev = doc.lines[doc.cells[i - 1].line];
  prev.cells.push({ hold: true });
  prev.dirty = true;
});

// La case i disparaît, les suivantes reculent d'une note.
export const pullLeft = (body, i) => onLine(body, i, (cells, k) => cells.splice(k, 1));

// Deux syllabes sur la même note (élision).
export function mergeNext(body, i) {
  const { cells } = parseBody(body);
  const next = cells.findIndex((c, k) => k > i && !c.hold);
  if (!cells[i] || cells[i].hold || next < 0) return body;
  const { text, join } = cells[next];
  const joined = onLine(body, i, (line, k) => {
    line[k] = { text: `${line[k].text}~${text}`, join };
  });
  return pullLeft(joined, next);
}

// Sépare une élision : la seconde syllabe prend la note suivante.
export const splitCell = (body, i) => onLine(body, i, (cells, k) => {
  const c = cells[k];
  if (c.hold || !c.text.includes("~")) return;
  const at = c.text.indexOf("~");
  cells.splice(k, 1, { text: c.text.slice(0, at), join: false }, { text: c.text.slice(at + 1), join: c.join });
});

export const toggleJoin = (body, i) => onLine(body, i, (cells, k) => {
  if (!cells[k].hold) cells[k] = { ...cells[k], join: !cells[k].join };
});

// Ouvre une ligne à partir de la case i, ou la recolle à la précédente.
export function toggleBreak(body, i) {
  const doc = parseBody(body);
  const cell = doc.cells[i];
  if (!cell || !i) return body;
  const line = doc.lines[cell.line];
  const k = line.cells.indexOf(cell);
  if (k > 0) {
    const rest = line.cells.splice(k);
    doc.lines.splice(cell.line + 1, 0, { cells: rest, dirty: true });
    line.dirty = true;
    return rebuild(doc.lines);
  }
  const before = doc.lines[doc.cells[i - 1].line];
  before.cells.push(...line.cells);
  before.dirty = true;
  const from = doc.lines.indexOf(before);
  // les lignes vides entre les deux partent, les commentaires restent
  return rebuild(doc.lines.filter((l, n) => l !== line && !(n > from && n < cell.line && !l.raw.trim())));
}

// Cases dont la syllabe n'est plus la même : l'effet d'une correction.
export function changedCells(before, after) {
  const a = parseBody(before).cells;
  const b = parseBody(after).cells;
  const out = new Set();
  for (let i = 0; i < Math.max(a.length, b.length); i++) if (keyOf(a[i]) !== keyOf(b[i])) out.add(i);
  return out;
}

// Donne à une piste sa propre copie d'une section partagée. Placée avant
// l'autre, elle l'emporte à égalité (voir pickSection) ; le texte sans section
// vaut [Tous] et passe toujours après.
export function detachSection(text, s, name) {
  const body = sectionBody(text, s);
  if (s.implicit) return addSection(text, name, body);
  return `${text.slice(0, s.headerStart)}[${name}]\n${body}\n\n${text.slice(s.headerStart)}`;
}

// Nom de piste utilisable comme titre de section.
export const sectionTitle = (name) => name.replace(/[[\],/]+/g, " ").replace(/\s+/g, " ").trim() || "Tous";

// ---------- paroles intégrées -> texte ----------

// Paroles d'une piste (événements minutés) écrites au format .paroles.txt :
// { text, dropped }. Certains MIDI donnent à une voix qui se tait le texte des
// autres : ces syllabes sans note (`dropped`) ne peuvent pas être gardées.
export function textFromEvents(events, notes) {
  if (!events || !events.length) return { text: "", dropped: 0 };
  const { lines } = linesFromMidiLyrics(events, notes);
  const onsets = noteOnsets(notes);
  const out = [];
  let dropped = 0;
  let last = -1; // dernière note servie
  let lastSyl = null;
  for (const l of lines) {
    const cells = [];
    for (const s of l.syllables) {
      let at = Math.max(0, last);
      while (at + 1 < onsets.length && Math.abs(onsets[at + 1].start - s.start) <= Math.abs(onsets[at].start - s.start)) at++;
      const o = onsets[at];
      if (s.start < o.start - 0.08 || s.start > Math.max(o.end, o.start + 0.08)) {
        dropped++;
        continue;
      }
      const text = s.text.trim().replace(/\s+/g, "~").replace(/-/g, "\u2011").replace(/_/g, "");
      if (!text) continue;
      if (at === last && lastSyl) {
        lastSyl.text += (lastSyl.join ? "" : "~") + text;
        lastSyl.join = s.joinNext;
        continue;
      }
      // tenues : à la suite de la syllabe qu'elles prolongent
      const target = cells.length || !out.length ? cells : out[out.length - 1].cells;
      for (let k = last + 1; k < at; k++) target.push({ hold: true });
      lastSyl = { text, join: s.joinNext };
      cells.push(lastSyl);
      last = at;
    }
    if (cells.length) out.push({ cells, paragraph: l.paragraph });
  }
  // « [O] » seul sur sa ligne serait lu comme un titre de section
  for (let i = out.length - 2; i >= 0; i--) {
    if (!HEADER.test(writeCells(out[i].cells))) continue;
    out[i].cells.push(...out[i + 1].cells);
    out.splice(i + 1, 1);
  }
  return { text: out.map((l, i) => (i && l.paragraph ? "\n" : "") + writeCells(l.cells)).join("\n"), dropped };
}

// Fichier complet à partir des paroles intégrées de toutes les pistes :
// { text, dropped: { nom de piste: nombre } }.
export function textFromTracks(tracks) {
  const dropped = {};
  let text = "";
  for (const t of tracks) {
    const r = textFromEvents(t.lyrics, t.notes);
    if (r.text) text = addSection(text, sectionTitle(t.name), r.text);
    if (r.dropped) dropped[t.name] = r.dropped;
  }
  return { text, dropped };
}

// Paroles d'une piste -> [{ i, text, join, brk }], une entrée par syllabe.
export function syllablesOf(body, noteCount) {
  let brk = "";
  const out = [];
  parseBody(body).cells.forEach((c, i) => {
    if (c.brk) brk = c.brk;
    if (c.hold || i >= noteCount) return;
    out.push({ i, text: c.text, join: c.join, brk });
    brk = "";
  });
  return out;
}

export { noteOnsets, parseLyricsText };
