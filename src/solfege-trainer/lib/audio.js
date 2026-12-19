// Notes jouées avec les mêmes échantillons Salamander Grand Piano que le
// Mini Piano. La synthèse locale prend le relais pendant le chargement ou
// si un échantillon est indisponible.
import { freqOfMidi } from "./theory";
import { loadPiano, sampleFor } from "./piano";

let ctx = null;
let masterBus = null;
let silentEl = null;

// Les échantillons du Mini Piano sont normalisés à -20 dB RMS.
const SAMPLE_GAIN = 3.8;

// Génère un WAV d'une seconde de silence (8 kHz, 8 bits) sans fichier externe.
function makeSilentWavUrl() {
  const sampleRate = 8000;
  const n = sampleRate;
  const buf = new ArrayBuffer(44 + n);
  const view = new DataView(buf);
  const w = (off, s) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };
  w(0, "RIFF");
  view.setUint32(4, 36 + n, true);
  w(8, "WAVE");
  w(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  w(36, "data");
  view.setUint32(40, n, true);
  for (let i = 0; i < n; i++) view.setUint8(44 + i, 128);
  return URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
}

// Contournement du mode silencieux iOS : Web Audio est coupé quand le
// commutateur de sonnerie est en position silencieuse. La lecture d'un
// élément média (ici une seconde de silence en boucle, quasi inaudible)
// bascule la session audio en mode « lecture », qui ignore ce commutateur.
// Sans effet sur les navigateurs qui ne mute pas Web Audio (Android, desktop).
function bypassSilentSwitch() {
  // Uniquement iOS : le commutateur de sonnerie y coupe Web Audio. Ailleurs
  // (Android, desktop) il ne ferait qu'occuper un pipeline média pour rien.
  const isIOS =
    /iP(hone|ad|od)/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (!isIOS) return;
  try {
    if (!silentEl) {
      silentEl = document.createElement("audio");
      silentEl.src = makeSilentWavUrl();
      silentEl.loop = true;
      silentEl.preload = "auto";
      silentEl.setAttribute("playsinline", "true");
    }
    // Ne relance la lecture que si l'élément est vraiment en pause :
    // audioContext() est appelé à chaque note, et un play() répété alors
    // que le son du téléphone (notification, appel) occupe la session
    // audio entre en conflit avec lui — rien ne joue, comme si l'app
    // réessayait de lancer du son en boucle.
    if (!silentEl.paused) return;
    const p = silentEl.play();
    if (p && typeof p.catch === "function") p.catch(() => {});
  } catch (err) {
    /* rien : le mode silencieux ne pourra pas être contourné */
  }
}

function audioContext() {
  if (!ctx) {
    ctx = new window.AudioContext({ latencyHint: "interactive" });
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -12;
    limiter.knee.value = 24;
    limiter.ratio.value = 8;
    limiter.attack.value = 0.005;
    limiter.release.value = 0.35;
    masterBus = ctx.createGain();
    masterBus.gain.value = 0.9;
    masterBus.connect(limiter);
    limiter.connect(ctx.destination);
    loadPiano(ctx);
  }
  if (ctx.state === "suspended") ctx.resume();
  bypassSilentSwitch();
  return ctx;
}

function playSample(ac, midi, time, duration) {
  const sample = sampleFor(midi);
  if (!sample) return false;
  try {
    const source = ac.createBufferSource();
    const gain = ac.createGain();
    const end = time + Math.max(0.08, duration);
    const attackEnd = time + 0.003;
    const releaseStart = Math.max(attackEnd + 0.002, end - 0.08);
    source.buffer = sample.buffer;
    source.playbackRate.value = sample.rate;
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(0.25 * SAMPLE_GAIN, attackEnd);
    gain.gain.setValueAtTime(0.25 * SAMPLE_GAIN, releaseStart);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    source.connect(gain);
    gain.connect(masterBus || ac.destination);
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
    };
    source.start(time);
    source.stop(end + 0.02);
    return true;
  } catch {
    return false;
  }
}

export function playNote(midi, when = 0, duration = 0.9) {
  const ac = audioContext();
  const t = ac.currentTime + Math.max(0, when);
  if (playSample(ac, midi, t, duration)) return;

  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = "triangle";
  osc.frequency.value = freqOfMidi(midi);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  osc.connect(gain);
  gain.connect(masterBus || ac.destination);
  osc.start(t);
  osc.stop(t + duration + 0.05);
}

export function playMelodic(midis, gap = 0.55) {
  midis.forEach((m, i) => playNote(m, i * gap, 0.8));
}

export function playHarmonic(midis, duration = 1.4) {
  midis.forEach((m) => playNote(m, 0, duration));
}

const rhythmOscillators = new Set();

function rhythmClickAt(ac, time, frequency, duration = 0.045, volume = 0.12) {
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(frequency, time);
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(volume, time + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);
  osc.connect(gain);
  gain.connect(masterBus || ac.destination);
  osc.start(time);
  osc.stop(time + duration + 0.02);
  rhythmOscillators.add(osc);
  osc.onended = () => {
    rhythmOscillators.delete(osc);
    osc.disconnect();
    gain.disconnect();
  };
}

export function stopRhythm() {
  rhythmOscillators.forEach((osc) => {
    try {
      osc.stop();
    } catch {
      // L'oscillateur est déjà terminé.
    }
  });
  rhythmOscillators.clear();
}

export function playRhythm(events, bpm, beats, countIn = true) {
  const ac = audioContext();
  stopRhythm();
  const secondsPerBeat = 60 / bpm;
  const now = ac.currentTime + 0.06;

  if (countIn) {
    for (let beat = 0; beat < beats; beat += 1) {
      rhythmClickAt(ac, now + beat * secondsPerBeat, beat === 0 ? 1400 : 1000, 0.045, 0.14);
    }
  }

  const measureStart = now + (countIn ? beats * secondsPerBeat : 0);
  events.forEach((event) => {
    const duration = Math.max(0.045, Math.min(event.duration * secondsPerBeat * 0.8, 0.5));
    rhythmClickAt(ac, measureStart + event.beat * secondsPerBeat, 720, duration, 0.16);
  });
}
