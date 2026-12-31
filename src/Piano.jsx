import { keyText } from './noteNames.js';
import { useEffect, useMemo, useRef, useState } from 'react';
import { keepPortrait, lockLandscape } from './orientation.js';

// A playable two-octave keyboard (plus the top C), full screen and
// sideways: the app turns itself to landscape, and where it can't (the
// website, or before the turn finishes) the keyboard is drawn turned on
// its side, so nobody has to turn the phone. Several fingers can play at once, and the
// octave buttons slide the keyboard up or down.
const WHITE_LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
// White keys (by index within an octave) that have a black key to their right.
const HAS_SHARP = new Set(['C', 'D', 'F', 'G', 'A']);
const MIN_OCTAVE = 1;
const MAX_OCTAVE = 5;
const LABELS_KEY = 'pitchpop-piano-labels-v1';
const SPARKLES_KEY = 'pitchpop-piano-sparkles-v1';

// Sparkles: every key press sends up a little burst in that note's color
// (C red, D orange... B purple): a soft glowing ring, twinkling stars,
// tiny hearts and dots that float up and fade, and now and then a music
// note. Made for the littlest players; "Sparkles" in the toolbar turns
// them off.
const NOTE_COLOR = { C: '#ff6b6b', D: '#ffa94d', E: '#ffd43b', F: '#51cf66', G: '#3bc9db', A: '#4dabf7', B: '#b197fc' };
const SHAPES = {
  star: 'M12 1.5c.7 5.6 4.9 9.8 10.5 10.5-5.6.7-9.8 4.9-10.5 10.5C11.3 16.9 7.1 12.7 1.5 12 7.1 11.3 11.3 7.1 12 1.5z',
  heart: 'M12 21C5 16.3 2 12.6 2 8.8 2 6 4.2 4 6.8 4c2 0 3.6 1.1 5.2 3 1.6-1.9 3.2-3 5.2-3C19.8 4 22 6 22 8.8c0 3.8-3 7.5-10 12.2z',
  dot: 'M12 6a6 6 0 1 1 0 12 6 6 0 0 1 0-12z',
  note: 'M15 3v11.2a3.6 3.6 0 1 1-2-3.2V3h6v3.4h-4z',
};
let burstId = 0;
function makeBurst(x, y, letter) {
  const count = 7;
  const parts = Array.from({ length: count }, (_, i) => {
    const angle = -Math.PI / 2 + ((i / (count - 1)) - 0.5) * Math.PI * 1.15 + (Math.random() - 0.5) * 0.35;
    const dist = 40 + Math.random() * 36;
    const shape = i === 3 && Math.random() < 0.5 ? 'note' : ['star', 'heart', 'star', 'dot'][i % 4];
    return {
      shape,
      dx: Math.cos(angle) * dist,
      dy: Math.sin(angle) * dist - 18,
      rot: (Math.random() - 0.5) * 90,
      size: shape === 'dot' ? 10 : 18 + Math.random() * 10,
      delay: Math.random() * 60,
      white: i % 3 === 2,
    };
  });
  return { id: ++burstId, x, y, color: NOTE_COLOR[letter[0]] || '#ffd43b', parts };
}

function buildKeys(startOctave) {
  const whites = [];
  const blacks = [];
  for (let o = startOctave; o < startOctave + 2; o++) {
    WHITE_LETTERS.forEach((letter) => {
      const whiteIndex = whites.length;
      whites.push({ note: letter, octave: o, id: `${letter}${o}` });
      if (HAS_SHARP.has(letter)) blacks.push({ note: `${letter}#`, octave: o, id: `${letter}#${o}`, afterWhite: whiteIndex });
    });
  }
  whites.push({ note: 'C', octave: startOctave + 2, id: `C${startOctave + 2}` });
  return { whites, blacks };
}

function useIsLandscape() {
  const query = '(orientation: landscape)';
  const [landscape, setLandscape] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mql = window.matchMedia(query);
    const update = () => setLandscape(mql.matches);
    mql.addEventListener('change', update);
    return () => mql.removeEventListener('change', update);
  }, []);
  return landscape;
}

function loadSparkles() {
  try {
    return localStorage.getItem(SPARKLES_KEY) !== '0';
  } catch {
    return true;
  }
}

function loadShowLabels() {
  try {
    return localStorage.getItem(LABELS_KEY) !== '0';
  } catch {
    return true;
  }
}

