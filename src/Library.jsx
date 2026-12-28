import React, { useEffect, useMemo, useRef, useState } from "react";
import { NoteIcon, ChevronIcon, ListIcon, PlusIcon, CheckIcon } from "./icons";
import { newSetlist, toggleSong, moveSong, sharedListFile } from "./setlists";

// Bibliothèque des morceaux intégrés, rangés en dossiers (compositeur,
// œuvre…). On navigue de dossier en dossier avec un fil d'Ariane, ou on
// cherche directement un titre dans toute la bibliothèque. Le dernier
// dossier ouvert est retenu d'une visite à l'autre.
//
// Second onglet, « Listes » : des programmes qui piochent dans toute la
// bibliothèque sans rien dupliquer (voir setlists.js). Celles du chœur
// viennent de Drive et ne se modifient pas ici ; les autres sont à l'appareil.

const DIR_KEY = "mini-piano-library-dir";
const VIEW_KEY = "mini-piano-library-view";

const fold = (s) =>
  String(s || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

const FolderIcon = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" fill="currentColor" fillOpacity="0.12" />
  </svg>
);

const SearchIcon = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </svg>
);

const CloseIcon = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
    strokeLinecap="round" aria-hidden="true" focusable="false">
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
);

function readDir() {
  try {
    const v = JSON.parse(localStorage.getItem(DIR_KEY));
    return Array.isArray(v) ? v : [];
  } catch (err) {
    return [];
  }
}

function saveDir(dir) {
  try {
    localStorage.setItem(DIR_KEY, JSON.stringify(dir));
  } catch (err) {
    /* stockage indisponible : sans conséquence */
  }
}

// Onglet et liste ouverts en dernier.
function readView() {
  try {
    const v = JSON.parse(localStorage.getItem(VIEW_KEY));
    if (v && v.tab === "lists") return { tab: "lists", listId: v.listId || null };
  } catch (err) {
    /* stockage indisponible : sans conséquence */
  }
  return { tab: "folders", listId: null };
}

const countLabel = (n) => `${n} morceau${n > 1 ? "x" : ""}`;

const startsWith = (folder, dir) => dir.every((d, i) => folder[i] === d);

