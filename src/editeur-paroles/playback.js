// Écoute : la voix travaillée au premier plan, les autres en fond ou muettes.

import { createMidiPlayer } from "../midi.js";
import { ensureAudio, Synth } from "../audio.js";
import { midiToFreq } from "../notes.js";

export function startPlayback(song, trackIdx, { from = 0, speed = 1, others = true, onEnd }) {
  ensureAudio();
  const synth = new Synth();
  const events = [];
  song.tracks.forEach((t, i) => {
    if (i !== trackIdx && !others) return;
    for (const n of t.notes) {
      const id = `${i === trackIdx ? "v" : "f"}${n.midi}`;
      const volume = i === trackIdx ? 0.5 : 0.14;
      events.push({ t: n.start, on: true, midi: n.midi, id, volume }, { t: n.end, on: false, midi: n.midi, id });
    }
  });
  // à instant égal, les fins d'abord : une note répétée doit être réattaquée
  events.sort((a, b) => a.t - b.t || a.on - b.on);
  let player = null;
  const at = (t) => ensureAudio()?.currentTime + Math.max(0, (t - player.getPos()) / speed);
  player = createMidiPlayer(events, song.duration, {
    onNoteOn: (midi, _v, t, ev) => synth.noteOn(ev.id, midiToFreq(midi), { volume: ev.volume, partials: 3, at: at(t) }),
    onNoteOff: (_m, t, ev) => synth.scheduledOff(ev.id, at(t), 0.25),
    onEnd,
  });
  player.play(speed, from);
  return {
    getPos: player.getPos,
    stop() {
      player.stop();
      synth.cancelPending(true);
      [...synth.active.keys()].forEach((id) => synth.noteOff(id, 0.08));
    },
  };
}
