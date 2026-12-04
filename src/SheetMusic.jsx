import { useEffect, useMemo, useRef, useState } from 'react';
import { deleteSheet, listSheets, saveSheet, scanSheet } from './cloud.js';
import { newSound, playBuffer, wakeContext } from './soundBus.js';
import Icon from './Icon.jsx';

// Sheet Music (the owner's account only): take a photo of a page of sheet
// music, PitchPop reads its notes (Claude, through the pitchpop-sheet-scan
// function), saves the piece to the family account, and plays it back at
// any speed with the keys lighting up. A piece can have several pages.

const LETTER = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const WHITE_PCS = [0, 2, 4, 5, 7, 9, 11];
const SPEEDS = [0.5, 0.75, 1, 1.25];
const LOOKAHEAD_S = 0.3;

// "F#4" -> 66 (middle C = C4 = 60).
export function noteMidi(name) {
  const m = /^([A-G])(#{1,2}|b{1,2})?(-?\d)$/.exec(name);
  if (!m) return null;
  const shift = (m[2] || '').split('').reduce((s, c) => s + (c === '#' ? 1 : -1), 0);
  return (Number(m[3]) + 1) * 12 + LETTER[m[1]] + shift;
}
const midiFreq = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

// A page's events ({ m, b, d, h, n }) as notes on one timeline, in beats
// (quarter notes) from the start: [{ at, d, h, midis }], sorted. `from` is
// where this page starts (after the earlier pages).
function timeline(page, from = 0) {
  const [num, den] = (page.timeSignature || '4/4').split('/').map(Number);
  const bar = (num * 4) / (den || 4) || 4;
  const raw = (page.events || []).map((e) => ({
    at: (e.m - 1) * bar + e.b,
    d: e.d,
    h: e.h,
    midis: e.n.map(noteMidi).filter((x) => x != null),
  }));
  const first = Math.min(0, ...raw.map((e) => e.at));
  return raw.filter((e) => e.midis.length).map((e) => ({ ...e, at: e.at - first + from }));
}

// Every page of a piece, one after the other, plus where each measure
// starts (for "measure 5 of 32").
function pieceTimeline(piece) {
  let from = 0;
  const notes = [];
  const bars = [];
  (piece.pages || []).forEach((page) => {
    const [num, den] = (page.timeSignature || '4/4').split('/').map(Number);
    const bar = (num * 4) / (den || 4) || 4;
    const t = timeline(page, from);
    notes.push(...t);
    const end = Math.max(from, ...t.map((e) => e.at + e.d));
    for (let b = from; b < end - 0.001; b += bar) bars.push(b);
    from = Math.ceil((end - from) / bar) * bar + from;
  });
  notes.sort((a, b) => a.at - b.at);
  return { notes, bars, length: from };
}

// A photo, made small enough to send (and a tiny one for the list).
function shrink(file, maxSide, quality) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('image'));
    };
    img.src = url;
  });
}

const PROBLEMS = {
  signin: 'Sign in to scan sheet music.',
  owner_only: 'Scanning is only on for the owner’s account.',
  not_configured: 'Scanning isn’t set up yet: the reading key still needs to be added in Supabase.',
  limit: 'That’s all the scans for today. Try again tomorrow.',
  image: 'That photo couldn’t be read. Try another one.',
  reader: 'The music couldn’t be read just now. Try again in a minute.',
};