export function Library({ songs, selected, loading, onOpen, onChoose, lists, sharedLists, onListsChange, playingList }) {
  const [open, setOpen] = useState(false);
  const [dir, setDir] = useState(readDir);
  const [query, setQuery] = useState("");
  const [view, setView] = useState(readView); // { tab: "folders" | "lists", listId }
  const [adding, setAdding] = useState(false); // choix des morceaux de la liste ouverte
  const [editing, setEditing] = useState(false); // ordre et retraits dans la liste ouverte
  const [draftName, setDraftName] = useState(null); // nom en cours de saisie (null : pas de saisie)
  const searchRef = useRef(null);
  const rootRef = useRef(null);

  const current = useMemo(
    () => (songs || []).find((s) => s.name === selected) || null,
    [songs, selected]
  );

  const list = view.tab === "lists" ? [...sharedLists, ...lists].find((l) => l.id === view.listId) || null : null;
  const byName = useMemo(() => new Map((songs || []).map((s) => [s.name, s])), [songs]);

  const show = (tab, listId = null) => {
    const v = { tab, listId };
    setView(v);
    setAdding(false);
    setEditing(false);
    setDraftName(null);
    setQuery("");
    try {
      localStorage.setItem(VIEW_KEY, JSON.stringify(v));
    } catch (err) {
      /* stockage indisponible : sans conséquence */
    }
  };

  const updateList = (next) => onListsChange(lists.map((l) => (l.id === next.id ? next : l)));

  // Même saisie pour créer une liste (aucune ouverte) et pour la renommer.
  const submitName = (e) => {
    e.preventDefault();
    const name = draftName.trim();
    if (!name) return;
    if (list) {
      updateList({ ...list, name });
      setDraftName(null);
      return;
    }
    const created = newSetlist(name);
    onListsChange([...lists, created]);
    show("lists", created.id);
    setAdding(true); // liste vide : on enchaîne sur le choix des morceaux
  };

  // Fichier à déposer dans le dossier Drive : la liste devient celle du chœur.
  const exportList = () => {
    const { name, text } = sharedListFile(list);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  };

  const listRow = (l) => (
    <li key={l.id}>
      <button type="button" className="lib-row lib-folder" onClick={() => show("lists", l.id)}>
        <span className="lib-icon"><ListIcon size={18} /></span>
        <span className="lib-text"><span className="lib-name">{l.name}</span></span>
        <span className="lib-count">{countLabel(l.songs.length)}</span>
        <span className="lib-go"><ChevronIcon size={16} /></span>
      </button>
    </li>
  );

  const deleteList = () => {
    if (!window.confirm(`Supprimer la liste « ${list.name} » ? Les morceaux restent dans la bibliothèque.`)) return;
    onListsChange(lists.filter((l) => l.id !== list.id));
    show("lists");
  };

  // Dossier mémorisé disparu (fichiers déplacés) : on remonte au plus proche.
  useEffect(() => {
    if (!songs || !songs.length) return;
    let d = dir;
    while (d.length && !songs.some((s) => startsWith(s.folder || [], d))) d = d.slice(0, -1);
    if (d.length !== dir.length) setDir(d);
  }, [songs]);

  const goTo = (d) => {
    setDir(d);
    saveDir(d);
    setQuery("");
  };

  const openLibrary = () => {
    onOpen();
    if (current && playingList) show("lists", playingList.id);
    else {
      if (current) goTo(current.folder || []);
      show(current ? "folders" : view.tab, view.listId);
    }
    setOpen(true);
  };

  // À l'ouverture, la liste est amenée dans le champ de vision (téléphone).
  const panelRef = useRef(null);
  useEffect(() => {
    const panel = panelRef.current;
    if (!open || !panel || !panel.scrollIntoView) return;
    // En portrait (panneau dans le flux), le bouton remonte en haut de
    // l'écran pour laisser toute la place à la liste ; sinon, simple
    // ajustement pour que le panneau soit visible.
    const inFlow = window.getComputedStyle(panel).position === "static";
    (inFlow ? rootRef.current : panel).scrollIntoView({
      block: inFlow ? "start" : "nearest",
      behavior: "smooth",
    });
  }, [open]);

  // Échap ferme la bibliothèque ; un clic ailleurs aussi.
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    const onDown = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  // Contenu du dossier courant : sous-dossiers (avec leur nombre de
  // morceaux) puis morceaux.
  const content = useMemo(() => {
    const all = songs || [];
    const folders = new Map();
    const here = [];
    for (const s of all) {
      const f = s.folder || [];
      if (!startsWith(f, dir)) continue;
      if (f.length === dir.length) here.push(s);
      else {
        const name = f[dir.length];
        folders.set(name, (folders.get(name) || 0) + 1);
      }
    }
    const sortedFolders = [...folders.entries()].sort((a, b) =>
      a[0].localeCompare(b[0], "fr", { numeric: true })
    );
    return { folders: sortedFolders, songs: here };
  }, [songs, dir]);

  const results = useMemo(() => {
    const q = fold(query.trim());
    if (!q) return null;
    const words = q.split(/\s+/);
    return (songs || []).filter((s) => {
      const hay = fold([...(s.folder || []), s.title].join(" "));
      return words.every((w) => hay.includes(w));
    });
  }, [songs, query]);

  const choose = (s) => {
    if (adding) {
      updateList(toggleSong(list, s.name));
      return;
    }
    if (!list) goTo(s.folder || []);
    setOpen(false);
    onChoose(s.name, list ? list.id : null);
  };

  const songRow = (s, showPath) => {
    const picked = adding && list.songs.includes(s.name);
    return (
    <li key={s.name}>
      <button
        type="button"
        className={`lib-row lib-song${(adding ? picked : s.name === selected) ? " is-selected" : ""}`}
        aria-pressed={adding ? picked : undefined}
        onClick={() => choose(s)}
      >
        <span className="lib-icon">
          {!adding ? <NoteIcon size={16} /> : picked ? <CheckIcon size={18} /> : <PlusIcon size={18} />}
        </span>
        <span className="lib-text">
          <span className="lib-name">{s.title}</span>
          {showPath && s.folder && s.folder.length > 0 && (
            <span className="lib-path">{s.folder.join(" › ")}</span>
          )}
        </span>
        {(s.hasLyrics || s.lyricsFile) && <span className="lib-badge">paroles</span>}
      </button>
    </li>
    );
  };

  // Ligne de la liste ouverte en mode « Modifier » : monter, descendre, retirer.
  const editRow = (name, i) => {
    const s = byName.get(name);
    const title = s ? s.title : name.split("/").pop().replace(/\.midi?$/i, "");
    return (
      <li key={name} className="lib-row lib-edit">
        <span className="lib-text">
          <span className="lib-name">{title}</span>
          <span className="lib-path">{s ? (s.folder || []).join(" › ") : "Introuvable dans la bibliothèque"}</span>
        </span>
        <span className="lib-tools">
          <button type="button" disabled={i === 0} onClick={() => updateList(moveSong(list, i, -1))} aria-label={`Monter ${title}`}>
            <span className="lib-flip"><ChevronIcon size={18} /></span>
          </button>
          <button type="button" disabled={i === list.songs.length - 1} onClick={() => updateList(moveSong(list, i, 1))} aria-label={`Descendre ${title}`}>
            <ChevronIcon size={18} />
          </button>
          <button type="button" onClick={() => updateList(toggleSong(list, name))} aria-label={`Retirer ${title} de la liste`}>
            <CloseIcon size={16} />
          </button>
        </span>
      </li>
    );
  };

  const missingRow = (name) => (
    <li key={name} className="lib-row lib-missing">
      <span className="lib-icon"><NoteIcon size={16} /></span>
      <span className="lib-text">
        <span className="lib-name">{name.split("/").pop().replace(/\.midi?$/i, "")}</span>
        <span className="lib-path">Introuvable : renommé ou déplacé dans la bibliothèque ?</span>
      </span>
    </li>
  );

  const nameForm = (
    <form className="lib-form" onSubmit={submitName}>
      <input
        type="text"
        autoFocus
        maxLength={80}
        value={draftName || ""}
        onChange={(e) => setDraftName(e.target.value)}
        placeholder="Concert de printemps"
        aria-label="Nom de la liste"
      />
      <button type="submit" className="chip-btn" disabled={!(draftName || "").trim()}>
        {list ? "Renommer" : "Créer"}
      </button>
      <button type="button" className="lib-close" onClick={() => setDraftName(null)} aria-label="Annuler">
        <CloseIcon size={16} />
      </button>
    </form>
  );

  const unavailable =
    songs === null || loading ? (
      <li className="lib-empty"><span className="spinner" aria-hidden="true" /> Chargement de la bibliothèque…</li>
    ) : songs.length === 0 ? (
      <li className="lib-empty">Bibliothèque indisponible pour l'instant (hors ligne ?). « Fichier MIDI » reste possible.</li>
    ) : null;

  return (
    <div className="library" ref={rootRef}>
      <button
        type="button"
        className={`lib-trigger${open ? " is-open" : ""}`}
        onClick={() => (open ? setOpen(false) : openLibrary())}
        aria-expanded={open}
        aria-haspopup="true"
      >
        <span className="lib-icon"><NoteIcon size={18} /></span>
        <span className="lib-text">
          {current ? (
            <>
              <span className="lib-name">{current.title}</span>
              {playingList ? (
                <span className="lib-path">Liste : {playingList.name}</span>
              ) : current.folder && current.folder.length > 0 && (
                <span className="lib-path">{current.folder.join(" › ")}</span>
              )}
            </>
          ) : (
            <span className="lib-name lib-placeholder">Bibliothèque des morceaux</span>
          )}
        </span>
        <span className="lib-chevron"><ChevronIcon size={16} /></span>
      </button>

      {open && (
        <div className="lib-panel" ref={panelRef} role="dialog" aria-label="Bibliothèque des morceaux">
          <div className="lib-head">
            {adding && list ? (
              <>
                <span className="lib-adding">Ajouter à « {list.name} » ({list.songs.length})</span>
                <button type="button" className="chip-btn" onClick={() => { setAdding(false); setQuery(""); }}>
                  Terminé
                </button>
              </>
            ) : (
              <div className="segmented segmented-sm lib-tabs">
                <button type="button" aria-pressed={view.tab === "folders"} className={view.tab === "folders" ? "is-selected" : ""} onClick={() => show("folders")}>
                  Dossiers
                </button>
                <button type="button" aria-pressed={view.tab === "lists"} className={view.tab === "lists" ? "is-selected" : ""} onClick={() => show("lists")}>
                  Listes
                </button>
              </div>
            )}
            <button type="button" className="lib-close" onClick={() => setOpen(false)} aria-label="Fermer">
              <CloseIcon />
            </button>
          </div>

          {view.tab === "folders" || (adding && list) ? (
          <>
          <nav className="lib-crumbs" aria-label="Dossier">
            <button type="button" className={dir.length ? "" : "is-current"} onClick={() => goTo([])}>
              Bibliothèque
            </button>
            {dir.map((d, i) => (
              <React.Fragment key={i}>
                <span className="lib-sep" aria-hidden="true">›</span>
                <button
                  type="button"
                  className={i === dir.length - 1 ? "is-current" : ""}
                  onClick={() => goTo(dir.slice(0, i + 1))}
                >
                  {d}
                </button>
              </React.Fragment>
            ))}
          </nav>

          <label className="lib-search">
            <SearchIcon />
            <input
              ref={searchRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Chercher un morceau, un compositeur…"
              aria-label="Chercher dans la bibliothèque"
            />
          </label>

          <ul className="lib-list">
            {unavailable ? unavailable : results ? (
              results.length ? results.map((s) => songRow(s, true)) : <li className="lib-empty">Aucun morceau ne correspond.</li>
            ) : (
              <>
                {dir.length > 0 && (
                  <li>
                    <button type="button" className="lib-row lib-up" onClick={() => goTo(dir.slice(0, -1))}>
                      <span className="lib-icon lib-back"><ChevronIcon size={16} /></span>
                      <span className="lib-text"><span className="lib-name">Dossier parent</span></span>
                    </button>
                  </li>
                )}
                {content.folders.map(([name, count]) => (
                  <li key={"d:" + name}>
                    <button type="button" className="lib-row lib-folder" onClick={() => goTo([...dir, name])}>
                      <span className="lib-icon"><FolderIcon /></span>
                      <span className="lib-text"><span className="lib-name">{name}</span></span>
                      <span className="lib-count">{countLabel(count)}</span>
                      <span className="lib-go"><ChevronIcon size={16} /></span>
                    </button>
                  </li>
                ))}
                {content.songs.map((s) => songRow(s, false))}
                {!content.folders.length && !content.songs.length && <li className="lib-empty">Dossier vide.</li>}
              </>
            )}
          </ul>
          </>
          ) : list ? (
          <>
            {draftName !== null ? nameForm : (
              <div className="lib-listhead">
                <span className="lib-listname">{list.name}</span>
                {list.shared ? (
                  <span className="lib-badge">liste du chœur</span>
                ) : (
                  <button type="button" className="chip-btn" onClick={() => { setEditing(false); setAdding(true); }}>
                    <PlusIcon size={16} /> Ajouter
                  </button>
                )}
                {!list.shared && (list.songs.length > 0 || editing) && (
                  <button type="button" className="chip-btn" onClick={() => setEditing(!editing)}>
                    {editing ? "Terminé" : "Modifier"}
                  </button>
                )}
              </div>
            )}
            <ul className="lib-list">
              {!editing && (
                <li>
                  <button type="button" className="lib-row lib-up" onClick={() => show("lists")}>
                    <span className="lib-icon lib-back"><ChevronIcon size={16} /></span>
                    <span className="lib-text"><span className="lib-name">Toutes les listes</span></span>
                  </button>
                </li>
              )}
              {unavailable || (list.songs.length === 0 ? (
                <li className="lib-empty">{list.shared ? "Liste vide." : "Liste vide : touchez « Ajouter » pour choisir des morceaux."}</li>
              ) : editing ? (
                list.songs.map(editRow)
              ) : (
                list.songs.map((name) => (byName.has(name) ? songRow(byName.get(name), true) : missingRow(name)))
              ))}
            </ul>
            {!list.shared && (editing || list.songs.length === 0) && draftName === null && (
              <div className="lib-actions">
                <button type="button" className="chip-btn" onClick={() => setDraftName(list.name)}>Renommer</button>
                {list.songs.length > 0 && (
                  <button type="button" className="chip-btn" onClick={exportList} title="Télécharger le fichier à déposer dans le dossier Google Drive">
                    Fichier pour Drive
                  </button>
                )}
                <button type="button" className="chip-btn" onClick={deleteList}>Supprimer la liste</button>
              </div>
            )}
          </>
          ) : (
          <>
            <ul className="lib-list">
              {sharedLists.length > 0 && <li className="lib-section">Listes du chœur</li>}
              {sharedLists.map(listRow)}
              {sharedLists.length > 0 && <li className="lib-section">Mes listes</li>}
              {lists.length === 0 && (
                <li className="lib-empty">
                  Une liste réunit des morceaux de plusieurs dossiers, dans l'ordre voulu : le programme d'un concert, par exemple.
                </li>
              )}
              {lists.map(listRow)}
            </ul>
            {draftName !== null ? nameForm : (
              <div className="lib-actions">
                <button type="button" className="chip-btn" onClick={() => setDraftName("")}>
                  <PlusIcon size={16} /> Nouvelle liste
                </button>
              </div>
            )}
          </>
          )}
        </div>
      )}
    </div>
  );
}
