import vm from "node:vm";
import path from "node:path";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export function createStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem(key) {
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key, value) {
      values.set(key, String(value));
    },
    removeItem(key) {
      values.delete(key);
    },
  };
}

export function createIOSNavigator({ withAudioSession = true } = {}) {
  const nav = {
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)",
    platform: "iPhone",
    maxTouchPoints: 5,
  };
  if (withAudioSession) nav.audioSession = { type: "auto" };
  return nav;
}

function audioParam() {
  return {
    value: 0,
    setValueAtTime() {},
    linearRampToValueAtTime() {},
    exponentialRampToValueAtTime() {},
    setTargetAtTime() {},
    cancelScheduledValues() {},
  };
}

function audioNode() {
  return {
    connect() {},
    disconnect() {},
  };
}

export function createAudioContext(state = "running") {
  return {
    state,
    currentTime: 0,
    sampleRate: 8000,
    destination: {},
    resumeCalls: 0,
    createDynamicsCompressor() {
      return {
        ...audioNode(),
        threshold: audioParam(),
        knee: audioParam(),
        ratio: audioParam(),
        attack: audioParam(),
        release: audioParam(),
      };
    },
    createGain() {
      return { ...audioNode(), gain: audioParam() };
    },
    createConvolver() {
      throw new Error("Réverbération absente dans le mock");
    },
    createOscillator() {
      return {
        ...audioNode(),
        frequency: audioParam(),
        type: "sine",
        start() {},
        stop() {},
      };
    },
    addEventListener() {},
    async resume() {
      this.resumeCalls += 1;
      this.state = "running";
    },
    async suspend() {
      this.state = "suspended";
    },
  };
}

export async function loadSourceModule(relativePath, options = {}) {
  const nav = options.nav ?? createIOSNavigator();
  const storage = options.storage ?? createStorage();
  const ctx = options.ctx ?? createAudioContext();
  const audioElements = [];
  const documentMock = {
    createElement(tag) {
      const element = {
        tag,
        loop: false,
        playCalls: 0,
        setAttribute() {},
        play() {
          this.playCalls += 1;
          return Promise.resolve();
        },
      };
      audioElements.push(element);
      return element;
    },
  };
  const context = vm.createContext({
    console,
    navigator: nav,
    localStorage: storage,
    document: documentMock,
    window: {
      AudioContext: function AudioContextMock() {
        return ctx;
      },
    },
  });
  const modules = new Map();

  function synthetic(identifier, exports) {
    if (modules.has(identifier)) return modules.get(identifier);
    const names = Object.keys(exports);
    const module = new vm.SyntheticModule(
      names,
      function evaluateSynthetic() {
        for (const name of names) this.setExport(name, exports[name]);
      },
      { context, identifier }
    );
    modules.set(identifier, module);
    return module;
  }

  async function sourceModule(identifier) {
    if (modules.has(identifier)) return modules.get(identifier);
    if (identifier.endsWith("/piano.js")) {
      return synthetic(identifier, { loadPiano() {}, sampleFor() { return null; } });
    }
    if (identifier.endsWith("/theory.js")) {
      return synthetic(identifier, { freqOfMidi() { return 440; } });
    }
    const code = await readFile(identifier, "utf8");
    const module = new vm.SourceTextModule(code, { context, identifier });
    modules.set(identifier, module);
    return module;
  }

  const filename = path.resolve(ROOT, relativePath);
  const root = await sourceModule(filename);
  await root.link(async (specifier, referencingModule) => {
    let resolved = path.resolve(path.dirname(referencingModule.identifier), specifier);
    if (!path.extname(resolved)) resolved += ".js";
    return sourceModule(resolved);
  });
  await root.evaluate();

  return {
    namespace: root.namespace,
    nav,
    storage,
    ctx,
    audioElements,
    context,
  };
}
