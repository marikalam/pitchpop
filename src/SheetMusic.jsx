import { useEffect, useMemo, useRef, useState } from 'react';
import { deleteSheet, listSheets, saveSheet, scanSheet, sheetImageUrl, uploadSheetImage } from './cloud.js';
import { freshAudioContext, newSound, playBuffer, wakeContext } from './soundBus.js';
import Icon from './Icon.jsx';

// Sheet Music (the owner's account only): take a photo of a page of sheet
// music, frame it, and PitchPop reads its notes (Claude, through the
// pitchpop-sheet-scan function). The piece is saved to the family account
// with the page's photo, and plays back at any speed: the measure being
// played lights up on the page and its keys on the keyboard, a hard part
// can loop, and a note read wrong can be fixed. A piece can have several
// pages.

const LETTER = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const WHITE_PCS = [0, 2, 4, 5, 7, 9, 11];
// The speed slider: 10% (super slow) to 150%.
const MIN_SPEED = 0.1;
const MAX_SPEED = 1.5;

// "F#4" -> 66 (middle C = C4 = 60), and back.
export function noteMidi(name) {
  const m = /^([A-G])(#{1,2}|b{1,2})?(-?\d)$/.exec(name);
  if (!m) return null;
  const shift = (m[2] || '').split('').reduce((s, c) => s + (c === '#' ? 1 : -1), 0);
  return (Number(m[3]) + 1) * 12 + LETTER[m[1]] + shift;
}
const midiName = (midi) => `${NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
const showName = (name) => name.replace('#', '♯').replace(/^([A-G])b/, '$1♭');
const midiFreq = (midi) => 440 * Math.pow(2, (midi - 69) / 12);
const barLength = (page) => {
  const [num, den] = (page.timeSignature || '4/4').split('/').map(Number);
  return (num * 4) / (den || 4) || 4;
};

// Every page of a piece on one timeline, in beats (quarter notes) from the
// start. notes: [{ at, d, h, midis, pi, ei }] (pi, ei: the page and event
// it came from, for fixing it); bars: [{ at, pi, m }], where each measure
// starts; length: the end.
function pieceTimeline(piece) {
  let from = 0;
  const notes = [];
  const bars = [];
  (piece.pages || []).forEach((page, pi) => {
    const bar = barLength(page);
    const events = page.events || [];
    if (!events.length) return;
    const starts = events.map((e) => (e.m - 1) * bar + e.b);
    const first = Math.min(0, ...starts);
    events.forEach((e, ei) => {
      const names = e.n.filter((x) => noteMidi(x) != null);
      const midis = names.map(noteMidi);
      if (midis.length) notes.push({ at: starts[ei] - first + from, d: e.d, h: e.h, midis, names, pi, ei });
    });
    const ms = events.map((e) => e.m);
    for (let m = Math.min(...ms); m <= Math.max(...ms); m++) bars.push({ at: Math.max(from, (m - 1) * bar - first + from), pi, m });
    const end = Math.max(...events.map((e, i) => starts[i] - first + from + e.d));
    from += Math.ceil((end - from) / bar - 0.001) * bar;
  });
  notes.sort((a, b) => a.at - b.at);
  return { notes, bars, length: from };
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image'));
    img.src = src;
  });
}

// Part of a photo (crop: fractions 0-1), at most maxSide pixels, as a JPEG
// data URL.
function cropTo(img, crop, maxSide, quality) {
  const sx = crop.x0 * img.naturalWidth;
  const sy = crop.y0 * img.naturalHeight;
  const sw = (crop.x1 - crop.x0) * img.naturalWidth;
  const sh = (crop.y1 - crop.y0) * img.naturalHeight;
  const scale = Math.min(1, maxSide / Math.max(sw, sh));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(sw * scale);
  canvas.height = Math.round(sh * scale);
  canvas.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', quality);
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
  const [photo, setPhoto] = useState(null); // a photo being framed: { src }
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const fileRef = useRef(null);
  const photoRef = useRef(null);
  const addingTo = useRef(null);
  const photoFor = useRef(null); // the page a photo is being added to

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

  function onPhoto(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) setPhoto({ src: URL.createObjectURL(file) });
  }

  async function read(crop) {
    const src = photo.src;
    setPhoto(null);
    setBusy(true);
    setProblem('');
    try {
      const img = await loadImage(src);
      const big = cropTo(img, crop, 2000, 0.85);
      const thumb = cropTo(img, crop, 360, 0.6);
      URL.revokeObjectURL(src);
      const [page, image] = await Promise.all([scanSheet(big.split(',')[1]), uploadSheetImage(big)]);
      if (!page.events?.length) throw new Error(page.unsure ? 'notmusic' : 'reader');
      const withImage = { ...page, image };
      const base = addingTo.current;
      const data = base
        ? { ...base.data, pages: [...base.data.pages, withImage] }
        : { bpm: page.bpm, composer: page.composer, keySignature: page.keySignature, pages: [withImage] };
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

  // A page whose notes came in without its photo: the whole photo, as
  // taken (its measures are marked on the whole photo).
  async function onPagePhoto(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    const pi = photoFor.current;
    if (!file || !open || pi == null) return;
    setProblem('');
    try {
      const src = URL.createObjectURL(file);
      const img = await loadImage(src);
      const whole = { x0: 0, y0: 0, x1: 1, y1: 1 };
      const big = cropTo(img, whole, 2000, 0.85);
      const thumb = cropTo(img, whole, 360, 0.6);
      URL.revokeObjectURL(src);
      const image = await uploadSheetImage(big);
      if (!image) throw new Error('upload');
      const data = { ...open.data, pages: open.data.pages.map((p, i) => (i === pi ? { ...p, image } : p)) };
      const saved = await saveSheet({ id: open.id, title: open.title, data, thumb: open.thumb || thumb });
      setOpen(saved);
      setPieces((list) => list.map((p) => (p.id === saved.id ? saved : p)));
    } catch {
      setProblem('The photo couldn’t be added. Check the internet and try again.');
    }
  }

  // Reads a saved page's photo again (after the reader got better, e.g. at
  // 8va lines): new notes and measure boxes, same photo.
  async function rereadPage(pi) {
    const page = open?.data.pages[pi];
    if (!page?.image) return;
    setBusy(true);
    setProblem('');
    try {
      const url = await sheetImageUrl(page.image);
      const blob = await (await fetch(url)).blob();
      const src = URL.createObjectURL(blob);
      const img = await loadImage(src);
      const big = cropTo(img, { x0: 0, y0: 0, x1: 1, y1: 1 }, 2000, 0.85);
      URL.revokeObjectURL(src);
      const fresh = await scanSheet(big.split(',')[1]);
      if (!fresh.events?.length) throw new Error('reader');
      const data = { ...open.data, pages: open.data.pages.map((p, i) => (i === pi ? { ...p, ...fresh, image: page.image } : p)) };
      const saved = await saveSheet({ id: open.id, title: open.title, data, thumb: open.thumb });
      setOpen(saved);
      setPieces((list) => list.map((p) => (p.id === saved.id ? saved : p)));
      if (fresh.unsure) setProblem(`Hard to read: ${fresh.unsure}`);
    } catch (err) {
      setProblem(PROBLEMS[err.message] || PROBLEMS.reader);
    } finally {
      setBusy(false);
    }
  }

  const input = (
    <>
      <input ref={fileRef} type="file" accept="image/*" onChange={onPhoto} hidden />
      <input ref={photoRef} type="file" accept="image/*" onChange={onPagePhoto} hidden />
    </>
  );

  if (photo) {
    return (
      <div className="sheets">
        <Cropper
          src={photo.src}
          onCancel={() => {
            URL.revokeObjectURL(photo.src);
            setPhoto(null);
          }}
          onDone={read}
        />
      </div>
    );
  }

  if (busy) {
    return (
      <div className="sheets">
        <div className="sheets-reading">
          <Icon name="notebook" size="56px" />
          <h2 className="screen-title">Reading the music…</h2>
          <p className="screen-sub">This takes about half a minute.</p>
        </div>
      </div>
    );
  }

  if (open) {
    const update = async (fields) => {
      const next = { ...open, ...fields };
      setOpen(next);
      setPieces((list) => list.map((p) => (p.id === next.id ? next : p)));
      await saveSheet({ id: next.id, title: next.title, data: next.data }).catch(() =>
        setProblem('That change couldn’t be saved. Check the internet.'),
      );
    };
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
          onReread={rereadPage}
          onAddPhoto={(pi) => {
            photoFor.current = pi;
            setProblem('');
            photoRef.current?.click();
          }}
          onRename={(title) => update({ title })}
          onChangeData={(data) => update({ data })}
          onDelete={async () => {
            if (!window.confirm(`Delete “${open.title}”?`)) return;
            newSound();
            await deleteSheet(
              open.id,
              (open.data.pages || []).map((p) => p.image).filter((path) => path && !path.startsWith('data:')),
            ).catch(() => null);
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

// Framing the photo: drag the corners (or the frame) around just the
// music, then Read it.
function Cropper({ src, onCancel, onDone }) {
  const [crop, setCrop] = useState({ x0: 0.03, y0: 0.03, x1: 0.97, y1: 0.97 });
  const box = useRef(null);
  const drag = useRef(null);

  function start(e, handle) {
    e.preventDefault();
    e.stopPropagation();
    drag.current = { handle, x: e.clientX, y: e.clientY, crop };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  }
  function move(e) {
    const d = drag.current;
    if (!d || !box.current) return;
    const r = box.current.getBoundingClientRect();
    const dx = (e.clientX - d.x) / r.width;
    const dy = (e.clientY - d.y) / r.height;
    const c = { ...d.crop };
    const min = 0.1;
    const clamp = (v) => Math.min(1, Math.max(0, v));
    if (d.handle === 'frame') {
      const w = c.x1 - c.x0;
      const h = c.y1 - c.y0;
      c.x0 = Math.min(1 - w, Math.max(0, c.x0 + dx));
      c.y0 = Math.min(1 - h, Math.max(0, c.y0 + dy));
      c.x1 = c.x0 + w;
      c.y1 = c.y0 + h;
    } else {
      if (d.handle.includes('l')) c.x0 = Math.min(c.x1 - min, clamp(c.x0 + dx));
      if (d.handle.includes('r')) c.x1 = Math.max(c.x0 + min, clamp(c.x1 + dx));
      if (d.handle.includes('t')) c.y0 = Math.min(c.y1 - min, clamp(c.y0 + dy));
      if (d.handle.includes('b')) c.y1 = Math.max(c.y0 + min, clamp(c.y1 + dy));
    }
    setCrop(c);
  }
  const end = () => {
    drag.current = null;
  };
  const pct = (v) => `${v * 100}%`;

  return (
    <div className="sheet-crop">
      <h2 className="screen-title">Frame the music</h2>
      <p className="screen-sub">Drag the corners around just the music.</p>
      <div className="sheet-crop-box" ref={box} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
        <img src={src} alt="The photo" draggable="false" />
        <div
          className="sheet-crop-frame"
          style={{ left: pct(crop.x0), top: pct(crop.y0), width: pct(crop.x1 - crop.x0), height: pct(crop.y1 - crop.y0) }}
          onPointerDown={(e) => start(e, 'frame')}
        >
          {['tl', 'tr', 'bl', 'br'].map((h) => (
            <span key={h} className={`sheet-crop-handle sheet-crop-${h}`} onPointerDown={(e) => start(e, h)} />
          ))}
        </div>
      </div>
      <div className="sheet-controls">
        <button className="pill-btn-secondary" onClick={onCancel}>
          Cancel
        </button>
        <button className="pill-btn-primary sheet-play" onClick={() => onDone(crop)}>
          Read the music
        </button>
      </div>
    </div>
  );
}

function SheetPlayer({ piece, engine, problem, onBack, onAddPage, onReread, onAddPhoto, onRename, onChangeData, onDelete }) {
  const { notes, bars, length } = useMemo(() => pieceTimeline(piece.data), [piece]);
  const baseBpm = piece.data.bpm || 90;
  // The printed number of the first measure scanned (a piece scanned from
  // its second page starts at 13, say), so the numbers match the paper.
  const first = Math.max(1, Math.round(Number(piece.data.firstMeasure) || 1));
  const [speed, setSpeed] = useState(1);
  const [hands, setHands] = useState('both'); // 'both' | 'R' | 'L'
  const [loop, setLoop] = useState(null); // { from, to }: bar indexes
  const [fixing, setFixing] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState(0); // beats
  const run = useRef(null);
  const settings = useRef({ speed, hands, loop });
  settings.current = { speed, hands, loop };

  // The notes' sounds, ready ahead (for when the recorded piano isn't loaded).
  useEffect(() => {
    const pitches = [...new Set(notes.flatMap((n) => n.midis))];
    pitches.forEach((m) => engine.getToneBuffer(midiFreq(m)));
  }, [notes, engine]);

  useEffect(() => () => stop(), []); // eslint-disable-line react-hooks/exhaustive-deps

  const secPerBeat = () => 60 / (baseBpm * settings.current.speed);
  const barEnd = (i) => (i + 1 < bars.length ? bars[i + 1].at : length);
  const loopBeats = (l) => (l ? [bars[l.from].at, barEnd(l.to)] : null);

  function stop() {
    const r = run.current;
    if (!r) return;
    clearInterval(r.timer);
    cancelAnimationFrame(r.raf);
    run.current = null;
    newSound();
  }

  // when 0: right now.
  function sound(ctx, midi, when, dur, volume) {
    const releaseAt = (when || ctx.currentTime) + Math.max(0.12, dur * 0.95);
    if (engine.playPianoNote(ctx, midi, { when, volume, releaseAt })) return;
    engine.getToneBuffer(midiFreq(midi)).then((buf) => playBuffer(ctx, buf, volume * 0.8, when, { releaseAt }));
  }

  const firstAt = (beat) => {
    const i = notes.findIndex((n) => n.at >= beat - 0.001);
    return i < 0 ? notes.length : i;
  };

  // Timed by the page's own clock (not the audio clock, which an iPhone can
  // leave paused): each note sounds the moment it's due, like the chords
  // elsewhere in PitchPop.
  async function play(from = pos) {
    stop();
    const range = loopBeats(settings.current.loop);
    let start = from >= length - 0.01 ? 0 : from;
    if (range && (start < range[0] || start >= range[1])) start = range[0];
    // A new audio context if the phone left the old one paused (made here,
    // inside the tap, before anything waits).
    freshAudioContext();
    const ctx = engine.ensureAudio();
    await wakeContext(ctx);
    const r = { ctx, t0: performance.now() + 60, startBeat: start, next: firstAt(start) };
    run.current = r;
    const beatNow = () => r.startBeat + (performance.now() - r.t0) / 1000 / secPerBeat();
    r.beatNow = beatNow;
    r.timer = setInterval(() => {
      const span = loopBeats(settings.current.loop);
      let now = beatNow();
      // Looping: at the loop's end, back to its start.
      if (span && now >= span[1]) {
        r.t0 = performance.now() - ((now - span[1]) * secPerBeat() * 1000);
        r.startBeat = span[0];
        r.next = firstAt(span[0]);
        now = beatNow();
      }
      while (r.next < notes.length && notes[r.next].at <= now + 0.001 && !(span && notes[r.next].at >= span[1] - 0.001)) {
        const n = notes[r.next];
        r.next += 1;
        // A note more than a beat late (the phone was busy): skipped.
        if (now - n.at > 1) continue;
        const { hands: h } = settings.current;
        if (h !== 'both' && n.h !== h) continue;
        const dur = Math.min(n.d, span ? span[1] - n.at : n.d) * secPerBeat();
        n.midis.forEach((m) => sound(ctx, m, 0, dur, n.h === 'L' ? 0.55 : 0.7));
      }
    }, 10);
    const tick = () => {
      if (run.current !== r) return;
      const b = beatNow();
      if (b >= length + 0.5) {
        stop();
        setPlaying(false);
        setPos(0);
        return;
      }
      setPos(Math.max(0, b));
      r.raf = requestAnimationFrame(tick);
    };
    r.raf = requestAnimationFrame(tick);
    setPlaying(true);
  }

  function pause() {
    stop();
    setPlaying(false);
  }

  // A new speed, at once and without a break: the music carries on from
  // the beat it's on.
  function changeSpeed(value) {
    const next = Math.round(Math.min(MAX_SPEED, Math.max(MIN_SPEED, value)) * 100) / 100;
    const r = run.current;
    if (r?.beatNow) {
      r.startBeat = r.beatNow();
      r.t0 = performance.now();
    }
    settings.current = { ...settings.current, speed: next };
    setSpeed(next);
  }

  // Carry on at once with a new speed or loop.
  function restartWith(changes) {
    settings.current = { ...settings.current, ...changes };
    if (run.current) play(pos);
  }

  function goToBar(i) {
    const at = bars[i]?.at ?? 0;
    setPos(at);
    if (run.current) play(at);
  }

  let bar = 0;
  bars.forEach((b, i) => {
    if (b.at <= pos + 0.001) bar = i;
  });
  const lit = new Map();
  notes.forEach((n) => {
    if (n.at <= pos + 0.001 && pos < n.at + n.d && (hands === 'both' || n.h === hands)) n.midis.forEach((m) => lit.set(m, n.h));
  });
  const all = notes.flatMap((n) => n.midis);
  const low = all.length ? Math.min(...all) : 60;
  const high = all.length ? Math.max(...all) : 72;
  const current = bars[bar];

  // Fixing a note: change one pitch of one event, saved right away.
  function changeNote(pi, ei, j, midi) {
    const pages = piece.data.pages.map((p, i) => {
      if (i !== pi) return p;
      const events = p.events
        .map((e, k) => {
          if (k !== ei) return e;
          const n = midi == null ? e.n.filter((_, x) => x !== j) : e.n.map((v, x) => (x === j ? midiName(midi) : v));
          return { ...e, n };
        })
        .filter((e) => e.n.length);
      return { ...p, events };
    });
    onChangeData({ ...piece.data, pages });
  }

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
      {current && !piece.data.pages[current.pi]?.image && (
        <button className="pill-btn-secondary pill-btn-full" onClick={() => onAddPhoto(current.pi)}>
          Add the page photo
        </button>
      )}
      {current && (
        <PageView
          page={piece.data.pages[current.pi]}
          bars={bars}
          pi={current.pi}
          current={current.m}
          loop={loop}
          onTapMeasure={(m) => {
            const i = bars.findIndex((b) => b.pi === current.pi && b.m === m);
            if (i >= 0) goToBar(i);
          }}
        />
      )}
      <p className="sheet-where">
        Measure {Math.min(bar, bars.length - 1) + first} of {bars.length + first - 1} · {Math.round(baseBpm * speed)} beats a minute
      </p>
      <input
        className="sheet-seek"
        type="range"
        min={0}
        max={Math.max(0, bars.length - 1)}
        value={bar}
        aria-label="Measure"
        onChange={(e) => goToBar(Number(e.target.value))}
      />
      <ScoreView first={first} notes={notes} bars={bars} bar={bar} barEnd={barEnd} pos={pos} hands={hands} beats={barLength(piece.data.pages[current?.pi ?? 0] || {})} />
      <PianoKeys low={low} high={high} lit={lit} />
      <div className="sheet-controls">
        <button className="pill-btn-secondary" onClick={() => goToBar(loop ? loop.from : 0)} aria-label="Back to the start">
          ⏮︎
        </button>
        <button className="pill-btn-primary sheet-play" onClick={() => (playing ? pause() : play())}>
          {playing ? 'Pause' : '▶︎ Play'}
        </button>
      </div>
      <div className="sheet-speed">
        <div className="sheet-speed-head">
          <span className="sheet-label">Speed</span>
          <b>{Math.round(speed * 100)}%</b>
        </div>
        <div className="metronome-row">
          <button className="practice-step" onClick={() => changeSpeed(speed - 0.05)} disabled={speed <= MIN_SPEED + 0.001} aria-label="Slower">
            −
          </button>
          <input
            className="metronome-slider sheet-speed-slider"
            type="range"
            min={MIN_SPEED * 100}
            max={MAX_SPEED * 100}
            step="5"
            value={Math.round(speed * 100)}
            onChange={(e) => changeSpeed(Number(e.target.value) / 100)}
            aria-label="Speed"
          />
          <button className="practice-step" onClick={() => changeSpeed(speed + 0.05)} disabled={speed >= MAX_SPEED - 0.001} aria-label="Faster">
            +
          </button>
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
      <div className="sheet-row">
        <span className="sheet-label">Loop</span>
        {loop ? (
          <div className="sheet-loop">
            <span>Measures</span>
            <Stepper
              value={loop.from + first}
              min={first}
              max={bars.length + first - 1}
              onChange={(v) => {
                // Moving the start moves the end with it (the same number
                // of measures), so a later passage is one tap away.
                const from = v - first;
                const to = Math.min(bars.length - 1, loop.to + (from - loop.from));
                const next = { from, to: Math.max(from, to) };
                setLoop(next);
                restartWith({ loop: next });
              }}
            />
            <span>to</span>
            <Stepper
              value={loop.to + first}
              min={loop.from + first}
              max={bars.length + first - 1}
              onChange={(v) => {
                const next = { ...loop, to: v - first };
                setLoop(next);
                restartWith({ loop: next });
              }}
            />
            <button
              className="sheet-loop-off"
              onClick={() => {
                setLoop(null);
                restartWith({ loop: null });
              }}
            >
              Off
            </button>
          </div>
        ) : (
          <button
            className="sheet-choice"
            onClick={() => {
              const next = { from: bar, to: Math.min(bars.length - 1, bar + 1) };
              setLoop(next);
              restartWith({ loop: next });
            }}
          >
            Loop measures {bar + first}–{Math.min(bars.length - 1, bar + 1) + first}
          </button>
        )}
      </div>
      {fixing ? (
        <NoteFixer
          bar={current}
          notes={notes.filter((n) => current && n.pi === current.pi && n.at >= current.at - 0.001 && n.at < barEnd(bar) - 0.001)}
          piece={piece}
          onPlay={(midi) => {
            const ctx = engine.ensureAudio();
            wakeContext(ctx).then(() => sound(ctx, midi, 0, 0.8, 0.8));
          }}
          onChange={changeNote}
          onClose={() => setFixing(false)}
        />
      ) : null}
      <div className="sheet-more">
        <button className="pill-btn-secondary" onClick={onAddPage}>
          + Add the next page
        </button>
        {current && piece.data.pages[current.pi]?.image && (
          <button
            className="pill-btn-secondary"
            onClick={() => {
              if (!window.confirm('Read this page’s photo again? Its notes are replaced, including any you fixed.')) return;
              pause();
              onReread(current.pi);
            }}
          >
            Read this page again
          </button>
        )}
        {!fixing && (
          <button
            className="pill-btn-secondary"
            onClick={() => {
              pause();
              setFixing(true);
            }}
          >
            Fix notes
          </button>
        )}
      </div>
      <button className="sheet-delete" onClick={onDelete}>
        Delete this piece
      </button>
    </div>
  );
}

function Stepper({ value, min, max, onChange }) {
  return (
    <span className="sheet-stepper">
      <button onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min} aria-label="One less">
        −
      </button>
      <b>{value}</b>
      <button onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} aria-label="One more">
        +
      </button>
    </span>
  );
}

// The scanned page, the measure being played lit up (and a loop's measures
// tinted). Tapping a measure starts from there.
function PageView({ page, bars, pi, current, loop, onTapMeasure }) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    let alive = true;
    setUrl(null);
    // A page photo saved with the piece itself (data:...), or kept in storage.
    if (page?.image?.startsWith('data:')) setUrl(page.image);
    else if (page?.image) sheetImageUrl(page.image).then((u) => alive && setUrl(u));
    return () => {
      alive = false;
    };
  }, [page?.image]);
  if (!page?.image) return null;
  const boxes = page.measures || [];
  const inLoop = (m) => {
    if (!loop) return false;
    const i = bars.findIndex((b) => b.pi === pi && b.m === m);
    return i >= loop.from && i <= loop.to;
  };
  function tap(e) {
    const r = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    const hit = boxes.find((b) => x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1);
    if (hit) onTapMeasure(hit.m);
  }
  const box = boxes.find((b) => b.m === current);
  return (
    <div className="sheet-page" onClick={tap}>
      {url ? <img src={url} alt="The page" draggable="false" /> : <div className="sheet-page-loading">Loading the page…</div>}
      {url &&
        boxes.filter((b) => inLoop(b.m)).map((b) => (
          <span key={`l${b.m}`} className="sheet-page-loop" style={{ left: `${b.x0 * 100}%`, top: `${b.y0 * 100}%`, width: `${(b.x1 - b.x0) * 100}%`, height: `${(b.y1 - b.y0) * 100}%` }} />
        ))}
      {url && box && (
        <span className="sheet-page-now" style={{ left: `${box.x0 * 100}%`, top: `${box.y0 * 100}%`, width: `${(box.x1 - box.x0) * 100}%`, height: `${(box.y1 - box.y0) * 100}%` }} />
      )}
    </div>
  );
}

// The notes of the measure on screen, by hand. Tap one, then move it up or
// down (a half step or an octave), hear it, or remove it.
function NoteFixer({ bar, notes, onPlay, onChange, onClose }) {
  const [picked, setPicked] = useState(null); // { pi, ei, j, midi }
  useEffect(() => setPicked(null), [bar?.at]);
  if (!bar) return null;
  const move = (by) => {
    const midi = Math.min(108, Math.max(21, picked.midi + by));
    onChange(picked.pi, picked.ei, picked.j, midi);
    setPicked({ ...picked, midi });
    onPlay(midi);
  };
  return (
    <div className="sheet-fix">
      <div className="sheet-fix-head">
        <b>Fix measure {bar.m}</b>
        <button className="sheet-loop-off" onClick={onClose}>
          Done
        </button>
      </div>
      <p className="sheet-fix-tip">Use the measure slider to pick a measure, then tap a note that sounds wrong.</p>
      {['R', 'L'].map((h) => {
        const mine = notes.filter((n) => n.h === h);
        if (!mine.length) return null;
        return (
          <div key={h} className="sheet-fix-hand">
            <span className="sheet-label">{h === 'R' ? 'Right' : 'Left'}</span>
            <div className="sheet-fix-notes">
              {mine.map((n) =>
                n.midis.map((midi, j) => {
                  const on = picked && picked.pi === n.pi && picked.ei === n.ei && picked.j === j;
                  return (
                    <button
                      key={`${n.ei}-${j}`}
                      className={`sheet-fix-note${on ? ' sheet-fix-note-on' : ''}`}
                      onClick={() => {
                        setPicked({ pi: n.pi, ei: n.ei, j, midi });
                        onPlay(midi);
                      }}
                    >
                      {showName(midiName(midi))}
                    </button>
                  );
                }),
              )}
            </div>
          </div>
        );
      })}
      {picked && (
        <div className="sheet-fix-tools">
          <button onClick={() => move(-12)}>Octave down</button>
          <button onClick={() => move(-1)}>Half step down</button>
          <button onClick={() => move(1)}>Half step up</button>
          <button onClick={() => move(12)}>Octave up</button>
          <button
            className="sheet-fix-remove"
            onClick={() => {
              onChange(picked.pi, picked.ei, picked.j, null);
              setPicked(null);
            }}
          >
            Remove
          </button>
        </div>
      )}
    </div>
  );
}

// The music on a staff: this measure and the next, right hand on the
// upper staff and left hand on the lower one (in treble clef when its
// notes are all from middle C up, as on the page). The notes sounding now
// are colored like their keys (blue right, orange left) with their letter;
// a line follows the beat.
const LETTER_STEP = { C: 0, D: 1, E: 2, F: 3, G: 4, A: 5, B: 6 };
const stepOf = (name) => LETTER_STEP[name[0]] + 7 * Number(name.slice(-1));
const E4 = stepOf('E4');
const G2 = stepOf('G2');
function ScoreView({ first = 1, notes, bars, bar, barEnd, pos, hands, beats }) {
  if (!bars.length) return null;
  const W = 360;
  const half = 4;
  const staves = { R: 84, L: 164 }; // bottom line of each staff
  const shown = [bar, bar + 1].filter((i) => i < bars.length);
  const mw = (W - 16) / 2;
  const colorOf = (h) => (h === 'L' ? '#ff922b' : '#4c6ef5');
  const parts = [];
  shown.forEach((bi, k) => {
    const x0 = 8 + k * mw;
    const start = bars[bi].at;
    const end = barEnd(bi);
    const inner0 = x0 + 14;
    const innerW = mw - 24;
    const xAt = (beat) => inner0 + ((beat - start) / Math.max(beats, end - start)) * innerW;
    const mine = notes.filter((n) => n.at >= start - 0.001 && n.at < end - 0.001);
    const lowTreble = mine.filter((n) => n.h === 'L').every((n) => n.midis.every((m) => m >= 60));
    const bottomStep = { R: E4, L: lowTreble ? E4 : G2 };
    // Barlines and the measure number.
    parts.push(<line key={`bl${bi}`} x1={x0 + mw} y1={staves.R - 32} x2={x0 + mw} y2={staves.L} stroke="#1d2140" strokeWidth="1" />);
    parts.push(
      <text key={`mn${bi}`} x={x0 + 4} y={12} fontSize="9" fill="#8a94a8">
        {bi + first}
      </text>,
    );
    parts.push(
      <text key={`cl${bi}`} x={x0 + 3} y={staves.L - 36} fontSize="7" fill="#8a94a8">
        {lowTreble ? 'treble' : 'bass'}
      </text>,
    );
    mine.forEach((n, ni) => {
      const x = xAt(n.at);
      const now = n.at <= pos + 0.001 && pos < n.at + n.d && (hands === 'both' || n.h === hands);
      const past = n.at + n.d <= pos;
      const fill = now ? colorOf(n.h) : past ? '#9aa3b5' : '#1d2140';
      const bottomY = staves[n.h];
      const ys = n.names.map((name) => bottomY - (stepOf(name) - bottomStep[n.h]) * half);
      n.names.forEach((name, j) => {
        const step = stepOf(name) - bottomStep[n.h];
        const y = ys[j];
        // Ledger lines below or above the staff.
        for (let l = -2; l >= step; l -= 2) parts.push(<line key={`lb${bi}-${ni}-${j}-${l}`} x1={x - 7} x2={x + 7} y1={bottomY - l * half} y2={bottomY - l * half} stroke="#1d2140" strokeWidth="1" />);
        for (let l = 10; l <= step; l += 2) parts.push(<line key={`la${bi}-${ni}-${j}-${l}`} x1={x - 7} x2={x + 7} y1={bottomY - l * half} y2={bottomY - l * half} stroke="#1d2140" strokeWidth="1" />);
        const acc = name.slice(1, -1);
        if (acc) parts.push(<text key={`ac${bi}-${ni}-${j}`} x={x - 12} y={y + 3} fontSize="10" fill={fill}>{acc.replace(/#/g, '♯').replace(/b/g, '♭')}</text>);
        parts.push(
          <ellipse
            key={`nh${bi}-${ni}-${j}`}
            cx={x}
            cy={y}
            rx="4.6"
            ry="3.4"
            transform={`rotate(-20 ${x} ${y})`}
            fill={n.d >= 2 ? '#fff' : fill}
            stroke={fill}
            strokeWidth="1.4"
          />,
        );
        if (now) parts.push(<text key={`nm${bi}-${ni}-${j}`} x={x + 7} y={y - 4} fontSize="8.5" fontWeight="700" fill={fill}>{name.slice(0, -1).replace('#', '♯').replace(/b/, '♭')}</text>);
      });
      // One stem per note or chord: up for the right hand, down for the left.
      const top = Math.min(...ys);
      const low = Math.max(...ys);
      if (n.d < 4) {
        parts.push(
          n.h === 'R' ? (
            <line key={`st${bi}-${ni}`} x1={x + 4.3} x2={x + 4.3} y1={low} y2={top - 22} stroke={fill} strokeWidth="1.1" />
          ) : (
            <line key={`st${bi}-${ni}`} x1={x - 4.3} x2={x - 4.3} y1={top} y2={low + 22} stroke={fill} strokeWidth="1.1" />
          ),
        );
      }
    });
    // The beat line.
    if (pos >= start && pos < end) parts.push(<line key="now" x1={xAt(pos)} x2={xAt(pos)} y1={14} y2={staves.L + 30} stroke="#fab005" strokeWidth="2" opacity="0.7" />);
  });
  const lines = [];
  ['R', 'L'].forEach((h) => {
    for (let l = 0; l < 5; l++) lines.push(<line key={`${h}${l}`} x1="8" x2={W - 8} y1={staves[h] - l * 8} y2={staves[h] - l * 8} stroke="#1d2140" strokeWidth="0.8" />);
  });
  return (
    <svg className="sheet-score" viewBox={`0 0 ${W} 206`} role="img" aria-label="The notes on the staff">
      <line x1="8" x2="8" y1={staves.R - 32} y2={staves.L} stroke="#1d2140" strokeWidth="1.4" />
      {lines}
      {parts}
    </svg>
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
