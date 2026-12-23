// Les notes de la voix, mesure par mesure. Elles ne bougent jamais : quand le
// texte change, ce sont les syllabes qui glissent dessous.

import React, { memo, useEffect, useRef } from "react";

const GAP = 7; // entre deux lignes de la portée
const HALF = GAP / 2;

const Cell = memo(function Cell({ i, onset, layout, text, join, hold, state, brk, selected, playing, changed, draft, handlers }) {
  const input = useRef(null);
  useEffect(() => {
    if (!selected) return;
    input.current.focus({ preventScroll: true });
    input.current.select();
    input.current.closest(".ep-cell").scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [selected]);
  const cls = ["ep-cell", state, selected && "selected", playing && "playing", changed && "changed"].filter(Boolean).join(" ");
  const label = hold ? "tenue" : text || "sans syllabe";
  return (
    <div className={cls} data-i={i} style={{ minWidth: 26 + Math.min(onset.len, 4) * 12 }} onClick={() => !selected && handlers.select(i)}>
      <div className="ep-staff" style={{ height: layout.height, "--top": `${layout.staffTop}px` }} aria-hidden="true">
        {onset.glyphs.map((g, k) => {
          const y = layout.y(g.pos);
          return (
            <React.Fragment key={k}>
              {layout.ledgers(g.pos).map((p) => <i key={p} className="ep-ledger" style={{ top: layout.y(p) }} />)}
              <i className="ep-tail" style={{ top: y }} />
              <i className={`ep-head${onset.len >= 2 ? " open" : ""}`} style={{ top: y }} />
              {g.sign && <span className="ep-sign" style={{ top: y }}>{g.sign}</span>}
            </React.Fragment>
          );
        })}
      </div>
      {brk && <span className="ep-brk" title={brk === "//" ? "nouveau paragraphe" : "nouvelle ligne"}>{brk === "//" ? "¶" : "↵"}</span>}
      {selected ? (
        <input
          ref={input}
          className="ep-input"
          value={draft}
          size={Math.max(2, draft.length)}
          placeholder={hold ? "_" : ""}
          aria-label={`Syllabe de la note ${i + 1}, mesure ${onset.label}`}
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => handlers.type(e.target.value)}
          onKeyDown={handlers.key}
          onBlur={handlers.blur}
        />
      ) : (
        <button type="button" className="ep-syl" onFocus={(e) => e.target.matches(":focus-visible") && handlers.select(i)} aria-label={`Note ${i + 1}, mesure ${onset.label} : ${label}`}>
          {hold ? <i className="ep-hold" /> : text ? <>{text.replace(/~/g, "‿")}{join && <span className="ep-hy">-</span>}</> : "·"}
        </button>
      )}
    </div>
  );
});

// Place des notes sur la portée, commune à toute la piste.
export function staffLayout(track) {
  const { bottom } = track.clef;
  const all = track.onsets.flatMap((o) => o.glyphs.map((g) => g.pos));
  const high = Math.max(bottom + 8, ...all) + 2;
  const low = Math.min(bottom, ...all) - 2;
  const y = (pos) => (high - pos) * HALF;
  return {
    height: (high - low) * HALF,
    staffTop: y(bottom + 8),
    y,
    ledgers(pos) {
      const out = [];
      for (let p = bottom - 2; p >= pos; p -= 2) out.push(p);
      for (let p = bottom + 10; p <= pos; p += 2) out.push(p);
      return out;
    },
  };
}

export default function Notes({ track, layout, cells, sel, draft, cur, changed, handlers }) {
  const bars = [];
  track.onsets.forEach((o, i) => {
    let bar = bars[bars.length - 1];
    if (!bar || bar.n !== o.bar) bars.push((bar = { n: o.bar, label: o.label, items: [] }));
    const prev = track.onsets[i - 1];
    const rest = prev ? o.at - (prev.at + prev.len) : 0;
    if (rest > 0.2) bar.items.push(<i key={`r${i}`} className="ep-rest" style={{ width: 10 + Math.min(rest, 4) * 8 }} title="silence" />);
    const c = cells[i];
    bar.items.push(
      <Cell
        key={i}
        i={i}
        onset={o}
        layout={layout}
        text={c?.text || ""}
        join={Boolean(c?.join)}
        hold={Boolean(c?.hold)}
        state={c ? "" : "empty"}
        brk={c?.brk || ""}
        selected={sel === i}
        draft={sel === i ? draft : ""}
        playing={cur === i}
        changed={changed.has(i)}
        handlers={handlers}
      />
    );
  });
  return (
    <div className="ep-notes" style={{ "--gap": `${GAP}px` }}>
      {bars.map((b) => (
        <div className="ep-bar" key={b.n}>
          <span className="ep-barno">{b.label}</span>
          {b.items}
        </div>
      ))}
    </div>
  );
}
