import test from "node:test";
import assert from "node:assert/strict";
import { parseFolder, safeName, checkCount } from "./sync-drive.mjs";

const entry = (href, title) =>
  `<div class="flip-entry" id="entry-x" tabindex="0"><div class="flip-entry-info"><a href="${href}" target="_blank"><div class="flip-entry-title">${title}</div></a></div></div>`;

test("vue du dossier : fichiers, dossiers, entités HTML, accents décomposés", () => {
  const html = `<div class="flip-entries">` +
    entry("https://drive.google.com/drive/folders/abc_1-2", "Chants de Noe\u0308l") +
    entry("https://drive.google.com/file/d/def3/view?usp=drive_web", "08 - Adorez l&#39;Éternel.mid") + `</div>`;
  assert.deepEqual(parseFolder(html), [
    { id: "abc_1-2", name: "Chants de Noël", folder: true },
    { id: "def3", name: "08 - Adorez l'Éternel.mid", folder: false },
  ]);
  assert.throws(() => parseFolder(`<div class="flip-entry" ><p>autre</p></div>`), /format inattendu/);
});

test("un nom ne peut pas sortir de la bibliothèque", () => {
  assert.equal(safeName(".."), "");
  assert.equal(safeName("../a.mid"), "..-a.mid");
});

test("garde-fou contre un dossier vidé", () => {
  assert.throws(() => checkCount(0, 0, true));
  assert.throws(() => checkCount(10, 33, false));
  checkCount(10, 33, true);
  checkCount(30, 33, false);
});
