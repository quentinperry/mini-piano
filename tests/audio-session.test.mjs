import test from "node:test";
import assert from "node:assert/strict";
import {
  createIOSNavigator,
  createStorage,
  loadSourceModule,
} from "./helpers.mjs";

const KEY = "mini-piano:ios-audio-preference";

async function loadSession(options = {}) {
  return loadSourceModule("src/audioSession.js", options);
}

test("le mixage ambient est le défaut sur iOS", async () => {
  const { namespace: session, nav } = await loadSession();
  assert.equal(session.getIOSAudioPreference(), "ambient");
  assert.equal(session.isIOSAudioSessionSupported(), true);
  assert.equal(session.applyIOSAudioPreference(), true);
  assert.equal(nav.audioSession.type, "ambient");
});

test("playback exige un opt-in et persiste dans le stockage partagé", async () => {
  const storage = createStorage();
  const first = await loadSession({ storage });
  first.namespace.applyIOSAudioPreference();
  assert.equal(first.nav.audioSession.type, "ambient");

  first.namespace.saveIOSAudioPreference("playback");
  first.namespace.applyIOSAudioPreference();
  assert.equal(first.nav.audioSession.type, "playback");
  assert.equal(storage.getItem(KEY), "playback");

  const second = await loadSession({ storage, nav: createIOSNavigator() });
  assert.equal(second.namespace.getIOSAudioPreference(), "playback");
  second.namespace.applyIOSAudioPreference();
  assert.equal(second.nav.audioSession.type, "playback");
});

test("une valeur invalide retombe sur ambient", async () => {
  const { namespace: session, nav } = await loadSession({
    storage: createStorage({ [KEY]: "invalid" }),
  });
  assert.equal(session.getIOSAudioPreference(), "ambient");
  session.applyIOSAudioPreference();
  assert.equal(nav.audioSession.type, "ambient");
});

test("l’absence de l’API ou un appareil non iOS ne provoque aucune erreur", async () => {
  const withoutAPI = await loadSession({
    nav: createIOSNavigator({ withAudioSession: false }),
  });
  assert.equal(withoutAPI.namespace.isIOSAudioSessionSupported(), false);
  assert.equal(withoutAPI.namespace.applyIOSAudioPreference(), false);

  const desktopNav = {
    userAgent: "Mozilla/5.0 (X11; Linux x86_64)",
    platform: "Linux x86_64",
    maxTouchPoints: 0,
    audioSession: { type: "auto" },
  };
  const desktop = await loadSession({ nav: desktopNav });
  assert.equal(desktop.namespace.applyIOSAudioPreference(), false);
  assert.equal(desktopNav.audioSession.type, "auto");
});

test("un stockage ou un setter refusé ne casse pas l’audio", async () => {
  const storage = {
    getItem() { throw new Error("stockage bloqué"); },
    setItem() { throw new Error("stockage bloqué"); },
  };
  const nav = createIOSNavigator();
  Object.defineProperty(nav, "audioSession", {
    value: {
      get type() { return "auto"; },
      set type(_) { throw new Error("setter refusé"); },
    },
  });
  const { namespace: session } = await loadSession({ storage, nav });
  assert.equal(session.getIOSAudioPreference(), "ambient");
  assert.equal(session.saveIOSAudioPreference("playback"), "playback");
  assert.equal(session.applyIOSAudioPreference(), false);
});

test("le type de session n’est écrit que lorsqu’il change", async () => {
  const nav = createIOSNavigator({ withAudioSession: false });
  let value = "auto";
  let writes = 0;
  nav.audioSession = {
    get type() { return value; },
    set type(next) { writes += 1; value = next; },
  };
  const { namespace: session } = await loadSession({ nav });
  session.applyIOSAudioPreference();
  session.applyIOSAudioPreference();
  assert.equal(writes, 1);
  assert.equal(value, "ambient");
});
