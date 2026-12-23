// Lecture et écriture d'archives ZIP (un .mxl est un ZIP), avec les
// fonctions de compression du navigateur.

const pipe = async (data, transform) =>
  new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(transform)).arrayBuffer());

let table = null;
function crc32(bytes) {
  if (!table) {
    table = Array.from({ length: 256 }, (_, n) => {
      for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
      return n >>> 0;
    });
  }
  let c = 0xffffffff;
  for (const b of bytes) c = table[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

// ArrayBuffer -> Map(nom -> Uint8Array), dans l'ordre de l'archive.
export async function unzip(buffer) {
  const view = new DataView(buffer);
  let end = buffer.byteLength - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error("Archive .mxl illisible.");
  const files = new Map();
  let pos = view.getUint32(end + 16, true);
  for (let n = view.getUint16(end + 10, true); n > 0; n--) {
    const method = view.getUint16(pos + 10, true);
    const size = view.getUint32(pos + 20, true);
    const nameLen = view.getUint16(pos + 28, true);
    const local = view.getUint32(pos + 42, true);
    const name = new TextDecoder().decode(new Uint8Array(buffer, pos + 46, nameLen));
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const data = new Uint8Array(buffer, start, size);
    if (method !== 0 && method !== 8) throw new Error("Compression inconnue dans le fichier .mxl.");
    if (!name.endsWith("/")) files.set(name, method ? await pipe(data, new DecompressionStream("deflate-raw")) : data);
    pos += 46 + nameLen + view.getUint16(pos + 30, true) + view.getUint16(pos + 32, true);
  }
  return files;
}

// Map(nom -> Uint8Array) -> Uint8Array
export async function zip(files) {
  const parts = [];
  const directory = [];
  let offset = 0;
  for (const [name, data] of files) {
    const bytes = new TextEncoder().encode(name);
    const packed = name === "mimetype" ? data : await pipe(data, new CompressionStream("deflate-raw"));
    // champs communs aux deux en-têtes (UTF-8, méthode, date 1/1/1980, tailles)
    const common = new DataView(new ArrayBuffer(26));
    [20, 0x0800, packed === data ? 0 : 8, 0, 0x21].forEach((v, i) => common.setUint16(i * 2, v, true));
    [crc32(data), packed.length, data.length].forEach((v, i) => common.setUint32(10 + i * 4, v, true));
    common.setUint16(22, bytes.length, true);
    const local = new Uint8Array([0x50, 0x4b, 3, 4, ...new Uint8Array(common.buffer)]);
    const tail = new Uint8Array(14);
    new DataView(tail.buffer).setUint32(10, offset, true);
    directory.push(new Uint8Array([0x50, 0x4b, 1, 2, 20, 0, ...new Uint8Array(common.buffer), ...tail, ...bytes]));
    parts.push(local, bytes, packed);
    offset += local.length + bytes.length + packed.length;
  }
  const size = directory.reduce((a, d) => a + d.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.size, true);
  end.setUint16(10, files.size, true);
  end.setUint32(12, size, true);
  end.setUint32(16, offset, true);
  return new Uint8Array(await new Blob([...parts, ...directory, end]).arrayBuffer());
}
