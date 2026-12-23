// Réécriture d'un MIDI : seules les paroles des pistes modifiées changent,
// tout le reste (notes, tempos, instruments) est recopié octet pour octet.

function readVLQ(bytes, pos) {
  let value = 0;
  let b;
  do {
    b = bytes[pos++];
    value = (value << 7) | (b & 0x7f);
  } while (b & 0x80);
  return [value, pos];
}

function vlq(n) {
  const out = [n & 0x7f];
  while ((n >>= 7)) out.unshift((n & 0x7f) | 0x80);
  return out;
}

const u32 = (b, p) => ((b[p] << 24) | (b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3]) >>> 0;

// [{ start, end }] : contenu de chaque bloc MTrk.
function trackChunks(bytes) {
  const out = [];
  let pos = 8 + u32(bytes, 4);
  while (pos + 8 <= bytes.length && String.fromCharCode(...bytes.subarray(pos, pos + 4)) === "MTrk") {
    const end = Math.min(pos + 8 + u32(bytes, pos + 4), bytes.length);
    out.push({ start: pos + 8, end });
    pos = end;
  }
  return out;
}

// Événements d'une piste : { tick, status, meta, data } avec statut explicite.
function readEvents(bytes, { start, end }) {
  const out = [];
  let pos = start;
  let tick = 0;
  let running = 0;
  while (pos < end) {
    let delta;
    [delta, pos] = readVLQ(bytes, pos);
    tick += delta;
    let status = bytes[pos];
    if (status & 0x80) pos++;
    else status = running;
    if (!status) throw new Error("Piste MIDI endommagée.");
    const from = pos;
    let meta = null;
    if (status === 0xff) {
      meta = bytes[pos];
      const [len, p] = readVLQ(bytes, pos + 1);
      pos = p + len;
      out.push({ tick, status, meta, data: bytes.subarray(from, pos), body: bytes.subarray(p, pos) });
      if (meta === 0x2f) break;
      continue;
    }
    if (status >= 0xf0) {
      const [len, p] = readVLQ(bytes, pos);
      pos = p + len;
    } else {
      running = status;
      pos += (status & 0xe0) === 0xc0 ? 1 : 2;
    }
    out.push({ tick, status, meta, data: bytes.subarray(from, pos) });
  }
  return out;
}

// Mesures et armure : { quarter, signatures: [{ tick, ticks }], fifths }.
export function readMeter(buffer) {
  const bytes = new Uint8Array(buffer);
  const quarter = (bytes[12] << 8) | bytes[13];
  const signatures = [];
  let fifths = 0;
  if (quarter & 0x8000) return { quarter: 480, signatures: [], fifths };
  for (const chunk of trackChunks(bytes)) {
    for (const e of readEvents(bytes, chunk)) {
      if (e.meta === 0x58) signatures.push({ tick: e.tick, ticks: (quarter * 4 * e.body[0]) / 2 ** e.body[1], beat: (quarter * 4) / 2 ** e.body[1] });
      if (e.meta === 0x59 && !fifths) fifths = (e.body[0] << 24) >> 24;
    }
  }
  signatures.sort((a, b) => a.tick - b.tick);
  if (!signatures.length || signatures[0].tick > 0) signatures.unshift({ tick: 0, ticks: quarter * 4, beat: quarter });
  return { quarter, signatures, fifths };
}

// `lyrics` : Map(numéro de piste dans le fichier -> [{ tick, text, join, brk }]).
export function writeMidiLyrics(buffer, lyrics) {
  const bytes = new Uint8Array(buffer);
  const chunks = trackChunks(bytes);
  const parts = [bytes.subarray(0, 8 + u32(bytes, 4))];
  chunks.forEach((chunk, i) => {
    if (!lyrics.has(i)) {
      parts.push(bytes.subarray(chunk.start - 8, chunk.end));
      return;
    }
    const enc = new TextEncoder();
    const added = lyrics.get(i).map((s, k) => {
      const mark = k === 0 ? "/" : s.brk === "//" ? "\\" : s.brk;
      // trois mots ou plus dans un événement passeraient pour une mention
      // d'auteur (voir linesFromMidiLyrics) : les élisions y restent en « ~ »
      const words = s.text.split("~").length > 2 ? s.text : s.text.replace("~", " ");
      const text = enc.encode(mark + words + (s.join ? "-" : " "));
      return { tick: s.tick, status: 0xff, data: [0x05, ...vlq(text.length), ...text] };
    });
    const kept = readEvents(bytes, chunk).filter((e) => e.meta !== 0x05);
    const out = [];
    let tick = 0;
    const put = (e) => {
      out.push(...vlq(e.tick - tick), e.status, ...e.data);
      tick = e.tick;
    };
    // à instant égal : fins de notes, puis la parole, puis l'attaque
    const attack = (e) => (e.status & 0xf0) === 0x90 && e.data[1] > 0;
    for (const e of kept) {
      while (added.length && (added[0].tick < e.tick || (added[0].tick === e.tick && (attack(e) || e.meta === 0x2f)))) put(added.shift());
      put(e);
    }
    const n = out.length;
    parts.push(new Uint8Array([0x4d, 0x54, 0x72, 0x6b, n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]), new Uint8Array(out));
  });
  const last = chunks[chunks.length - 1];
  parts.push(bytes.subarray(last.end));
  const total = new Uint8Array(parts.reduce((a, p) => a + p.length, 0));
  let at = 0;
  for (const p of parts) {
    total.set(p, at);
    at += p.length;
  }
  return total;
}
