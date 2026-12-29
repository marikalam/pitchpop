import { useEffect, useRef, useState } from 'react';
import { later, newSound } from './soundBus.js';
import { buildCadence, buildScale, FORMS, MAJOR_KEYS, MINOR_KEYS, midiFreq, prettyName } from './scales.js';

// Scales: every major and minor scale with its notes on a keyboard and the
// standard fingering for each hand, and a button to hear it up and down;
// below it, the key's 5- or 3-chord cadence with fingering. While either
// plays, the keys, notes and fingers sounding light up, like Hanon's.
// The choice is remembered on this device.
const KEY = 'pitchpop-scales-v1';
const CHORD_GAP_MS = 1100;
const MINOR_FORMS = [
  { id: 'harmonic', label: 'Harmonic' },
  { id: 'natural', label: 'Natural' },
  { id: 'melodic', label: 'Melodic' },
];

function loadChoice() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved && typeof saved.index === 'number') return saved;
  } catch {
    /* ignore */
  }
  return { mode: 'major', index: 0, form: 'harmonic' };
}

const WHITE_PCS = [0, 2, 4, 5, 7, 9, 11];
const BLACK_AFTER = { 0: 1, 2: 3, 5: 6, 7: 8, 9: 10 }; // white pc -> black pc to its right

// Two octaves from middle C (C4-B5), the scale's keys lit, with the right
// hand's finger above each key and the left hand's below (a black key's
// finger one row further out, so it never covers its white neighbor's).
// `active` (a MIDI note, or a list for a chord) lights the keys being
// played right now.
// When a note is below middle C (a low key's cadence puts the V chord's
// leading note just under the tonic, like the B under C), the keyboard
// starts on that note's white key - one extra key, not a whole octave, so
// the keys stay big; `range` ([lowest, highest] MIDI notes) keeps it the
// same for every chord of a cadence.
export function keyboardStart(lowest) {
  if (lowest >= 60) return 60;
  return WHITE_PCS.includes(((lowest % 12) + 12) % 12) ? lowest : lowest - 1;
}

export function Keyboard({ notes, rh = [], lh = [], active, range }) {
  const now = new Set([].concat(active ?? []));
  const W = 24;
  const H = 92;
  const midis = notes.map((n) => n.midi);
  const [low, high] = range ?? [Math.min(...midis), Math.max(...midis)];
  const start = keyboardStart(low);
  // Up to the end of the octave holding the highest note: two octaves from
  // middle C at least.
  const end = 60 + Math.max(2, Math.ceil((high + 1 - 60) / 12)) * 12;
  const whites = [];
  for (let m = start; m < end; m++) if (WHITE_PCS.includes(m % 12)) whites.push(m);
  const lit = new Map(notes.map((n, i) => [n.midi, i]));
  const x0 = (midi) => whites.indexOf(midi) * W;
  const blackX = (midi) => {
    const white = whites.indexOf(midi - 1);
    return (white + 1) * W - 7;
  };
  const isBlack = (midi) => !WHITE_PCS.includes(((midi % 12) + 12) % 12);
  const centerX = (midi) => (isBlack(midi) ? blackX(midi) + 7 : x0(midi) + W / 2);
  const width = whites.length * W;
  return (
    <svg viewBox={rh.length || lh.length ? `0 -46 ${width} ${H + 92}` : `0 -2 ${width} ${H + 4}`} className="scale-keys" role="img" aria-label="The scale on a keyboard">
      {whites.map((m) => (
        <rect
          key={m}
          x={x0(m) + 0.5}
          y="0"
          width={W - 1}
          height={H}
          rx="3"
          className={`scale-key-white${lit.has(m) ? ' scale-key-lit' : ''}${now.has(m) ? ' scale-key-now' : ''}`}
        />
      ))}
      {whites.map((m) => {
        const pc = m % 12;
        if (!(pc in BLACK_AFTER) || m === whites[whites.length - 1]) return null;
        const b = m + 1;
        return (
          <rect
            key={b}
            x={blackX(b)}
            y="0"
            width="14"
            height={H * 0.6}
            rx="2"
            className={`scale-key-black${lit.has(b) ? ' scale-key-lit-black' : ''}${now.has(b) ? ' scale-key-now' : ''}`}
          />
        );
      })}
      {notes.map((n, i) => {
        const out = isBlack(n.midi) ? 21 : 0;
        return (
          <g key={`f${i}`}>
            {rh[i] && (
              <>
                <circle cx={centerX(n.midi)} cy={-13 - out} r="9" className="scale-finger-rh" />
                <text x={centerX(n.midi)} y={-9 - out} className="scale-finger-text">
                  {rh[i]}
                </text>
              </>
            )}
            {lh[i] && (
              <>
                <circle cx={centerX(n.midi)} cy={H + 13 + out} r="9" className="scale-finger-lh" />
                <text x={centerX(n.midi)} y={H + 17 + out} className="scale-finger-text">
                  {lh[i]}
                </text>
              </>
            )}
          </g>
        );
      })}
    </svg>
  );
}

