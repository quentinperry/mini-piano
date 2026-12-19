// Notes jouées avec les mêmes échantillons Salamander Grand Piano que le
// Mini Piano. La synthèse locale prend le relais pendant le chargement ou
// si un échantillon est indisponible.
import { freqOfMidi } from "./theory";
import { loadPiano, sampleFor } from "./piano";
import { applyIOSAudioPreference } from "../../audioSession";

let ctx = null;
let masterBus = null;

// Les échantillons du Mini Piano sont normalisés à -20 dB RMS.
const SAMPLE_GAIN = 3.8;

function audioContext() {
  applyIOSAudioPreference();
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
  // « interrupted » est l'état utilisé notamment par iOS quand une autre
  // app occupe la session audio. Une nouvelle action utilisateur peut le
  // réveiller.
  if (ctx.state === "suspended" || ctx.state === "interrupted") {
    try {
      const p = ctx.resume();
      if (p && typeof p.catch === "function") p.catch(() => {});
    } catch {
      // Le prochain geste utilisateur réessaiera.
    }
  }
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
