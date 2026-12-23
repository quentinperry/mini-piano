// MusicXML (.musicxml, .xml, .mxl) : lecture des voix et de leurs paroles,
// et réécriture des seules paroles modifiées. Le reste du fichier (mise en
// page, nuances, accords…) n'est pas touché.

import { unzip, zip } from "./zip.js";
import { parseBody } from "./doc.js";

const STEPS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const kids = (el, tag) => [...el.children].filter((c) => c.tagName === tag);
const kid = (el, tag) => kids(el, tag)[0] || null;
const val = (el, tag, or = "") => kid(el, tag)?.textContent.trim() ?? or;

// Octets d'un fichier -> { doc, pack } ; `pack` refait un fichier du même type.
export async function openMusicXml(buffer) {
  const head = new Uint8Array(buffer, 0, Math.min(4, buffer.byteLength));
  const zipped = head[0] === 0x50 && head[1] === 0x4b;
  let files = null;
  let root = null;
  let bytes = new Uint8Array(buffer);
  if (zipped) {
    files = await unzip(buffer);
    const container = files.get("META-INF/container.xml");
    root = container && new TextDecoder().decode(container).match(/full-path\s*=\s*["']([^"']+)/)?.[1];
    if (!files.has(root)) root = [...files.keys()].find((n) => /\.(musicxml|xml)$/i.test(n) && !n.startsWith("META-INF"));
    if (!root) throw new Error("Aucune partition dans ce fichier .mxl.");
    bytes = files.get(root);
  }
  const utf16 = (bytes[0] === 0xff && bytes[1] === 0xfe) || (bytes[0] === 0xfe && bytes[1] === 0xff);
  const encoding = utf16 ? (bytes[0] === 0xff ? "utf-16le" : "utf-16be") : "utf-8";
  const doc = new DOMParser().parseFromString(new TextDecoder(encoding).decode(bytes), "application/xml");
  if (doc.querySelector("parsererror")) throw new Error("Ce fichier MusicXML est endommagé.");
  if (doc.documentElement.tagName === "score-timewise") throw new Error("MusicXML « timewise » non pris en charge : réexportez-le depuis MuseScore.");
  if (doc.documentElement.tagName !== "score-partwise") throw new Error("Ce fichier XML n'est pas une partition MusicXML.");
  return {
    doc,
    zipped,
    async pack(changed) {
      const xml = '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(changed).replace(/^<\?xml[^>]*\?>\s*/, "");
      const data = new TextEncoder().encode(xml);
      return zipped ? zip(new Map([...files].map(([n, d]) => [n, n === root ? data : d]))) : data;
    },
  };
}

// Paroles d'une note pour un couplet : { text, join, end } ou null.
function readLyric(notes, verse) {
  for (const note of notes) {
    for (const ly of kids(note, "lyric")) {
      if ((ly.getAttribute("number") || "1") !== verse) continue;
      const text = kids(ly, "text").map((t) => t.textContent.trim()).filter(Boolean).join("~");
      if (!text) continue;
      const syllabic = kids(ly, "syllabic").pop()?.textContent.trim();
      const end = kid(ly, "end-paragraph") ? "//" : kid(ly, "end-line") ? "/" : "";
      return { el: ly, text, join: syllabic === "begin" || syllabic === "middle", end };
    }
  }
  return null;
}

// Partition -> { tracks, duration, verses, fifths, measures }. Une piste par
// voix de chaque portée ; mesures dans l'ordre écrit, sans les reprises.
export function readScore(doc) {
  const names = new Map([...doc.querySelectorAll("part-list > score-part")].map((p) => [p.getAttribute("id"), val(p, "part-name") || p.getAttribute("id")]));
  const tempos = [];
  const voices = [];
  const verses = new Set();
  let fifths = null;
  let measures = [];
  let repeats = false;
  for (const part of kids(doc.documentElement, "part")) {
    let divisions = 1;
    let start = 0; // en noires
    const own = new Map();
    const starts = [];
    for (const measure of kids(part, "measure")) {
      let now = start;
      let far = start;
      let onset = start;
      starts.push({ q: start, label: measure.getAttribute("number") || "" });
      for (const el of measure.children) {
        const dur = () => Number(val(el, "duration", 0)) / divisions;
        if (el.tagName === "attributes") {
          divisions = Number(val(el, "divisions", divisions)) || 1;
          const key = kid(el, "key");
          if (key && fifths === null) fifths = Number(val(key, "fifths", 0));
        } else if (el.tagName === "backup") now -= dur();
        else if (el.tagName === "forward") now += dur();
        else if (el.tagName === "barline") repeats = repeats || Boolean(kid(el, "repeat"));
        else if (el.tagName === "sound" || el.tagName === "direction") {
          const bpm = Number((el.tagName === "sound" ? el : kid(el, "sound"))?.getAttribute("tempo"));
          if (bpm) tempos.push({ q: now, bpm });
        } else if (el.tagName === "note" && !kid(el, "grace")) {
          const chord = Boolean(kid(el, "chord"));
          if (!chord) {
            onset = now;
            now += dur();
          }
          const pitch = kid(el, "pitch");
          if (pitch) {
            const staff = val(el, "staff", "1");
            const id = `${staff}/${val(el, "voice", "1")}`;
            if (!own.has(id)) own.set(id, { staff, onsets: [] });
            const { onsets } = own.get(id);
            const step = val(pitch, "step");
            const octave = Number(val(pitch, "octave"));
            const alter = Math.round(Number(val(pitch, "alter", 0)));
            const p = { midi: 12 * (octave + 1) + STEPS[step] + alter, pos: octave * 7 + "CDEFGAB".indexOf(step), alter };
            for (const ly of kids(el, "lyric")) if (kid(ly, "text")) verses.add(ly.getAttribute("number") || "1");
            const ties = kids(el, "tie").map((t) => t.getAttribute("type"));
            const last = onsets[onsets.length - 1];
            const end = onset + dur();
            if (last && Math.abs(last.q - onset) < 1e-6) {
              last.pitches.push(p);
              last.els.push(el);
            } else if (ties.includes("stop") && !kids(el, "lyric").some((ly) => kid(ly, "text")) && last && Math.abs(last.qEnd - onset) < 1e-6 && last.pitches.some((x) => x.midi === p.midi)) {
              last.tied = end; // prolongation, sauf si un couplet y place une syllabe
            } else onsets.push({ q: onset, qEnd: end, pitches: [p], els: [el] });
            const cur = onsets[onsets.length - 1];
            if (cur.tied) cur.qEnd = Math.max(cur.qEnd, cur.tied);
          }
        }
        far = Math.max(far, now);
      }
      start = far;
    }
    if (starts.length > measures.length) measures = starts;
    const name = names.get(part.getAttribute("id")) || "Partie";
    [...own.values()].forEach((v, i) => voices.push({ name: own.size > 1 ? `${name} (voix ${i + 1})` : name, onsets: v.onsets }));
  }

  tempos.sort((a, b) => a.q - b.q);
  if (!tempos.length || tempos[0].q > 0) tempos.unshift({ q: 0, bpm: tempos[0]?.bpm || 90 });
  const map = [];
  for (const t of tempos) {
    const p = map[map.length - 1];
    map.push({ ...t, sec: p ? p.sec + ((t.q - p.q) * 60) / p.bpm : 0 });
  }
  const seconds = (q) => {
    const p = map.filter((x) => x.q <= q + 1e-9).pop();
    return p.sec + ((q - p.q) * 60) / p.bpm;
  };

  const used = new Map();
  const tracks = voices.filter((v) => v.onsets.length).map((v) => {
    const n = (used.get(v.name) || 0) + 1;
    used.set(v.name, n);
    const onsets = v.onsets.map((o) => ({ ...o, start: seconds(o.q), end: seconds(o.qEnd) }));
    return {
      name: n > 1 ? `${v.name} ${n}` : v.name,
      onsets,
      notes: onsets.flatMap((o) => o.pitches.map((p) => ({ midi: p.midi, velocity: 90, start: o.start, end: o.end }))),
    };
  });
  if (!tracks.length) throw new Error("Cette partition ne contient aucune note.");
  return {
    tracks,
    verses: [...verses].sort((a, b) => a.localeCompare(b, "fr", { numeric: true })),
    fifths: fifths || 0,
    measures,
    repeats,
    duration: Math.max(...tracks.flatMap((t) => t.onsets.map((o) => o.end))),
  };
}

// Paroles d'un couplet, sous la forme d'événements comme ceux d'un MIDI.
export function verseEvents(track, verse) {
  const out = [];
  let brk = "";
  for (const o of track.onsets) {
    const ly = readLyric(o.els, verse);
    if (!ly) continue;
    out.push({ time: o.start, text: `${brk === "//" ? "\\" : brk}${ly.text}${ly.join ? "-" : " "}` });
    brk = ly.end;
  }
  // une marque de fin de ligne suffit pour que toutes soient lues telles quelles
  return out;
}

// Écrit le texte `body` comme couplet `verse` de la voix. Seules les notes dont
// la syllabe change sont touchées. Renvoie le nombre de notes modifiées.
export function writeVerse(track, verse, body, withBreaks = true) {
  const { cells } = parseBody(body);
  let changed = 0;
  let inWord = false;
  const like = track.onsets.map((o) => readLyric(o.els, verse)?.el).find(Boolean);
  track.onsets.forEach((o, i) => {
    const c = cells[i];
    const old = readLyric(o.els, verse);
    if (!c || c.hold) {
      if (old) {
        old.el.remove();
        changed++;
      }
      return;
    }
    let after = i + 1;
    while (cells[after]?.hold) after++;
    const end = (withBreaks && cells[after]?.brk) || "";
    const extend = !c.join && after > i + 1 && after - 1 < track.onsets.length;
    const same = old && old.text === c.text && old.join === c.join && old.end === end;
    const began = old && /^(middle|end)$/.test(kids(old.el, "syllabic").pop()?.textContent.trim() || "");
    if (same && began === inWord && (Boolean(kid(old.el, "extend")) === extend || c.join)) {
      inWord = c.join;
      return;
    }
    const doc = o.els[0].ownerDocument;
    const ly = doc.createElement("lyric");
    for (const a of (old?.el || like)?.attributes || []) ly.setAttribute(a.name, a.value);
    ly.setAttribute("number", verse);
    const add = (tag, text) => {
      const el = doc.createElement(tag);
      if (text) el.textContent = text;
      ly.append(el);
    };
    add("syllabic", inWord ? (c.join ? "middle" : "end") : c.join ? "begin" : "single");
    c.text.split("~").forEach((t, k) => {
      if (k) add("elision", "\u203f");
      add("text", t);
    });
    if (extend) add("extend");
    if (end) add(end === "//" ? "end-paragraph" : "end-line");
    // un trait de prolongation seul (parole sans texte) laisse la place
    for (const el of o.els) for (const x of kids(el, "lyric")) if (x !== old?.el && !kid(x, "text") && (x.getAttribute("number") || "1") === verse) x.remove();
    if (old) old.el.replaceWith(ly);
    else {
      // ordre imposé par le format : paroles après les notations et les
      // autres couplets, avant <play> et <listen>
      const before = [...o.els[0].children].find((x) => x.tagName === "play" || x.tagName === "listen");
      o.els[0].insertBefore(ly, before || null);
    }
    inWord = c.join;
    changed++;
  });
  return changed;
}