// The same key note in the other list (B♭ major → B♭ minor), else the first.
function sameKeyIndex(key, mode) {
  const list = mode === 'major' ? MAJOR_KEYS : MINOR_KEYS;
  const names = (k) => [prettyName(k.tonic), k.also].filter(Boolean);
  const i = list.findIndex((k) => names(k).some((n) => names(key).includes(n)));
  return Math.max(i, 0);
}

export default function Scales({ engine }) {
  const [choice, setChoice] = useState(loadChoice);
  // What's playing: false, 'scale' or 'cadence'.
  const [playing, setPlaying] = useState(false);
  // What's sounding right now: for the scale { midi, col } (col = its
  // column in the table, the same going down), for the cadence { chord }.
  const [active, setActive] = useState(null);
  // Counts plays, so a finished or stopped one doesn't reset a newer one.
  const run = useRef(0);
  const stop = () => {
    run.current++;
    setPlaying(false);
    setActive(null);
    newSound();
  };
  // Leaving the page stops the scale.
  useEffect(() => () => newSound(), []);
  const update = (changes) => {
    if (playing) stop();
    const next = { ...choice, ...changes };
    setChoice(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* ignore */
    }
  };

  const keys = choice.mode === 'major' ? MAJOR_KEYS : MINOR_KEYS;
  const key = keys[Math.min(choice.index, keys.length - 1)];
  const form = choice.mode === 'major' ? 'major' : choice.form;
  const notes = buildScale(key.tonic, FORMS[form]);
  // Going up or going down (the buttons over the keyboard): going down
  // starts at the top, with the fingers in reverse, and melodic minor
  // comes back down as the natural minor.
  const dir = choice.dir === 'down' ? 'down' : 'up';
  const downNotes = buildScale(key.tonic, FORMS[form === 'melodic' ? 'natural' : form]).reverse();
  const shown = dir === 'down' ? downNotes : notes;
  const shownRh = dir === 'down' ? key.rh.split('').reverse() : key.rh.split('');
  const shownLh = dir === 'down' ? key.lh.split('').reverse() : key.lh.split('');
  const title = `${prettyName(key.tonic)} ${choice.mode === 'major' ? 'major' : `${choice.form} minor`}`;

  const chordCount = choice.chords === 3 ? 3 : 5;
  const cadence = buildCadence(key.tonic, choice.mode === 'minor', chordCount);
  // One keyboard for the whole cadence, low enough for its lowest note.
  const cadenceMidis = cadence.flatMap((c) => c.notes.map((n) => n.midi));
  const cadenceRange = [Math.min(...cadenceMidis), Math.max(...cadenceMidis)];
  // Each chord with the left hand an octave below the right.
  const cadenceFreqs = cadence.map((c) =>
    [...c.notes.map((n) => n.midi - 12), ...c.notes.map((n) => n.midi)].map(midiFreq),
  );

  // Get this key's notes ready ahead of time so Play starts right away.
  const noteKey = [...notes.map((n) => n.midi), ...cadenceFreqs.flat().map((f) => f.toFixed(2))].join(',');
  useEffect(() => {
    notes.forEach((n) => engine.getToneBuffer(midiFreq(n.midi)));
    cadenceFreqs.flat().forEach((f) => engine.getToneBuffer(f));
    // noteKey stands for both lists.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine, noteKey]);

  // Plays the scale (up and down) or the cadence; tapping either button
  // while something plays stops it.
  // `goDir` (from the Going up / Going down buttons) plays that way
  // straight away, even if something is playing.
  async function play(what, goDir = null) {
    if (playing) {
      const was = playing;
      stop();
      if (was === what && !goDir) return;
    }
    const way = goDir || dir;
    newSound();
    const id = ++run.current;
    setPlaying(what);
    const done = () => {
      if (run.current === id) {
        setPlaying(false);
        setActive(null);
      }
    };
    let length;
    let start;
    // When each step sounds (ms) and what it lights up.
    let steps;
    if (what === 'scale') {
      // The way chosen: up from the bottom, or down from the top.
      const list = way === 'down' ? downNotes : notes;
      const freqs = list.map((n) => midiFreq(n.midi));
      length = freqs.length * 300;
      start = () => engine.playMelody(freqs);
      steps = list.map((n, i) => [i * 300, { midi: n.midi, col: i }]);
    } else {
      length = cadenceFreqs.length * CHORD_GAP_MS;
      start = () => engine.playChords(cadenceFreqs, CHORD_GAP_MS);
      steps = cadence.map((_, i) => [i * CHORD_GAP_MS, { chord: i }]);
    }
    // A safety net in case the notes never get going.
    setTimeout(done, length + 8000);
    try {
      await start();
    } catch {
      return done();
    }
    if (run.current !== id) return;
    steps.forEach(([at, a]) => later(() => setActive(a), at + 60));
    // Back to Play once it has finished (plus the last notes' ring).
    setTimeout(done, length + 1200);
  }

  return (
    <div className="scales">
      <div className="practice-tabs scales-modes" role="tablist" aria-label="Major or minor">
        {['major', 'minor'].map((m) => (
          <button
            key={m}
            role="tab"
            aria-selected={choice.mode === m}
            className={`practice-tab${choice.mode === m ? ' practice-tab-active' : ''}`}
            onClick={() => update({ mode: m, index: sameKeyIndex(key, m) })}
          >
            <span className="practice-tab-label">{m === 'major' ? 'Major' : 'Minor'}</span>
          </button>
        ))}
      </div>

      <div className="scales-keys-grid" role="listbox" aria-label="Key">
        {keys.map((k, i) => (
          <button
            key={k.tonic}
            role="option"
            aria-selected={i === choice.index}
            className={`scales-key-chip${i === choice.index ? ' scales-key-chip-active' : ''}`}
            onClick={() => update({ index: i })}
          >
            {prettyName(k.tonic)}
            {choice.mode === 'minor' && <span className="scales-key-m">m</span>}
            {k.also && (
              <span className="scales-key-also">
                {k.also}
                {choice.mode === 'minor' && 'm'}
              </span>
            )}
          </button>
        ))}
      </div>

      {choice.mode === 'minor' && (
        <div className="scales-forms" role="radiogroup" aria-label="Kind of minor scale">
          {MINOR_FORMS.map((f) => (
            <button
              key={f.id}
              role="radio"
              aria-checked={choice.form === f.id}
              className={`scales-form${choice.form === f.id ? ' scales-form-active' : ''}`}
              onClick={() => update({ form: f.id })}
            >
              {f.label}
            </button>
          ))}
        </div>
      )}

      <section className="practice-card scales-card" aria-label={title}>
        <div className="scales-title-row">
          <h3 className="scales-title">
            {title}
            {key.also && <span className="scales-also"> (same keys as {key.also})</span>}
          </h3>
          <button className="pill-btn-primary scales-play" onClick={() => play('scale')}>
            {playing === 'scale' ? '■ Stop' : '▶\uFE0E Play'}
          </button>
        </div>
        <div className="practice-tabs hanon-parts scales-dirs" role="tablist" aria-label="Going up or going down">
          {[
            { id: 'up', label: '↑ Going up' },
            { id: 'down', label: '↓ Going down' },
          ].map((d) => (
            <button
              key={d.id}
              role="tab"
              aria-selected={dir === d.id}
              className={`practice-tab${dir === d.id ? ' practice-tab-active' : ''}`}
              onClick={() => {
                update({ dir: d.id });
                play('scale', d.id);
              }}
            >
              <span className="practice-tab-label">{d.label}</span>
            </button>
          ))}
        </div>
        <Keyboard notes={shown} rh={shownRh} lh={shownLh} active={playing === 'scale' ? active?.midi : undefined} />
        <table className="scales-table">
          <tbody>
            <tr>
              <th scope="row">Notes</th>
              {shown.map((n, i) => (
                <td key={i} className={playing === 'scale' && active?.col === i ? 'hanon-now' : undefined}>
                  {n.name}
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row" className="scales-rh">
                Right hand
              </th>
              {shownRh.map((f, i) => (
                <td key={i} className={playing === 'scale' && active?.col === i ? 'hanon-now' : undefined}>
                  {f}
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row" className="scales-lh">
                Left hand
              </th>
              {shownLh.map((f, i) => (
                <td key={i} className={playing === 'scale' && active?.col === i ? 'hanon-now' : undefined}>
                  {f}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
        <p className="scales-note">
          {form === 'melodic'
            ? dir === 'down'
              ? 'Going down, melodic minor uses the natural minor notes. '
              : 'Going up, the 6th and 7th notes are raised. '
            : ''}
          {dir === 'down' ? 'From the top down: the same fingers as going up, in reverse. ' : ''}1 = thumb.
        </p>
      </section>

      <section className="practice-card scales-card" aria-label={`${prettyName(key.tonic)} ${choice.mode} cadence`}>
        <div className="scales-title-row">
          <h3 className="scales-title">Cadence</h3>
          <button className="pill-btn-primary scales-play" onClick={() => play('cadence')}>
            {playing === 'cadence' ? '■ Stop' : '▶\uFE0E Play'}
          </button>
        </div>
        <div className="scales-forms" role="radiogroup" aria-label="How many chords">
          {[5, 3].map((n) => (
            <button
              key={n}
              role="radio"
              aria-checked={chordCount === n}
              className={`scales-form${chordCount === n ? ' scales-form-active' : ''}`}
              onClick={() => update({ chords: n })}
            >
              {n} chords
            </button>
          ))}
        </div>
        {playing === 'cadence' && active?.chord !== undefined && cadence[active.chord] && (
          <div className="hanon-now-playing">
            <div className="hanon-pattern-title">
              {cadence[active.chord].label} · chord {active.chord + 1} of {cadence.length}
            </div>
            <Keyboard
              notes={cadence[active.chord].notes}
              rh={cadence[active.chord].rh.split('')}
              lh={cadence[active.chord].lh.split('')}
              active={cadence[active.chord].notes.map((n) => n.midi)}
              range={cadenceRange}
            />
          </div>
        )}
        <table className="scales-table cadence-table">
          <tbody>
            <tr>
              <th scope="row">Chord</th>
              {cadence.map((c, i) => (
                <td
                  key={i}
                  className={`cadence-label${playing === 'cadence' && active?.chord === i ? ' hanon-now' : ''}`}
                >
                  {c.label}
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row">Notes</th>
              {cadence.map((c, i) => (
                <td key={i} className={playing === 'cadence' && active?.chord === i ? 'hanon-now' : undefined}>
                  <Stack items={c.notes.map((n) => n.name)} />
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row" className="scales-rh">
                Right hand
              </th>
              {cadence.map((c, i) => (
                <td key={i} className={playing === 'cadence' && active?.chord === i ? 'hanon-now' : undefined}>
                  <Stack items={c.rh.split('')} />
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row" className="scales-lh">
                Left hand
              </th>
              {cadence.map((c, i) => (
                <td key={i} className={playing === 'cadence' && active?.chord === i ? 'hanon-now' : undefined}>
                  <Stack items={c.lh.split('')} />
                </td>
              ))}
            </tr>
          </tbody>
        </table>
        <p className="scales-note">
          Notes read bottom to top, like on the staff. The left hand plays the same notes an octave lower.
          {choice.mode === 'minor' ? ' Minor keys use the harmonic minor, so V has the raised 7th.' : ''}
        </p>
      </section>
    </div>
  );
}

// A chord's notes (or fingers) stacked with the lowest at the bottom.
function Stack({ items }) {
  return (
    <span className="cadence-stack">
      {[...items].reverse().map((item, i) => (
        <span key={i}>{item}</span>
      ))}
    </span>
  );
}
