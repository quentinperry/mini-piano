import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import {
  ROOT,
  createAudioContext,
  createIOSNavigator,
  createStorage,
  loadSourceModule,
} from "./helpers.mjs";

const KEY = "mini-piano:ios-audio-preference";
const modules = [
  {
    name: "Mini Piano",
    path: "src/audio.js",
    start(module) { module.namespace.ensureAudio(); },
  },
  {
    name: "Solfège Trainer",
    path: "src/solfege-trainer/lib/audio.js",
    start(module) { module.namespace.playNote(60); },
  },
];

for (const item of modules) {
  test(`${item.name} : ambient par défaut, sans élément audio silencieux`, async () => {
    const loaded = await loadSourceModule(item.path);
    item.start(loaded);
    item.start(loaded);
    assert.equal(loaded.nav.audioSession.type, "ambient");
    assert.equal(loaded.audioElements.length, 0);
  });

  test(`${item.name} : playback uniquement après opt-in mémorisé`, async () => {
    const loaded = await loadSourceModule(item.path, {
      storage: createStorage({ [KEY]: "playback" }),
    });
    item.start(loaded);
    assert.equal(loaded.nav.audioSession.type, "playback");
    assert.equal(loaded.audioElements.length, 0);
  });

  test(`${item.name} : l’AudioContext fonctionne sans Audio Session API`, async () => {
    const loaded = await loadSourceModule(item.path, {
      nav: createIOSNavigator({ withAudioSession: false }),
      ctx: createAudioContext("suspended"),
    });
    item.start(loaded);
    assert.equal(loaded.ctx.resumeCalls, 1);
    assert.equal(loaded.audioElements.length, 0);
  });

  test(`${item.name} : une interruption iOS est reprise sans reprendre un média`, async () => {
    const loaded = await loadSourceModule(item.path, {
      ctx: createAudioContext("running"),
    });
    item.start(loaded);
    loaded.ctx.state = "interrupted";
    item.start(loaded);
    assert.equal(loaded.ctx.resumeCalls, 1);
    assert.equal(loaded.ctx.state, "running");
    assert.equal(loaded.audioElements.length, 0);
  });
}

test("le déblocage MIDI one-shot est préservé et aucune boucle silencieuse ne subsiste", async () => {
  const pianoApp = await readFile(path.join(ROOT, "src/PianoApp.jsx"), "utf8");
  const mainAudio = await readFile(path.join(ROOT, "src/audio.js"), "utf8");
  const solfegeAudio = await readFile(path.join(ROOT, "src/solfege-trainer/lib/audio.js"), "utf8");
  assert.match(pianoApp, /const unlockAudioEl = \(el\) => \{[\s\S]*?el\.play\(\);[\s\S]*?\};/);
  assert.match(mainAudio, /export function makeSilentWavUrl\(\)/);
  assert.doesNotMatch(mainAudio + solfegeAudio + pianoApp, /\.loop\s*=\s*true/);
  assert.doesNotMatch(mainAudio + solfegeAudio, /silentEl|bypassSilentSwitch/);
});

test("les deux applications exposent le réglage iOS partagé", async () => {
  const pianoApp = await readFile(path.join(ROOT, "src/PianoApp.jsx"), "utf8");
  const solfegeApp = await readFile(path.join(ROOT, "src/solfege-trainer/App.jsx"), "utf8");
  const preference = await readFile(path.join(ROOT, "src/IOSAudioPreference.jsx"), "utf8");
  assert.match(pianoApp, /<IOSAudioPreference \/>/);
  assert.match(solfegeApp, /<IOSAudioPreference \/>/);
  assert.match(preference, /value="ambient"/);
  assert.match(preference, /value="playback"/);
  assert.match(preference, /saveIOSAudioPreference/);
});