export default function Piano({ engine, onClose }) {
  const landscape = useIsLandscape();
  const [startOctave, setStartOctave] = useState(3);
  const [pressed, setPressed] = useState(() => new Set());
  const [showLabels, setShowLabels] = useState(loadShowLabels);
  const [sparkles, setSparkles] = useState(loadSparkles);
  const [bursts, setBursts] = useState([]);
  const keysRef = useRef(null);
  const { whites, blacks } = useMemo(() => buildKeys(startOctave), [startOctave]);

  // The rest of PitchPop stays portrait; this screen is landscape.
  useEffect(() => {
    lockLandscape();
    return keepPortrait;
  }, []);

  // Render every visible key's sound ahead of time so the first press of
  // each key plays instantly.
  useEffect(() => {
    [...whites, ...blacks].forEach((k) => engine.getPitchBuffer(k.note, k.octave));
  }, [whites, blacks, engine]);

  // A burst where the finger touched (in the keyboard's own sideways-or-not
  // frame), or at the key's middle when that can't be worked out.
  function sparkle(key, e) {
    if (!sparkles) return;
    const box = keysRef.current;
    if (!box) return;
    let x = 50;
    let y = 45;
    const target = e.currentTarget;
    const kx = target.offsetLeft + target.offsetWidth / 2;
    if (landscape) {
      const rect = target.getBoundingClientRect();
      y = ((e.clientY - rect.top) / rect.height) * target.offsetHeight + target.offsetTop;
    } else {
      y = target.offsetTop + target.offsetHeight * 0.45;
    }
    x = kx;
    const b = makeBurst(x, y, key.note);
    setBursts((list) => [...list.slice(-10), b]);
    setTimeout(() => setBursts((list) => list.filter((one) => one.id !== b.id)), 1100);
  }

  function toggleSparkles() {
    setSparkles((on) => {
      try {
        localStorage.setItem(SPARKLES_KEY, on ? '0' : '1');
      } catch {
        /* ignore */
      }
      return !on;
    });
  }

  function press(key) {
    engine.playPitch(key.note, key.octave);
    setPressed((prev) => new Set(prev).add(key.id));
  }

  function release(key) {
    setPressed((prev) => {
      if (!prev.has(key.id)) return prev;
      const next = new Set(prev);
      next.delete(key.id);
      return next;
    });
  }

  function toggleLabels() {
    setShowLabels((on) => {
      try {
        localStorage.setItem(LABELS_KEY, on ? '0' : '1');
      } catch {
        /* ignore */
      }
      return !on;
    });
  }

  const keyHandlers = (key) => ({
    onPointerDown: (e) => {
      e.preventDefault();
      press(key);
      sparkle(key, e);
    },
    onPointerUp: () => release(key),
    onPointerCancel: () => release(key),
    onPointerLeave: () => release(key),
    onContextMenu: (e) => e.preventDefault(),
  });

  const whiteWidth = 100 / whites.length;

  return (
    <div className={`piano-screen${landscape ? '' : ' piano-turned'}`}>
      <div className="piano-toolbar">
        <button className="piano-done" onClick={onClose}>
          ← Done
        </button>
        <div className="piano-octave">
          <button
            className="piano-tool-btn"
            onClick={() => setStartOctave((o) => Math.max(MIN_OCTAVE, o - 1))}
            disabled={startOctave <= MIN_OCTAVE}
            aria-label="Lower octave"
          >
            {'◀\uFE0E'}
          </button>
          <span className="piano-range">
            C{startOctave} – C{startOctave + 2}
          </span>
          <button
            className="piano-tool-btn"
            onClick={() => setStartOctave((o) => Math.min(MAX_OCTAVE, o + 1))}
            disabled={startOctave >= MAX_OCTAVE}
            aria-label="Higher octave"
          >
            {'▶\uFE0E'}
          </button>
        </div>
        <button className="piano-tool-btn piano-labels-btn" onClick={toggleSparkles} aria-pressed={sparkles}>
          {sparkles ? 'Sparkles on' : 'Sparkles off'}
        </button>
        <button className="piano-tool-btn piano-labels-btn" onClick={toggleLabels} aria-pressed={showLabels}>
          {showLabels ? 'Hide names' : 'Show names'}
        </button>
      </div>

      <div className="piano-keys" role="group" aria-label="Piano keyboard" ref={keysRef}>
        {whites.map((key) => (
          <button
            key={key.id}
            className={`piano-white${pressed.has(key.id) ? ' piano-key-down' : ''}`}
            aria-label={`${key.note}${key.octave}`}
            {...keyHandlers(key)}
          >
            {showLabels && (
              <span className="piano-label">
                {keyText(key.note)}
                {key.note === 'C' && <sub>{key.octave}</sub>}
              </span>
            )}
          </button>
        ))}
        {blacks.map((key) => (
          <button
            key={key.id}
            className={`piano-black${pressed.has(key.id) ? ' piano-key-down' : ''}`}
            style={{ left: `${(key.afterWhite + 1) * whiteWidth}%`, width: `${whiteWidth * 0.6}%` }}
            aria-label={`${key.note[0]} sharp ${key.octave}`}
            {...keyHandlers(key)}
          />
        ))}
        <div className="spk-layer" aria-hidden="true">
          {bursts.map((b) => (
            <span key={b.id} className="spk-burst" style={{ left: b.x, top: b.y, '--c': b.color }}>
              <span className="spk-glow" />
              <span className="spk-ring" />
              {b.parts.map((p, i) => (
                <svg
                  key={i}
                  className="spk-part"
                  viewBox="0 0 24 24"
                  style={{
                    width: p.size,
                    height: p.size,
                    '--dx': `${p.dx}px`,
                    '--dy': `${p.dy}px`,
                    '--rot': `${p.rot}deg`,
                    animationDelay: `${p.delay}ms`,
                  }}
                >
                  <path d={SHAPES[p.shape]} fill={p.white ? '#fff' : 'var(--c)'} />
                </svg>
              ))}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
