// Préférence audio iOS partagée par le Mini Piano et Solfège Trainer.
// Web Audio y est normalement « ambient » : il se mélange aux autres apps,
// mais respecte le commutateur de mode silence. Le mode « playback » ignore
// ce commutateur, au prix d'interruptions possibles des autres apps.
// Ne jamais relancer un élément audio silencieux en boucle pour forcer ce
// comportement : après une interruption système, cela reprend le contrôle de
// la session audio et peut mettre la musique d’une autre app en pause.

export const IOS_AUDIO_PREFERENCE_KEY = "mini-piano:ios-audio-preference";

let cachedPreference = null;

export function normalizeIOSAudioPreference(value) {
  return value === "playback" ? "playback" : "ambient";
}

export function isIOSDevice(
  nav = typeof navigator === "undefined" ? null : navigator
) {
  if (!nav) return false;
  const userAgent = typeof nav.userAgent === "string" ? nav.userAgent : "";
  return (
    /iP(hone|ad|od)/.test(userAgent) ||
    (nav.platform === "MacIntel" && Number(nav.maxTouchPoints) > 1)
  );
}

// L'Audio Session API est expérimentale : son absence ne doit jamais
// empêcher la création ou la reprise d'un AudioContext.
export function isIOSAudioSessionSupported(
  nav = typeof navigator === "undefined" ? null : navigator
) {
  try {
    return (
      isIOSDevice(nav) &&
      Boolean(nav.audioSession) &&
      typeof nav.audioSession.type === "string"
    );
  } catch {
    return false;
  }
}

export function getIOSAudioPreference() {
  if (cachedPreference) return cachedPreference;
  try {
    cachedPreference = normalizeIOSAudioPreference(
      globalThis.localStorage?.getItem(IOS_AUDIO_PREFERENCE_KEY)
    );
  } catch {
    cachedPreference = "ambient";
  }
  return cachedPreference;
}

export function saveIOSAudioPreference(value) {
  const preference = normalizeIOSAudioPreference(value);
  cachedPreference = preference;
  try {
    globalThis.localStorage?.setItem(IOS_AUDIO_PREFERENCE_KEY, preference);
  } catch {
    // Navigation privée ou stockage désactivé : le réglage reste valable
    // pour la page courante, sans empêcher l'audio de fonctionner.
  }
  return preference;
}

export function applyIOSAudioPreference(
  preference = getIOSAudioPreference(),
  nav = typeof navigator === "undefined" ? null : navigator
) {
  const next = normalizeIOSAudioPreference(preference);
  if (!isIOSAudioSessionSupported(nav)) return false;
  try {
    if (nav.audioSession.type !== next) nav.audioSession.type = next;
    return true;
  } catch {
    return false;
  }
}
