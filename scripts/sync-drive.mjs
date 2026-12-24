// Copie la bibliothèque depuis un dossier Google Drive partagé (« Tous les
// utilisateurs disposant du lien ») vers public/songs/, avant le build.
//
//   node scripts/sync-drive.mjs            (FORCE_SYNC=true : voir plus bas)
//
// Pas de clé ni de compte : on lit la vue publique du dossier. Elle n'est pas
// documentée par Google ; si elle change, le script échoue franchement, la
// mise en ligne s'arrête et le site déjà publié reste intact.
import { mkdirSync, mkdtempSync, writeFileSync, readdirSync, rmSync, cpSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const FOLDER_ID = process.env.DRIVE_FOLDER_ID || "14VwHgwUYLGm80a9_9wH8wKsG_0ESoVCq";
const LIVE_INDEX = "https://quentinperry.github.io/mini-piano/songs/index.json";
const SONGS_DIR = fileURLToPath(new URL("../public/songs/", import.meta.url));
const isMidi = (name) => /\.midi?$/i.test(name);

function decodeHtml(s) {
  const named = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
  return s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (all, hex, dec, name) =>
    hex ? String.fromCodePoint(parseInt(hex, 16)) : dec ? String.fromCodePoint(+dec) : named[name] ?? all
  );
}

// Nom Drive -> nom de fichier : accents composés (NFC, pour que MIDI et
// paroles se correspondent), sans séparateur de chemin.
export function safeName(name) {
  const s = name.normalize("NFC").replace(/[/\\\0]/g, "-").trim();
  return s === "." || s === ".." ? "" : s;
}

// Contenu d'un dossier d'après sa vue publique : [{ id, name, folder }].
export function parseFolder(html) {
  const out = [];
  for (const block of html.split('<div class="flip-entry" ').slice(1)) {
    const link = block.match(/href="https:\/\/[^"]*?\/(folders|d)\/([\w-]+)/);
    const title = block.match(/<div class="flip-entry-title">([^<]*)<\/div>/);
    if (!link || !title) throw new Error("Vue du dossier Drive illisible : format inattendu.");
    out.push({ id: link[2], name: safeName(decodeHtml(title[1])), folder: link[1] === "folders" });
  }
  return out;
}

async function get(url) {
  for (let attempt = 1; ; attempt++) {
    let error;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(30000) });
      if (res.ok) return Buffer.from(await res.arrayBuffer());
      error = new Error(`HTTP ${res.status} : ${url}`);
    } catch (err) {
      error = new Error(`${err.cause?.message || err.message} : ${url}`);
    }
    if (attempt === 4) throw error;
    await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
  }
}

export async function listFiles(id, dir = "", seen = new Set()) {
  if (seen.has(id)) return [];
  seen.add(id);
  const html = (await get(`https://drive.google.com/embeddedfolderview?id=${id}#list`)).toString("utf8");
  if (!html.includes("flip-")) {
    throw new Error(`Dossier Drive « ${dir || "racine"} » inaccessible : est-il partagé avec le lien ?`);
  }
  const out = [];
  for (const { id: child, name, folder } of parseFolder(html)) {
    if (!name) continue;
    const path = dir + name;
    if (folder) out.push(...(await listFiles(child, path + "/", seen)));
    else if (isMidi(name) || /\.txt$/i.test(name)) out.push({ id: child, path });
    else console.warn(`Ignoré (ni .mid ni .txt) : ${path}`);
  }
  return out;
}

async function download({ id, path }) {
  const data = await get(`https://drive.google.com/uc?export=download&id=${id}`);
  // Drive peut répondre par une page web (quota, accès refusé) avec un code 200.
  if (isMidi(path) ? data.toString("latin1", 0, 4) !== "MThd" : /^\s*<(!doctype|html)/i.test(data.toString("utf8", 0, 200))) {
    throw new Error(`Contenu inattendu pour « ${path} ».`);
  }
  return data;
}

// Dossier vidé ou déplacé par erreur : on refuse de publier une bibliothèque
// vide, ou réduite de plus de moitié (sauf FORCE_SYNC=true).
export function checkCount(count, liveCount, force) {
  if (!count) throw new Error("Aucun MIDI dans le dossier Drive : synchronisation annulée.");
  if (!force && count < liveCount / 2) {
    throw new Error(`${count} morceaux dans Drive contre ${liveCount} en ligne : synchronisation annulée. Si c'est voulu, relancer avec « force ».`);
  }
}

async function main() {
  const files = await listFiles(FOLDER_ID);
  const paths = new Set();
  for (const { path } of files) {
    if (paths.has(path)) throw new Error(`Deux fichiers portent le même nom dans Drive : « ${path} ».`);
    paths.add(path);
  }
  const force = process.env.FORCE_SYNC === "true";
  const live = force ? { files: [] } : JSON.parse(await get(LIVE_INDEX));
  const count = files.filter((f) => isMidi(f.path)).length;
  checkCount(count, live.files.filter(isMidi).length, force);

  // Tout est téléchargé à part : public/songs/ n'est remplacé qu'à la fin.
  const tmp = mkdtempSync(join(tmpdir(), "songs-"));
  try {
    // Six téléchargements à la fois : rapide, sans bousculer Drive.
    const queue = [...files];
    await Promise.all(Array.from({ length: 6 }, async () => {
      for (let f; (f = queue.shift()); ) {
        const dest = join(tmp, f.path);
        const data = await download(f);
        mkdirSync(dirname(dest), { recursive: true });
        writeFileSync(dest, data);
      }
    }));
    for (const name of readdirSync(SONGS_DIR)) {
      if (name !== "README.md") rmSync(join(SONGS_DIR, name), { recursive: true });
    }
    cpSync(tmp, SONGS_DIR, { recursive: true });
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  console.log(`Google Drive : ${count} morceaux, ${files.length - count} fichiers texte.`);
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  main().catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  });
}
