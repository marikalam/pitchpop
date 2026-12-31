import { useEffect, useRef, useState } from 'react';
import { noteText, t } from './i18n.js';
import { keyText } from './noteNames.js';
import { playWrongBuzz } from './piano.js';
import { newSound } from './soundBus.js';
import { recordNoteRound } from './todayPlan.js';
import { readingLevel } from './noteReading.js';
import { PATH, buildSong, poolFor, saveUnlocked, unlockedCount } from './noteRushPath.js';
import Staff from './Staff.jsx';
import Melo from './Melo.jsx';

// Note Rush: NoteSpeller as a neon rhythm game. Notes on little staffs
// slide down a glowing highway toward the strike line; tap the note's
// letter before it gets there. Tapping it near the line is a Perfect,
// earlier a Good, and every 8 in a row raises the multiplier (up to x4).
// A wrong letter, or a note that slips past the line, drains the power
// bar; empty, the song is over. Each right note plays its own pitch, so
// it still links the written note to its sound. The same notes as the
// Which notes: the player's Note Rush level (noteRushPath.js), one new
// note unlocked after each strong song, treble and bass clef.
const TOTAL = 30;
const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
// Each letter's color: PitchPop's soft rainbow.
const NEON = { C: '#f0634f', D: '#f3a43b', E: '#e8b923', F: '#4cb86b', G: '#29b6d8', A: '#4c7cf0', B: '#9b6cf0' };
// The speed follows the player: each one has a Note Rush level (0 to
// MAX_SPEED, kept with the family account), first worked out from their
// note-reading level and best score. A song played well moves it up one, a
// hard one moves it back down. Within a song the notes also speed up a
// little toward the end. fall: how long a note takes to reach the line;
// every: how often a new one comes.
const MAX_SPEED = 10;
const SPEED_KEY = 'pitchpop-noterush-speed-v1';
const RAMP = 0.15; // the last note of a song comes this much faster than the first
function speedFor(level) {
  return { fall: 5600 - level * 250, every: 2900 - level * 130 };
}
function loadSpeed(playerId, readingLevel, best) {
  try {
    const saved = JSON.parse(localStorage.getItem(SPEED_KEY))?.[playerId];
    if (Number.isFinite(saved)) return Math.max(0, Math.min(MAX_SPEED, saved));
  } catch {
    /* ignore */
  }
  const fromReading = { easy: 0, medium: 1, hard: 3 }[readingLevel] ?? 1;
  const fromBest = best >= 2500 ? 2 : best >= 1500 ? 1 : 0;
  return Math.min(MAX_SPEED, fromReading + fromBest);
}
function saveSpeed(playerId, level) {
  try {
    const all = JSON.parse(localStorage.getItem(SPEED_KEY)) || {};
    localStorage.setItem(SPEED_KEY, JSON.stringify({ ...all, [playerId]: level }));
  } catch {
    /* ignore */
  }
}
const PERFECT_FROM = 0.7; // how far down the highway a tap counts as Perfect
const BEST_KEY = 'pitchpop-noterush-best-v1';

function loadBest(playerId) {
  try {
    return JSON.parse(localStorage.getItem(BEST_KEY))?.[playerId] || 0;
  } catch {
    return 0;
  }
}
function saveBest(playerId, score) {
  try {
    const all = JSON.parse(localStorage.getItem(BEST_KEY)) || {};
    localStorage.setItem(BEST_KEY, JSON.stringify({ ...all, [playerId]: score }));
  } catch {
    /* ignore */
  }
}

const clefName = (note) => (note.clef === 'treble' ? t('treble clef') : t('bass clef'));

// The start screen's level: how many notes, and the newest one.
function LevelCard({ count, newest }) {
  return (
    <div className="rush-levelcard">
      <div className="rush-levelcard-staff">
        <Staff note={newest} />
      </div>
      <div>
        <b>{t('Level {n}', { n: count - 2 })}</b>
        <span>{t('{n} notes', { n: count })}</span>
        <span>
          {t('Newest')}: {noteText(newest.letter)} · {clefName(newest)}
        </span>
      </div>
    </div>
  );
}

// After a strong song: the note just unlocked.
function UnlockCard({ note, count }) {
  return (
    <div className="rush-unlock">
      <p className="rush-unlock-title">{t('You unlocked a new note!')}</p>
      <div className="rush-unlock-staff">
        <Staff note={note} />
      </div>
      <p className="rush-unlock-name">
        {noteText(note.letter)} · {clefName(note)}
      </p>
      <p className="rush-unlock-sub">{t('Level {n} · it comes up a lot in the next song', { n: count - 2 })}</p>
    </div>
  );
}

