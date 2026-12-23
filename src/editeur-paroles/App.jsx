import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { listBuiltInSongs, fetchBuiltInSong, fetchBuiltInLyrics } from "../songs.js";
import { findVoiceTrack } from "../voices.js";
import { Logo } from "../icons.jsx";
import * as D from "./doc.js";
import { openSong, exportSong, decodeText, isSongFile } from "./song.js";
import { startPlayback } from "./playback.js";
import Notes, { staffLayout } from "./Notes.jsx";

const plural = (n, one, many = one + "s") => `${n} ${n > 1 ? many : one}`;
const UPLOAD = "https://github.com/quentinperry/mini-piano/upload/main/public/songs/";

function download(data, name) {
  const url = URL.createObjectURL(new Blob([data], { type: name.endsWith(".txt") ? "text/plain;charset=utf-8" : "application/octet-stream" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

const store = {
  read(key) {
    try {
      return JSON.parse(localStorage.getItem(key));
    } catch (err) {
      return null;
    }
  },
  write(key, value) {
    try {
      if (value) localStorage.setItem(key, JSON.stringify(value));
      else localStorage.removeItem(key);
    } catch (err) {
      /* stockage indisponible : pas de brouillon */
    }
  },
};

export default function App() {
  const [song, setSong] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const picker = useRef(null);

  const guard = async (job) => {
    setBusy(true);
    setError("");
    try {
      await job();
    } catch (err) {
      setError(err.message || String(err));
    }
    setBusy(false);
  };

  const openFiles = (list) =>
    guard(async () => {
      const files = [...list];
      if (!files.length) return;
      const main = files.find((f) => isSongFile(f.name));
      const txt = files.find((f) => /\.txt$/i.test(f.name));
      const text = txt ? decodeText(await txt.arrayBuffer()) : null;
      if (main) setSong(await openSong(main.name, await main.arrayBuffer(), text));
      else if (text === null) throw new Error("Format non reconnu : choisis un fichier .mid, .mxl, .musicxml ou .paroles.txt.");
      else if (!song) throw new Error("Ouvre d'abord le MIDI ou la partition, puis le fichier de paroles.");
      else setSong({ ...song, incoming: { text } });
    });

  const openBuiltIn = (entry) =>
    guard(async () => {
      const [buffer, text] = await Promise.all([fetchBuiltInSong(entry.name), entry.lyricsFile ? fetchBuiltInLyrics(entry.lyricsFile) : null]);
      const opened = await openSong(entry.name, buffer, text === null ? null : text.replace(/\r\n?/g, "\n"));
      setSong({ ...opened, folder: entry.folder });
    });

  return (
    <div
      className="ep-app"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        openFiles(e.dataTransfer.files);
      }}
    >
      <header className="ep-top">
        <a href="../" className="ep-brand" title="Retour au Mini Piano"><Logo size={26} /></a>
        <h1>{song ? song.base : "Éditeur de paroles"}</h1>
        {song && <button type="button" className="ep-btn" onClick={() => setSong(null)}>Autre morceau</button>}
        {song && <button type="button" className="ep-btn" disabled={busy} onClick={() => picker.current.click()}>Ouvrir un fichier</button>}
        <input
          ref={picker}
          type="file"
          multiple
          hidden
          onChange={(e) => {
            openFiles(e.target.files).then(() => (picker.current.value = ""));
          }}
        />
      </header>
      {error && <p className="ep-note bad" role="alert">{error}</p>}
      {song ? <Editor key={song.key} song={song} /> : <Home busy={busy} onOpen={openBuiltIn} onPick={() => picker.current.click()} />}
    </div>
  );
}

function Home({ onOpen, onPick, busy }) {
  const [songs, setSongs] = useState([]);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  useEffect(() => {
    listBuiltInSongs(setSongs).catch(() => setFailed(true));
  }, []);
  const plain = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const found = songs.filter((s) => plain(s.name).includes(plain(query)));
  return (
    <main className="ep-home">
      <p>
        Ouvre un MIDI (.mid) ou une partition (.mxl, .musicxml), avec ou sans son fichier .paroles.txt : chaque syllabe s'affiche
        sous sa note. Le fichier reste sur ton appareil.
      </p>
      <button type="button" className="ep-btn primary" disabled={busy} onClick={onPick}>Choisir un fichier</button>
      <h2>Ou un morceau de la bibliothèque</h2>
      <input className="ep-search" type="search" placeholder="Rechercher" aria-label="Rechercher un morceau" value={query} onChange={(e) => setQuery(e.target.value)} />
      {failed && <p>La bibliothèque n'est pas accessible hors ligne.</p>}
      <ul className="ep-list">
        {found.map((s) => (
          <li key={s.name}>
            <button type="button" disabled={busy} onClick={() => onOpen(s)}>
              <span>{s.title}</span>
              <small>{s.folder.join(" / ")}{s.hasLyrics ? "" : " · sans paroles"}</small>
            </button>
          </li>
        ))}
      </ul>
    </main>
  );
}

// Signe précédé d'une espace en français : il appartient à la syllabe d'avant.
const isSign = (s) => /^[!?;:»]+$/.test(s.trim());
const draftOf = (c) => (!c || c.hold ? "" : c.text + (c.join ? "-" : ""));
const NONE = new Set();

function Editor({ song }) {
  const saved = useMemo(() => store.read(song.key), [song.key]);
  const [doc, setDoc] = useState(() => ({ texts: saved?.texts || song.initial, past: [], future: [] }));
  const [restored, setRestored] = useState(Boolean(saved));
  const [verse, setVerse] = useState(song.verses[0]);
  const [trackIdx, setTrackIdx] = useState(() => Math.max(0, findVoiceTrack(song.tracks, "soprano")));
  const [sel, setSel] = useState(-1);
  const [draft, setDraft] = useState("");
  const [effect, setEffect] = useState({ cells: NONE, text: "" });
  const [cur, setCur] = useState(-1);
  const [player, setPlayer] = useState(null);
  const [speed, setSpeed] = useState(1);
  const [others, setOthers] = useState(true);
  const [message, setMessage] = useState(null);
  const area = useRef(null);

  const track = song.tracks[trackIdx];
  const text = doc.texts[verse] || "";
  const section = useMemo(() => D.sectionFor(text, track.name), [text, track]);
  const body = section ? D.sectionBody(text, section) : "";
  const parsed = useMemo(() => D.parseBody(body), [body]);
  const layout = useMemo(() => staffLayout(track), [track]);
  const count = track.onsets.length;
  const verses = [...new Set([...song.verses, ...Object.keys(doc.texts)])];

  // Autres voix qui lisent la même section
  const sharedWith = useMemo(
    () => (section ? song.tracks.filter((t) => t.name !== track.name && D.sectionFor(text, t.name)?.headerStart === section.headerStart).map((t) => t.name) : []),
    [text, section, song, track]
  );

  // ---------- document et historique ----------

  const change = (next, tag = "") => {
    if (next === text) return;
    setDoc((d) => {
      const texts = { ...d.texts, [verse]: next };
      const last = d.past[d.past.length - 1];
      // une frappe continue dans le texte = une seule étape d'annulation
      const merge = tag && last?.tag === tag && Date.now() - last.at < 1000;
      const past = merge ? [...d.past.slice(0, -1), { ...last, at: Date.now() }] : [...d.past.slice(-199), { texts: d.texts, tag, at: Date.now() }];
      return { texts, past, future: [] };
    });
    setMessage(null);
  };

  const initial = song.initial;
  useEffect(() => {
    const names = Object.keys({ ...doc.texts, ...initial });
    const same = names.every((v) => (doc.texts[v] || "") === (initial[v] || ""));
    store.write(song.key, same ? null : { texts: doc.texts });
  }, [doc.texts, initial, song.key]);

  // Dit ce qu'une modification a déplacé, et le montre sur les notes.
  const show = (before, after) => {
    const cells = D.changedCells(before, after);
    const inside = [...cells].filter((i) => i < count);
    if (!inside.length) return setEffect({ cells: NONE, text: "" });
    const a = track.onsets[Math.min(...inside)].label;
    const b = track.onsets[Math.max(...inside)].label;
    setEffect({ cells, text: `${plural(inside.length, "note change", "notes changent")} de syllabe, ${a === b ? `mesure ${a}` : `mesures ${a} à ${b}`}.` });
  };

  const setBody = (next, tag) => {
    if (next === body) return;
    show(body, next);
    change(section ? D.replaceSection(text, section, next) : D.addSection(text, D.sectionTitle(track.name), next), tag);
  };

  const travel = (from, to) => {
    if (!doc[from].length) return;
    const step = doc[from][doc[from].length - 1];
    const s = D.sectionFor(step.texts[verse] || "", track.name);
    show(body, s ? D.sectionBody(step.texts[verse], s) : "");
    setDoc({ texts: step.texts, [from]: doc[from].slice(0, -1), [to]: [...doc[to], { texts: doc.texts }] });
    pick(-1);
  };
  const undo = () => travel("past", "future");
  const redo = () => travel("future", "past");

  // Fichier de paroles ouvert par-dessus le morceau en cours
  const incoming = song.incoming;
  useEffect(() => {
    if (incoming) {
      change(incoming.text);
      pick(-1);
      setMessage({ text: "Paroles remplacées par celles du fichier ouvert." });
    }
  }, [incoming]);

  // ---------- saisie sous les notes ----------

  const live = useRef({ sel: -1, draft: "", start: "" });
  function pick(i, from = body) {
    const value = draftOf(D.parseBody(from).cells[i]);
    live.current = { sel: i, draft: value, start: value };
    setSel(i);
    setDraft(value);
  }

  // Applique la saisie en cours et renvoie le texte obtenu.
  const commit = (extra = (b) => b) => {
    const { sel: i, draft: value, start } = live.current;
    let next = body;
    if (i >= 0 && value !== start) {
      const typed = value.trim();
      if (isSign(typed) && i > 0) {
        let k = Math.min(i, parsed.cells.length) - 1;
        while (k > 0 && parsed.cells[k].hold) k--;
        const c = parsed.cells[k];
        if (c && !c.hold) next = D.setCell(body, k, `${c.text}~${typed}${c.join ? "-" : ""}`);
      } else next = D.setCell(body, i, value);
    }
    next = extra(next);
    live.current = { ...live.current, start: value };
    setBody(next);
    return next;
  };

  const go = (i, from) => pick(Math.max(0, Math.min(count - 1, i)), from);
  const act = (op, move = 0) => {
    const i = live.current.sel;
    if (i < 0) return;
    const next = commit((b) => op(b, i));
    go(i + move, next);
  };

  const handlersNow = {
    select(i) {
      go(i, commit());
    },
    type(value) {
      const { sel: i, draft: old } = live.current;
      const end = value.slice(-1);
      live.current.draft = value;
      setDraft(value);
      if (value.length <= old.length && old !== live.current.start) return;
      if (old && old.endsWith(end)) return;
      if (/\s/.test(end)) go(isSign(value) && i > 0 ? i : i + 1, commit());
      else if (end === "-" && value.length > 1) go(i + 1, commit());
      else if (end === "_") {
        live.current.draft = value.replace(/_+$/, "");
        // « la_ » : la note suivante tient aussi
        if (live.current.draft) go(i + 2, commit((b) => (i + 1 < count ? D.setCell(b, i + 1, "") : b)));
        else go(i + 1, commit((b) => D.setCell(b, i, "")));
      }
    },
    key(e) {
      const { sel: i, draft: value, start } = live.current;
      const el = e.target;
      const whole = el.selectionStart === 0 && el.selectionEnd === value.length;
      const mod = e.ctrlKey || e.metaKey;
      const stop = (f) => {
        e.preventDefault();
        f();
      };
      if (e.nativeEvent.isComposing) return;
      if (mod && e.key.toLowerCase() === "z" && value === start) stop(e.shiftKey ? redo : undo);
      else if (mod && e.key.toLowerCase() === "y") stop(redo);
      else if (e.altKey && e.key === "ArrowRight") stop(() => act(D.pushRight, 1));
      else if (e.altKey && e.key === "ArrowLeft") stop(() => act(D.pullLeft));
      else if (e.key === "ArrowRight" && (whole || el.selectionStart === value.length)) stop(() => go(i + 1, commit()));
      else if (e.key === "ArrowLeft" && (whole || el.selectionEnd === 0)) stop(() => go(i - 1, commit()));
      else if (e.key === "Enter") stop(() => go(i + 1, commit()));
      else if (e.key === "Tab" && (e.shiftKey ? i > 0 : i < count - 1)) stop(() => go(i + (e.shiftKey ? -1 : 1), commit()));
      else if (e.key === "Backspace" && !value) stop(() => go(i - 1, commit()));
      else if (e.key === "Escape") stop(() => pick(-1));
    },
    blur() {
      if (live.current.sel < 0) return;
      commit();
    },
  };
  const latest = useRef(handlersNow);
  latest.current = handlersNow;
  const handlers = useMemo(() => ({
    select: (i) => latest.current.select(i),
    type: (v) => latest.current.type(v),
    key: (e) => latest.current.key(e),
    blur: () => latest.current.blur(),
  }), []);

  // ---------- texte ----------

  // Les espaces de fin ne font pas partie de la section : la zone de texte les
  // garde le temps de la frappe.
  const [typed, setTyped] = useState("");
  const typeText = (e) => {
    const value = e.target.value.split("\n").map((l) => (l.trim().startsWith("#") ? l : D.tidyPunctuation(l))).join("\n");
    setTyped(value);
    setBody(value.replace(/\s+$/, ""), "texte");
  };
  // Curseur dans le texte : montre la note correspondante.
  const [caret, setCaret] = useState(-1);
  const locate = () => {
    const pos = area.current.selectionStart;
    const i = parsed.cells.findIndex((c) => pos <= c.end);
    setCaret(i);
    document.querySelector(`.ep-cell[data-i="${i}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  };

  // ---------- écoute ----------

  const stop = useCallback(() => {
    setPlayer((p) => {
      p?.stop();
      return null;
    });
    setCur(-1);
  }, []);
  useEffect(() => () => player?.stop(), [player]);
  const play = () => {
    const from = sel >= 0 ? sel : caret >= 0 ? Math.min(caret, count - 1) : 0;
    setPlayer(startPlayback(song, trackIdx, { from: Math.max(0, track.onsets[from].start - 0.05), speed, others, onEnd: stop }));
  };
  useEffect(() => {
    if (!player) return undefined;
    let shown = -1;
    let frame = 0;
    const tick = () => {
      const pos = player.getPos();
      let i = shown;
      while (i + 1 < track.onsets.length && track.onsets[i + 1].start <= pos + 0.02) i++;
      if (i !== shown) {
        shown = i;
        setCur(i);
        document.querySelector(`.ep-cell[data-i="${i}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
      }
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [player, track]);

  // Barre d'actions au-dessus du clavier tactile, qui recouvre la page (iOS)
  const [lift, setLift] = useState(0);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return undefined;
    const place = () => setLift(vv.scale > 1.05 ? 0 : Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)));
    vv.addEventListener("resize", place);
    vv.addEventListener("scroll", place);
    return () => {
      vv.removeEventListener("resize", place);
      vv.removeEventListener("scroll", place);
    };
  }, []);

  // ---------- navigation et export ----------

  const leave = (f) => {
    commit();
    stop();
    pick(-1);
    setCaret(-1);
    setEffect({ cells: NONE, text: "" });
    f();
  };

  const saveText = () => {
    const suffix = verse === song.verses[0] ? "" : ` - couplet ${verse}`;
    download(text.replace(/\s*$/, "\n"), `${song.base}${suffix}.paroles.txt`);
    if (song.folder) setMessage({ text: "Pour mettre à jour l'app, dépose ce fichier dans le dossier du morceau :", link: UPLOAD + song.folder.map(encodeURIComponent).join("/") });
  };
  const saveSong = async () => {
    try {
      const { data, tracks } = await exportSong(song, doc.texts);
      download(data, song.base + song.ext);
      setMessage({ text: tracks.length ? `Paroles écrites dans le fichier : ${tracks.join(", ")}.` : "Fichier identique à l'original : aucune parole n'a changé." });
    } catch (err) {
      setMessage({ text: `Export impossible : ${err.message}`, bad: true });
    }
  };

  const status = (t) => {
    const s = D.sectionFor(text, t.name);
    if (!s) return { n: 0, none: true };
    const p = D.parseBody(D.sectionBody(text, s));
    if (!p.cells.length) return { n: 0, none: true };
    return p.timed ? { n: 0, timed: true } : { n: p.cells.length - t.onsets.length };
  };
  const st = status(track);
  const extra = parsed.timed ? [] : parsed.cells.slice(count);
  const extraSyl = extra.filter((c) => !c.hold);
  const cell = parsed.cells[sel];
  const embedded = song.kind === "midi" && !body.trim() ? D.textFromEvents(track.lyrics, track.notes).text : "";
  const tool = (label, title, op, move, disabled) => (
    <button type="button" className="ep-btn" title={title} disabled={disabled} onPointerDown={(e) => e.preventDefault()} onClick={() => act(op, move)}>{label}</button>
  );

  return (
    <main className="ep-main">
      <nav className="ep-tabs" aria-label="Voix">
        {song.tracks.map((t, i) => {
          const s = status(t);
          return (
            <button key={i} type="button" aria-pressed={i === trackIdx} className="ep-tab" onClick={() => i !== trackIdx && leave(() => setTrackIdx(i))}>
              {t.name}
              <small className={s.none || s.timed ? "" : s.n ? "warn" : "ok"}>{s.none ? "sans paroles" : s.timed ? "minuté" : s.n ? (s.n > 0 ? `+${s.n}` : `−${-s.n}`) : "✓"}</small>
            </button>
          );
        })}
      </nav>

      <div className="ep-bar-tools">
        <button type="button" className="ep-btn primary" onClick={player ? stop : play}>{player ? "Arrêter" : sel > 0 ? "Écouter d'ici" : "Écouter"}</button>
        <label>
          Vitesse{" "}
          <select value={speed} disabled={Boolean(player)} onChange={(e) => setSpeed(Number(e.target.value))}>
            {[0.5, 0.75, 1, 1.25].map((v) => <option key={v} value={v}>×{String(v).replace(".", ",")}</option>)}
          </select>
        </label>
        <label><input type="checkbox" checked={others} disabled={Boolean(player)} onChange={(e) => setOthers(e.target.checked)} /> Autres voix</label>
        {song.kind === "xml" && (
          <label>
            Couplet{" "}
            <select value={verse} onChange={(e) => leave(() => setVerse(e.target.value))}>
              {verses.map((v) => <option key={v}>{v}</option>)}
              <option value={String(Math.max(...verses.map((v) => parseInt(v, 10) || 0)) + 1)}>nouveau</option>
            </select>
          </label>
        )}
        <span className="ep-spacer" />
        <button type="button" className="ep-btn" disabled={!doc.past.length} onClick={undo}>Annuler</button>
        <button type="button" className="ep-btn" disabled={!doc.future.length} onClick={redo}>Rétablir</button>
        <button type="button" className="ep-btn" disabled={!text.trim()} onClick={saveText}>Télécharger .paroles.txt</button>
        <button type="button" className="ep-btn" onClick={saveSong}>Télécharger {song.ext}</button>
      </div>

      {restored && (
        <p className="ep-note">
          Tes modifications précédentes sur ce fichier ont été reprises.{" "}
          <button type="button" className="ep-link" onClick={() => { change(initial[verse] || ""); pick(-1); setRestored(false); }}>Revenir au fichier d'origine</button>
        </p>
      )}
      {message && <p className={`ep-note${message.bad ? " bad" : ""}`} role="status">{message.text}{message.link && <> <a href={message.link} target="_blank" rel="noreferrer">ouvrir sur GitHub</a></>}</p>}
      {song.repeats && <p className="ep-note">Cette partition contient des reprises. Elles ne sont pas dépliées ici : un .paroles.txt fait d'ici ne suivra pas un MIDI qui joue les reprises.</p>}
      {song.dropped[track.name] > 0 && <p className="ep-note">{plural(song.dropped[track.name], "syllabe")} du MIDI {song.dropped[track.name] > 1 ? "tombent" : "tombe"} là où cette voix ne chante pas : {song.dropped[track.name] > 1 ? "elles n'ont" : "elle n'a"} pas été reprise{song.dropped[track.name] > 1 ? "s" : ""}.</p>}
      {sharedWith.length > 0 && (
        <p className="ep-note">
          Ces paroles servent aussi à : {sharedWith.join(", ")}.{" "}
          <button type="button" className="ep-link" onClick={() => change(D.detachSection(text, section, D.sectionTitle(track.name)))}>Faire une copie pour {track.name}</button>
        </p>
      )}

      <div className="ep-cols">
        <section aria-label="Notes">
          <p className="ep-status" role="status">
            {st.timed ? (
              "Paroles minutées ([0:12] …) : chaque ligne suit l'horloge, pas les notes. Tu peux modifier le texte."
            ) : st.none ? (
              <>Aucune parole pour cette voix. Touche une note et écris, ou colle le texte.{embedded && <> <button type="button" className="ep-link" onClick={() => setBody(embedded)}>Reprendre celles du MIDI</button></>}</>
            ) : st.n < 0 ? (
              <b className="warn">{plural(-st.n, "note")} sans syllabe à la fin</b>
            ) : st.n > 0 ? (
              <b className="bad">{extraSyl.length ? `${plural(extraSyl.length, "syllabe")} en trop` : `${plural(st.n, "tenue")} en trop`}</b>
            ) : (
              <b className="ok">Autant de syllabes que de notes ({count})</b>
            )}
            {effect.text && <span> · {effect.text}</span>}
          </p>
          {!st.timed && <Notes track={track} layout={layout} cells={parsed.cells} sel={sel} draft={draft} cur={cur >= 0 ? cur : caret} changed={effect.cells} handlers={handlers} />}
          {extraSyl.length > 0 && <p className="ep-extra">Sans note : {D.writeCells(extra)}</p>}
        </section>
        <section className="ep-text" aria-label="Texte">
          <label htmlFor="ep-area">Texte{section ? ` [${section.names.join(", ").replace(/^\*$/, "Tous")}]` : ""}</label>
          <textarea
            id="ep-area"
            ref={area}
            value={typed.replace(/\s+$/, "") === body ? typed : body}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            placeholder={"Ky-ri-e e-lei-son,\nKy-ri-e e-lei__-son."}
            onFocus={() => pick(-1)}
            onChange={typeText}
            onSelect={locate}
            onBlur={() => setCaret(-1)}
          />
          <p className="ep-help"><b>-</b> coupe un mot en syllabes · <b>_</b> tient la syllabe une note de plus · <b>~</b> met deux syllabes sur une note · une ligne vide sépare les paragraphes</p>
        </section>
      </div>

      {sel >= 0 && !st.timed && (
        <div className="ep-dock" role="toolbar" aria-label="Note choisie" style={lift ? { bottom: lift + 8 } : undefined}>
          {tool("← Reculer la suite", "Retire cette case : toutes les syllabes suivantes reculent d'une note (Alt + ←)", D.pullLeft, 0, !cell)}
          {tool("Avancer la suite →", "La syllabe précédente tient cette note : tout avance d'une note (Alt + →)", D.pushRight, 1, !cell)}
          {tool("Fusionner", "Met la syllabe suivante sur la même note", D.mergeNext, 0, !cell || cell.hold)}
          {tool("Séparer", "Sépare deux syllabes chantées sur la même note", D.splitCell, 0, !cell || cell.hold || !cell.text.includes("~"))}
          {tool(cell?.brk ? "Coller à la ligne" : "Nouvelle ligne", "Change le découpage en lignes à l'écran", D.toggleBreak, 0, !cell || !sel)}
        </div>
      )}
    </main>
  );
}
