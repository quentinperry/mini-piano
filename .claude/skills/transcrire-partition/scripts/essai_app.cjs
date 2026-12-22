// Vérifie un morceau avec le code de l'app, puis dans l'app elle-même.
//
//   node essai_app.cjs "public/songs/…/Titre.mid" capture.png
//
// Prérequis : « npm run build » vient d'être lancé, Playwright disponible.
// Sort en erreur si une syllabe est mal placée, si le morceau ne se charge pas
// ou si la page signale une erreur.
const fs = require("fs");
const http = require("http");
const path = require("path");
const { execSync } = require("child_process");
const { pathToFileURL } = require("url");

const RACINE = path.resolve(__dirname, "../../../..");
const [, , mid, capture] = process.argv;
if (!mid || !capture) { console.error("usage : essai_app.cjs <morceau.mid> <capture.png>"); process.exit(2); }
const fautes = [];
const faute = (t) => { fautes.push(t); console.log("FAUTE", t); };

function playwright() {
  try { return require("playwright"); } catch { /* installé globalement */ }
  return require(path.join(execSync("npm root -g").toString().trim(), "playwright"));
}

async function alignement() {
  const src = (f) => import(pathToFileURL(path.join(RACINE, "src", f)).href);
  const { parseMidi } = await src("midi.js");
  const { buildLyrics } = await src("lyrics.js");
  const b = fs.readFileSync(mid);
  const midi = parseMidi(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  const texte = fs.readFileSync(mid.replace(/\.mid$/, ".paroles.txt"), "utf8");
  const pistes = [];
  midi.tracks.forEach((t, i) => {
    if (!t.notes.length) return;
    const a = buildLyrics(midi, texte, i);
    const c = buildLyrics(midi, null, i);
    if (!a) { console.log(`${t.name} : ${t.notes.length} notes, sans paroles`); return; }
    pistes.push(t.name);
    console.log(`${t.name} : ${a.noteCount} notes, ${a.syllableCount} syllabes, ${a.lines.length} lignes`);
    if (a.sectionName !== t.name) faute(`${t.name} suit la section [${a.sectionName}]`);
    if (a.unusedNotes || a.missingNotes) faute(`${t.name} : ${a.unusedNotes} notes sans syllabe, ${a.missingNotes} syllabes de trop`);
    const x = a.lines.flatMap((l) => l.syllables), y = c ? c.lines.flatMap((l) => l.syllables) : [];
    const ecart = x.findIndex((s, k) => !y[k] || s.text !== y[k].text || Math.abs(s.start - y[k].start) > 0.01);
    if (x.length !== y.length || ecart >= 0) faute(`${t.name} : fichier et MIDI divergent à la syllabe ${ecart} (${x[ecart]?.text})`);
  });
  return pistes;
}

// « vite preview » ne décode pas les virgules (%2C) des noms de dossier : on
// sert dist/ nous-mêmes, sous /mini-piano/ comme en production.
function serveur() {
  const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml" };
  const s = http.createServer((q, r) => {
    let f = decodeURIComponent(new URL(q.url, "http://x").pathname).replace(/^\/mini-piano/, "");
    if (f.endsWith("/")) f += "index.html";
    f = path.join(RACINE, "dist", path.normalize(f));
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { "content-type": types[path.extname(f)] || "application/octet-stream" });
    fs.createReadStream(f).pipe(r);
  });
  return new Promise((ok) => s.listen(0, "127.0.0.1", () => ok(s)));
}

async function app(pistes) {
  const rel = path.relative(path.join(RACINE, "public"), path.resolve(mid));
  const publie = path.join(RACINE, "dist", rel);
  if (!fs.existsSync(publie) || !fs.readFileSync(publie).equals(fs.readFileSync(mid))) {
    return faute("dist/ n'a pas cette version du morceau : relancer « npm run build »");
  }
  const s = await serveur();
  const nav = await playwright().chromium.launch();
  try {
    const p = await nav.newPage({ viewport: { width: 1100, height: 1500 } });
    p.setDefaultTimeout(8000);
    p.on("pageerror", (e) => faute(`page : ${e.message}`));
    await p.goto(`http://127.0.0.1:${s.address().port}/mini-piano/`);
    await p.getByText("Bibliothèque des morceaux").first().click();
    const titre = path.basename(mid, ".mid");
    await p.getByLabel("Chercher dans la bibliothèque").fill(titre);
    await p.locator(".lib-panel").getByText(titre, { exact: true }).first().click();
    await p.locator(".panel-midi").getByLabel("Lire", { exact: true }).waitFor();
    const pupitres = p.getByRole("radiogroup", { name: "Pupitre" });
    const sans = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    for (const v of ["Soprano", "Alto", "Ténor", "Basse"]) {
      if (!pistes.some((t) => sans(t).startsWith(sans(v)))) continue;
      await pupitres.getByText(v, { exact: true }).click();
      await p.waitForTimeout(300);
      const suivi = await p.locator(".panel-lyrics .panel-sub").innerText();
      const texte = (await p.locator(".panel-lyrics").innerText()).replace(/\s+/g, " ");
      console.log(`app, ${v} -> ${texte.slice(0, 130)}`);
      if (!sans(suivi).includes(sans(v))) faute(`le pupitre ${v} suit la piste « ${suivi} »`);
    }
    await p.locator(".panel-midi").getByLabel("Lire", { exact: true }).click();
    await p.locator(".panel-midi").getByLabel("Pause", { exact: true }).waitFor();
    await p.waitForTimeout(2000);
    await p.screenshot({ path: capture, fullPage: true });
  } finally { await nav.close(); s.close(); s.closeAllConnections?.(); }
}

(async () => {
  await app(await alignement());
  console.log(fautes.length ? `${fautes.length} faute(s)` : "OK");
  process.exit(fautes.length ? 1 : 0);
})().catch((e) => { console.error("FAUTE", e.message); process.exit(1); });