const multiplierFor = (combo) => Math.min(4, 1 + Math.floor(combo / 8));

export default function NoteRush({ engine, playerId, onComplete, stickerSlot }) {
  const [settings] = useState(() => ({ level: readingLevel(playerId) }));
  const [stage, setStage] = useState('start'); // start | play | done
  const [best, setBest] = useState(() => loadBest(playerId));
  const [speedLevel, setSpeedLevel] = useState(() => loadSpeed(playerId, settings.level, loadBest(playerId)));
  // How many notes of the path are unlocked, and the one just unlocked.
  const [count, setCount] = useState(() =>
    unlockedCount(playerId, { readingLevel: settings.level, speed: speedLevel, played: loadBest(playerId) > 0 }),
  );
  const [unlocked, setUnlocked] = useState(null);
  const pool = poolFor(playerId, count);
  const newest = PATH[count - 1];
  const offered = LETTERS.filter((l) => pool.some((n) => n.letter === l));
  const [levelChange, setLevelChange] = useState(0); // +1 / -1 after a song
  const [now, setNow] = useState(0);
  const [notes, setNotes] = useState([]); // { id, note, born }
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [hits, setHits] = useState(0);
  const [power, setPower] = useState(70);
  const [flash, setFlash] = useState(null); // { text, kind, n }
  const [bursts, setBursts] = useState([]); // { id, letter }
  const [pressed, setPressed] = useState(null);
  const [newBest, setNewBest] = useState(false);
  const [failed, setFailed] = useState(false);
  const game = useRef(null);

  // Notes' pitches ready ahead of time.
  function start() {
    const queue = buildSong(pool, TOTAL, pool.includes(newest) ? newest : null);
    setUnlocked(null);
    queue.forEach((n) => engine.getPitchBuffer?.(n.letter, n.octave));
    const t0 = performance.now();
    game.current = { speed: speedFor(speedLevel), queue, spawned: 0, nextAt: t0 + 600, resolved: 0, id: 0, paused: null, notes: [], score: 0, combo: 0, hits: 0, power: 70 };
    setLevelChange(0);
    setNotes([]);
    setScore(0);
    setCombo(0);
    setBestCombo(0);
    setHits(0);
    setPower(70);
    setFlash(null);
    setBursts([]);
    setFailed(false);
    setNewBest(false);
    setNow(t0);
    setStage('play');
  }

  function finish(didFail) {
    const g = game.current;
    if (!g || g.over) return;
    g.over = true;
    setFailed(didFail);
    setStage('done');
    if (g.score > best) {
      setNewBest(best > 0);
      setBest(g.score);
      saveBest(playerId, g.score);
    }
    // After a strong song: a new note (or, with every note unlocked, a
    // little faster). After a hard one: a little slower.
    const pct = g.hits / TOTAL;
    const strong = !didFail && pct >= 0.85;
    if (strong && count < PATH.length) {
      setCount(count + 1);
      saveUnlocked(playerId, count + 1);
      setUnlocked(PATH[count]);
    } else saveUnlocked(playerId, count);
    const change = strong && count >= PATH.length ? 1 : didFail || pct < 0.6 ? -1 : 0;
    const next = Math.max(0, Math.min(MAX_SPEED, speedLevel + change));
    if (next !== speedLevel) {
      setSpeedLevel(next);
      saveSpeed(playerId, next);
    }
    setLevelChange(next - speedLevel);
    // Every song played counts for today's list, with the notes missed.
    recordNoteRound(playerId, g.misses || {});
    if (!didFail) onComplete?.(g.hits, TOTAL);
  }

  // The game loop: new notes come in; a note past the line is a miss.
  useEffect(() => {
    if (stage !== 'play') return undefined;
    let frame;
    const tick = (time) => {
      const g = game.current;
      if (g.paused) {
        frame = requestAnimationFrame(tick);
        return;
      }
      if (g.spawned < TOTAL && time >= g.nextAt) {
        const note = g.queue[g.spawned];
        g.spawned += 1;
        // A little faster as the song goes on.
        const quicker = 1 - (RAMP * (g.spawned - 1)) / (TOTAL - 1);
        g.nextAt = time + g.speed.every * quicker;
        g.id += 1;
        g.notes = [...g.notes, { id: g.id, note, born: time, fall: g.speed.fall * quicker }];
      }
      const late = g.notes.filter((n) => time - n.born >= n.fall);
      if (late.length) {
        g.notes = g.notes.filter((n) => time - n.born < n.fall);
        late.forEach((n) => missed(n.note.letter));
      }
      setNotes(g.notes);
      if (g.over) return;
      setNow(time);
      if (g.spawned >= TOTAL && g.resolved >= TOTAL) finish(false);
      else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage]);

  // Leaving the app pauses the song.
  useEffect(() => {
    if (stage !== 'play') return undefined;
    const onVisible = () => {
      const g = game.current;
      if (!g) return;
      if (document.hidden) g.paused = performance.now();
      else if (g.paused) {
        const gap = performance.now() - g.paused;
        g.paused = null;
        g.nextAt += gap;
        g.notes = g.notes.map((n) => ({ ...n, born: n.born + gap }));
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [stage]);

  useEffect(() => () => newSound(), []);

  function showFlash(text, kind) {
    setFlash((f) => ({ text, kind, n: (f?.n || 0) + 1 }));
  }

  function drain() {
    const g = game.current;
    g.power = Math.max(0, g.power - 10);
    setPower(g.power);
    if (g.power === 0) finish(true);
  }

  function miss(g, letter) {
    g.misses = { ...g.misses, [letter]: (g.misses?.[letter] || 0) + 1 };
  }

  function missed(letter) {
    const g = game.current;
    miss(g, letter);
    g.resolved += 1;
    g.combo = 0;
    setCombo(0);
    showFlash(t('Miss'), 'miss');
    drain();
  }

  function tap(letter) {
    const g = game.current;
    if (stage !== 'play' || !g || g.over) return;
    setPressed(letter);
    setTimeout(() => setPressed((p) => (p === letter ? null : p)), 140);
    // The note nearest the line.
    const target = g.notes[0];
    if (!target) return;
    const progress = (performance.now() - target.born) / target.fall;
    g.notes = g.notes.slice(1);
    setNotes(g.notes);
    g.resolved += 1;
    if (letter === target.note.letter) {
      g.combo += 1;
      const perfect = progress >= PERFECT_FROM;
      const points = (perfect ? 100 : 50) * multiplierFor(g.combo);
      g.score += points;
      g.hits += 1;
      g.power = Math.min(100, g.power + 6);
      setCombo(g.combo);
      setBestCombo((b) => Math.max(b, g.combo));
      setHits(g.hits);
      setScore(g.score);
      setPower(g.power);
      showFlash(perfect ? t('Perfect!') : t('Good!'), perfect ? 'perfect' : 'good');
      setBursts((b) => [...b.slice(-4), { id: target.id, letter }]);
      newSound();
      engine.playPitch(target.note.letter, target.note.octave);
    } else {
      playWrongBuzz();
      miss(g, target.note.letter);
      g.combo = 0;
      setCombo(0);
      showFlash(t('It was {letter}', { letter: noteText(target.note.letter) }), 'miss');
      drain();
    }
  }

  if (stage === 'start') {
    return (
      <div className="rush rush-start">
        <h2 className="rush-title">Note Rush</h2>
        <div className="rush-start-melo">
          <Melo size={110} mood="cheer" wear={{ hat: 'headphones', glasses: 'sun' }} />
        </div>
        <p className="rush-how">{t('Notes slide down the rainbow road. Tap their letter before they reach the line!')}</p>
        <LevelCard count={count} newest={newest} />
        <button type="button" className="rush-go" onClick={() => start()}>
          {t('Start')}
        </button>
        {best > 0 && <p className="rush-best">{t('Best: {best}', { best })}</p>}
      </div>
    );
  }

  if (stage === 'done') {
    const pct = Math.round((hits / TOTAL) * 100);
    const stars = failed ? 0 : pct >= 90 ? 3 : pct >= 75 ? 2 : pct >= 50 ? 1 : 0;
    return (
      <div className="rush rush-done">
        <h2 className="rush-title">{failed ? t('Out of power!') : t('Song complete!')}</h2>
        <div className="rush-stars" aria-label={`${stars} of 3 stars`}>
          {[0, 1, 2].map((i) => (
            <svg key={i} viewBox="0 0 24 24" className={i < stars ? 'rush-star-on' : ''} aria-hidden="true">
              <path d="M12 2l2.9 6.6 7.1.6-5.4 4.7 1.7 7-6.3-3.8-6.3 3.8 1.7-7L2 9.2l7.1-.6z" fill="currentColor" />
            </svg>
          ))}
        </div>
        <div className="rush-score-big">{score}</div>
        <p className="rush-best">{newBest ? t('New best!') : t('Best: {best}', { best })}</p>
        {unlocked && <UnlockCard note={unlocked} count={count} />}
        {levelChange > 0 && <p className="rush-level-up">{t('Next song goes a little faster!')}</p>}
        {!unlocked && !failed && count < PATH.length && hits / TOTAL < 0.85 && (
          <p className="rush-next-note">{t('Get 26 of 30 right to unlock a new note')}</p>
        )}
        <div className="rush-stats">
          <span>
            <b>{hits}</b>/{TOTAL} {t('notes')}
          </span>
          <span>
            <b>{bestCombo}</b> {t('best streak')}
          </span>
        </div>
        {failed ? (
          <button type="button" className="rush-go" onClick={() => start()}>
            {t('Try again')}
          </button>
        ) : (
          (stickerSlot || ((then) => then))(
            <button type="button" className="rush-go" onClick={() => start()}>
              {t('Play again')}
            </button>,
          )
        )}
      </div>
    );
  }

  const mult = multiplierFor(combo);
  return (
    <div className="rush rush-play">
      <div className="rush-hud">
        <span className="rush-score">{score}</span>
        <span className={`rush-mult rush-mult-${mult}`}>x{mult}</span>
        <span className="rush-combo">{combo > 1 ? t('{n} streak', { n: combo }) : ''}</span>
      </div>
      <div className="rush-power" aria-label={t('Power')}>
        <i style={{ width: `${power}%` }} className={power < 30 ? 'rush-power-low' : ''} />
      </div>
      <div className="rush-stage">
        <div className="rush-highway" aria-hidden="true">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none">
            {LETTERS.map((l, i) => {
              // Lane edges, from the narrow far end down to the wide near end.
              const top = (k) => 32 + (k * 36) / 7;
              const bottom = (k) => (k * 100) / 7;
              return (
                <path
                  key={l}
                  d={`M${top(i)} 0 L${top(i + 1)} 0 L${bottom(i + 1)} 100 L${bottom(i)} 100 Z`}
                  fill={NEON[l]}
                  fillOpacity="0.12"
                  stroke={NEON[l]}
                  strokeOpacity="0.35"
                  strokeWidth="0.4"
                  vectorEffect="non-scaling-stroke"
                />
              );
            })}
            <path className="rush-edge" d="M32 0 L0 100 M68 0 L100 100" stroke="#c9d4ff" strokeWidth="3" vectorEffect="non-scaling-stroke" fill="none" />
          </svg>
          <div className="rush-frets" />
        </div>
        <div className="rush-line" aria-hidden="true" />
        {notes.map((n) => {
          const p = Math.min(1, Math.max(0, (now - n.born) / n.fall));
          return (
            <div
              key={n.id}
              className={`rush-note${p >= PERFECT_FROM ? ' rush-note-zone' : ''}`}
              style={{ top: `${p * 84}%`, transform: `translate(-50%, -100%) scale(${0.5 + p * 0.65})` }}
            >
              <Staff note={n.note} />
            </div>
          );
        })}
        {flash && (
          <span key={flash.n} className={`rush-flash rush-flash-${flash.kind}`}>
            {flash.text}
          </span>
        )}
        {bursts.map((b) => (
          <span key={b.id} className="rush-burst" style={{ '--c': NEON[b.letter] }} aria-hidden="true" />
        ))}
      </div>
      {/* A piano octave, C to B, like the Single notes test: tap the
          note's key. The black keys are only for looks. */}
      <div className="tn-piano rush-piano">
        {LETTERS.map((l) => {
          const on = offered.includes(l);
          return (
            <button
              key={l}
              type="button"
              className={`tn-key ns-key-${l} rush-key${pressed === l ? ' rush-key-down' : ''}${on ? '' : ' rush-key-off'}`}
              disabled={!on}
              onPointerDown={(e) => {
                e.preventDefault();
                tap(l);
              }}
              aria-label={l}
            >
              <span className="tn-key-letter">{keyText(l)}</span>
            </button>
          );
        })}
        {LETTERS.map((l, i) =>
          ['C', 'D', 'F', 'G', 'A'].includes(l) ? (
            <span key={`${l}#`} className="tn-black ns-black" style={{ '--k': i + 1 }} aria-hidden="true" />
          ) : null,
        )}
      </div>
    </div>
  );
}