export default function SheetMusic({ engine }) {
  const [pieces, setPieces] = useState(null); // null while loading
  const [open, setOpen] = useState(null); // the piece being played
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const fileRef = useRef(null);
  const addingTo = useRef(null);

  useEffect(() => {
    listSheets()
      .then(setPieces)
      .catch(() => {
        setPieces([]);
        setProblem('Your saved music couldn’t be loaded. Check the internet and try again.');
      });
  }, []);

  function pickPhoto(piece = null) {
    addingTo.current = piece;
    setProblem('');
    fileRef.current?.click();
  }

  async function onPhoto(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    setProblem('');
    try {
      const [big, thumb] = await Promise.all([shrink(file, 2000, 0.85), shrink(file, 360, 0.6)]);
      const page = await scanSheet(big.split(',')[1]);
      if (!page.events?.length) throw new Error(page.unsure ? 'notmusic' : 'reader');
      const base = addingTo.current;
      const data = base
        ? { ...base.data, pages: [...base.data.pages, page] }
        : { bpm: page.bpm, composer: page.composer, keySignature: page.keySignature, pages: [page] };
      const saved = await saveSheet({ id: base?.id, title: base?.title || page.title, data, thumb: base ? undefined : thumb });
      setPieces((list) => [saved, ...(list || []).filter((p) => p.id !== saved.id)]);
      setOpen(saved);
      if (page.unsure) setProblem(`Hard to read: ${page.unsure}`);
    } catch (err) {
      setProblem(err.message === 'notmusic' ? 'That doesn’t look like sheet music.' : PROBLEMS[err.message] || PROBLEMS.reader);
    } finally {
      setBusy(false);
    }
  }

  const input = (
    <input ref={fileRef} type="file" accept="image/*" onChange={onPhoto} hidden />
  );

  if (busy) {
    return (
      <div className="sheets">
        {input}
        <div className="sheets-reading">
          <Icon name="notebook" size="56px" />
          <h2 className="screen-title">Reading the music…</h2>
          <p className="screen-sub">This takes about half a minute.</p>
        </div>
      </div>
    );
  }

  if (open) {
    return (
      <div className="sheets">
        {input}
        <SheetPlayer
          key={open.id + (open.data.pages || []).length}
          piece={open}
          engine={engine}
          problem={problem}
          onBack={() => {
            newSound();
            setOpen(null);
            setProblem('');
          }}
          onAddPage={() => pickPhoto(open)}
          onRename={async (title) => {
            const saved = await saveSheet({ id: open.id, title, data: open.data }).catch(() => null);
            if (saved) {
              setOpen(saved);
              setPieces((list) => list.map((p) => (p.id === saved.id ? saved : p)));
            }
          }}
          onDelete={async () => {
            if (!window.confirm(`Delete “${open.title}”?`)) return;
            newSound();
            await deleteSheet(open.id).catch(() => null);
            setPieces((list) => list.filter((p) => p.id !== open.id));
            setOpen(null);
          }}
        />
      </div>
    );
  }

  return (
    <div className="sheets">
      {input}
      <h2 className="screen-title">Sheet Music</h2>
      <p className="screen-sub">Take a photo of a page, then hear it at any speed.</p>
      <button className="pill-btn-primary pill-btn-full sheets-scan" onClick={() => pickPhoto()}>
        <Icon name="notebook" /> Scan a page
      </button>
      {problem && <p className="sheets-problem">{problem}</p>}
      {pieces === null ? (
        <p className="screen-sub">Loading…</p>
      ) : pieces.length ? (
        <div className="sheets-list">
          {pieces.map((p) => (
            <button key={p.id} className="sheets-item" onClick={() => setOpen(p)}>
              {p.thumb ? <img src={p.thumb} alt="" /> : <span className="sheets-item-blank" />}
              <span className="sheets-item-text">
                <b>{p.title}</b>
                <span>
                  {(p.data.pages || []).length} {(p.data.pages || []).length === 1 ? 'page' : 'pages'} ·{' '}
                  {new Date(p.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                </span>
              </span>
            </button>
          ))}
        </div>
      ) : (
        <p className="sheets-empty">No music yet. Scan a page to start.</p>
      )}
    </div>
  );
}

function SheetPlayer({ piece, engine, problem, onBack, onAddPage, onRename, onDelete }) {
  const { notes, bars, length } = useMemo(() => pieceTimeline(piece.data), [piece]);
  const baseBpm = piece.data.bpm || 90;
  const [speed, setSpeed] = useState(1);
  const [hands, setHands] = useState('both'); // 'both' | 'R' | 'L'
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState(0); // beats
  const run = useRef(null); // { ctx, startCtx, startBeat, next, timer, raf }
  const settings = useRef({ speed, hands });
  settings.current = { speed, hands };

  // The notes' sounds, ready ahead (when the recorded piano isn't loaded).
  useEffect(() => {
    const pitches = [...new Set(notes.flatMap((n) => n.midis))];
    pitches.forEach((m) => engine.getToneBuffer(midiFreq(m)));
  }, [notes, engine]);

  useEffect(() => () => stop(), []); // eslint-disable-line react-hooks/exhaustive-deps

  const secPerBeat = () => 60 / (baseBpm * settings.current.speed);

  function stop() {
    const r = run.current;
    if (!r) return;
    clearInterval(r.timer);
    cancelAnimationFrame(r.raf);
    run.current = null;
    newSound();
  }

  function sound(ctx, midi, when, dur, volume) {
    const releaseAt = when + Math.max(0.12, dur * 0.95);
    if (engine.playPianoNote(ctx, midi, { when, volume, releaseAt })) return;
    engine.getToneBuffer(midiFreq(midi)).then((buf) => playBuffer(ctx, buf, volume * 0.8, when, { releaseAt }));
  }

  async function play(from = pos) {
    stop();
    const start = from >= length - 0.01 ? 0 : from;
    const ctx = engine.ensureAudio();
    await wakeContext(ctx);
    const r = { ctx, startCtx: ctx.currentTime + 0.08, startBeat: start, next: notes.findIndex((n) => n.at >= start - 0.001) };
    if (r.next < 0) r.next = notes.length;
    run.current = r;
    const beatAt = (t) => r.startBeat + (t - r.startCtx) / secPerBeat();
    r.timer = setInterval(() => {
      const until = beatAt(ctx.currentTime + LOOKAHEAD_S);
      while (r.next < notes.length && notes[r.next].at <= until) {
        const n = notes[r.next];
        r.next += 1;
        const { hands: h } = settings.current;
        if (h !== 'both' && n.h !== h) continue;
        const when = Math.max(ctx.currentTime, r.startCtx + (n.at - r.startBeat) * secPerBeat());
        n.midis.forEach((m) => sound(ctx, m, when, n.d * secPerBeat(), n.h === 'L' ? 0.55 : 0.7));
      }
    }, 25);
    const tick = () => {
      if (run.current !== r) return;
      const b = beatAt(ctx.currentTime);
      if (b >= length + 0.5) {
        stop();
        setPlaying(false);
        setPos(0);
        return;
      }
      setPos(Math.max(start, b));
      r.raf = requestAnimationFrame(tick);
    };
    r.raf = requestAnimationFrame(tick);
    setPlaying(true);
  }

  function pause() {
    stop();
    setPlaying(false);
  }

  // A new speed (or hand) while playing: carry on from here at once.
  function changeSpeed(next) {
    setSpeed(next);
    settings.current = { ...settings.current, speed: next };
    if (run.current) play(pos);
  }

  const lit = new Map();
  notes.forEach((n) => {
    if (n.at <= pos + 0.001 && pos < n.at + n.d && (hands === 'both' || n.h === hands)) n.midis.forEach((m) => lit.set(m, n.h));
  });
  let bar = 0;
  bars.forEach((b, i) => {
    if (b <= pos + 0.001) bar = i;
  });
  const all = notes.flatMap((n) => n.midis);
  const low = all.length ? Math.min(...all) : 60;
  const high = all.length ? Math.max(...all) : 72;

  return (
    <div className="sheet-player">
      <button className="sheets-back" onClick={onBack}>
        ← All music
      </button>
      <input
        className="sheet-title"
        defaultValue={piece.title}
        aria-label="Title"
        onBlur={(e) => {
          const v = e.target.value.trim();
          if (v && v !== piece.title) onRename(v);
        }}
      />
      {problem && <p className="sheets-problem">{problem}</p>}
      <p className="sheet-where">
        Measure {Math.min(bar + 1, bars.length)} of {bars.length} · {Math.round(baseBpm * speed)} beats a minute
      </p>
      <input
        className="sheet-seek"
        type="range"
        min={0}
        max={Math.max(0, bars.length - 1)}
        value={bar}
        aria-label="Measure"
        onChange={(e) => {
          const b = bars[Number(e.target.value)] ?? 0;
          setPos(b);
          if (run.current) play(b);
        }}
      />
      <PianoKeys low={low} high={high} lit={lit} />
      <div className="sheet-controls">
        <button className="pill-btn-secondary" onClick={() => (run.current ? play(0) : setPos(0))} aria-label="Back to the start">
          ⏮︎
        </button>
        <button className="pill-btn-primary sheet-play" onClick={() => (playing ? pause() : play())}>
          {playing ? 'Pause' : '▶︎ Play'}
        </button>
      </div>
      <div className="sheet-row">
        <span className="sheet-label">Speed</span>
        <div className="sheet-choices" role="radiogroup" aria-label="Speed">
          {SPEEDS.map((s) => (
            <button key={s} role="radio" aria-checked={speed === s} className={`sheet-choice${speed === s ? ' sheet-choice-on' : ''}`} onClick={() => changeSpeed(s)}>
              {s === 1 ? 'Normal' : `${Math.round(s * 100)}%`}
            </button>
          ))}
        </div>
      </div>
      <div className="sheet-row">
        <span className="sheet-label">Hands</span>
        <div className="sheet-choices" role="radiogroup" aria-label="Hands">
          {[
            ['both', 'Both'],
            ['R', 'Right'],
            ['L', 'Left'],
          ].map(([id, label]) => (
            <button key={id} role="radio" aria-checked={hands === id} className={`sheet-choice${hands === id ? ' sheet-choice-on' : ''}`} onClick={() => setHands(id)}>
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="sheet-more">
        <button className="pill-btn-secondary" onClick={onAddPage}>
          + Add the next page
        </button>
        <button className="sheet-delete" onClick={onDelete}>
          Delete
        </button>
      </div>
    </div>
  );
}

// The keyboard from the piece's lowest note to its highest (two octaves at
// least), the keys being played lit: blue for the right hand, orange for
// the left.
function PianoKeys({ low, high, lit }) {
  let start = Math.floor(Math.min(low, 60) / 12) * 12;
  let end = Math.ceil((Math.max(high, start + 23) + 1) / 12) * 12;
  if (end - start > 61) {
    start = Math.floor(low / 12) * 12;
    end = Math.ceil((high + 1) / 12) * 12;
  }
  const whites = [];
  for (let m = start; m < end; m++) if (WHITE_PCS.includes(m % 12)) whites.push(m);
  const W = 20;
  const H = 84;
  const color = (m) => (lit.get(m) === 'L' ? '#ff922b' : '#4c6ef5');
  return (
    <svg className="sheet-keys" viewBox={`0 0 ${whites.length * W} ${H}`} role="img" aria-label="The keys being played">
      {whites.map((m, i) => (
        <rect key={m} x={i * W + 0.5} y="0" width={W - 1} height={H} rx="3" fill={lit.has(m) ? color(m) : '#fff'} stroke="#c9cfe0" />
      ))}
      {whites.map((m, i) =>
        [0, 2, 5, 7, 9].includes(m % 12) && i < whites.length - 1 ? (
          <rect key={`b${m}`} x={(i + 1) * W - 6} y="0" width="12" height={H * 0.6} rx="2" fill={lit.has(m + 1) ? color(m + 1) : '#1d2140'} />
        ) : null,
      )}
      {whites.map((m, i) =>
        m % 12 === 0 ? (
          <text key={`t${m}`} x={i * W + W / 2} y={H - 6} textAnchor="middle" fontSize="8" fill="#8a94a8">
            C{m / 12 - 1}
          </text>
        ) : null,
      )}
    </svg>
  );
}
