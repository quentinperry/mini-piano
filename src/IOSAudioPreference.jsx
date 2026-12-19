import React, { useEffect, useState } from "react";
import {
  applyIOSAudioPreference,
  getIOSAudioPreference,
  isIOSAudioSessionSupported,
  isIOSDevice,
  saveIOSAudioPreference,
} from "./audioSession";

const containerStyle = {
  width: "fit-content",
  maxWidth: "100%",
  color: "var(--ink-2)",
  fontSize: "13px",
};

const summaryStyle = {
  width: "fit-content",
  cursor: "pointer",
  color: "var(--ink-2)",
  fontWeight: 600,
};

const contentStyle = {
  display: "grid",
  gap: "8px",
  maxWidth: "440px",
  marginTop: "10px",
  padding: "12px",
  border: "1px solid var(--line)",
  borderRadius: "12px",
  background: "var(--surface)",
};

const selectStyle = {
  width: "100%",
  minHeight: "40px",
  marginTop: "6px",
  padding: "8px 10px",
  border: "1px solid var(--line-strong, var(--line))",
  borderRadius: "8px",
  background: "var(--surface-2)",
  color: "var(--ink)",
};

export default function IOSAudioPreference() {
  const ios = isIOSDevice();
  const supported = isIOSAudioSessionSupported();
  const [preference, setPreference] = useState(getIOSAudioPreference);
  const [applyFailed, setApplyFailed] = useState(false);

  useEffect(() => {
    if (!ios) return;
    setApplyFailed(supported ? !applyIOSAudioPreference(preference) : false);
  }, [ios, supported, preference]);

  if (!ios) return null;

  const updatePreference = (event) => {
    const next = saveIOSAudioPreference(event.target.value);
    setPreference(next);
  };

  return (
    <details style={containerStyle}>
      <summary style={summaryStyle}>Audio iPhone / iPad</summary>
      <div style={contentStyle}>
        {supported ? (
          <label>
            Comportement du son
            <select
              style={selectStyle}
              value={preference}
              onChange={updatePreference}
              aria-label="Comportement audio sur iPhone et iPad"
            >
              <option value="ambient">Mixage avec les autres apps (recommandé)</option>
              <option value="playback">Forcer le son en mode silence</option>
            </select>
          </label>
        ) : (
          <span>
            Ce navigateur ne permet pas de régler la session audio iOS.
            Aucun contournement automatique n’est utilisé.
          </span>
        )}
        {supported && (
          <span>
            {preference === "playback"
              ? "Ignore le mode silence, mais peut interrompre la musique ou les autres apps."
              : "Respecte le mode silence et ne met pas les autres apps en pause."}
          </span>
        )}
        {applyFailed && (
          <span role="alert">
            Le navigateur a refusé ce réglage. Le comportement audio par défaut est conservé.
          </span>
        )}
      </div>
    </details>
  );
}
