// Synthèse audio locale via Web Audio API. Aucun fichier son externe.
import { freqOfMidi } from "./theory";

let ctx = null;

function audioContext() {
  if (!ctx) ctx = new window.AudioContext();
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

export function playNote(midi, when = 0, duration = 0.9) {
  const ac = audioContext();
  const t = ac.currentTime + when;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = "triangle";
  osc.frequency.value = freqOfMidi(midi);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  osc.connect(gain);
  gain.connect(ac.destination);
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
  gain.connect(ac.destination);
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
