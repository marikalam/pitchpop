import { keyText } from './noteNames.js';
import { useEffect, useRef, useState } from 'react';
import { colorLabel, noteText, t } from './i18n.js';
import { playCorrectChime, playWrongBuzz } from './piano.js';
import { speakColorName, speakNoteName, speakResults } from './speech.js';
import { isCurrent, later, newSound } from './soundBus.js';
import ProgressDots from './ProgressDots.jsx';
import Icon from './Icon.jsx';
import Rainbow from './Rainbow.jsx';
import { SpeakerIcon } from './icons.jsx';
import { recordNote } from './noteStats.js';
import { singleNotesKeys } from './tinyTots.js';

// Single notes: the level after the white-key chord colors (set per player
// in Players & colors), as Part 2 of Pitch Practice: after the usual round
// of chords and colors, `rounds` notes (10). One white key plays - middle C
// up to the C above -
// and the player taps that key on the keyboard. Like the colors, it's
// the sound first: no picture of the note, just the note to hear. Every
// answer, right or wrong, then says the note's name and plays it again, so
// the sound and its name go together.
//
// A player still learning the black-key colors (light green, beige) gets
// those as chords in the same round, Pitch Practice style: the chord plays
// and they pick its color from their colors.
const SESSION_ROUNDS = 20;
// The eight white keys, middle C (C4) up to C5. The two Cs are different
// keys: the high C has to be told apart from middle C by ear.
const KEYS = [
  { letter: 'C', octave: 4 },
  { letter: 'D', octave: 4 },
  { letter: 'E', octave: 4 },
  { letter: 'F', octave: 4 },
  { letter: 'G', octave: 4 },
  { letter: 'A', octave: 4 },
  { letter: 'B', octave: 4 },
  { letter: 'C', octave: 5 },
];
const BLACK_AFTER = ['C', 'D', 'F', 'G', 'A'];

const shuffle = (list) => {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

// 20 questions: single white keys (never the same twice in a row), and
// with black-key colors to practice, some of their chords mixed in (6 for
// one color, 8 for more).
function buildQueue(chordColors, total = SESSION_ROUNDS, allowed = [...KEYS.keys()]) {
  const chords = chordColors.length ? Math.min(chordColors.length === 1 ? 6 : 8, Math.floor(total / 2)) : 0;
  const chordItems = Array.from({ length: chords }, (_, i) => ({
    type: 'chord',
    color: chordColors[i % chordColors.length],
  }));
  const notes = [];
  while (notes.length < total - chords) {
    const k = allowed[Math.floor(Math.random() * allowed.length)];
    if (k !== notes[notes.length - 1]?.k) notes.push({ type: 'note', k });
  }
  // Chords go in at random places among the notes.
  const slots = new Set(shuffle([...Array(total).keys()]).slice(0, chords));
  const chordQueue = shuffle(chordItems);
  let n = 0;
  return Array.from({ length: total }, (_, i) => (slots.has(i) ? chordQueue.pop() : notes[n++]));
}

// chordColors: the player's black-key colors (played as chords);
// answerColors: all their colors, the choices for a chord.
// rounds: how many questions (Part 2 of Pitch Practice: 10); part: the
// label over the question ("Part 2"); rainbowColors: the rainbow to tap.
export default function SingleNotes({
  engine,
  chordColors = [],
  answerColors = [],
  rounds = SESSION_ROUNDS,
  part = null,
  rainbowColors = [],
  onComplete,
  stickerSlot,
  // Part 2 of Pitch Practice: the done screen leads on to the round's
  // results (no sticker of its own: the round earned one).
  onFinish = null,
  // Where to keep a round left part way (localStorage), so opening it
  // again carries on at the next question with the same score.
  saveKey = null,
  // Whose notes these are (noteStats.js: the Progress page, Note twins).
  playerId = null,
}) {
  const [saved] = useState(() => {
    if (!saveKey) return null;
    try {
      const s = JSON.parse(localStorage.getItem(saveKey));
      return s && Array.isArray(s.queue) && s.queue.length === rounds ? s : null;
    } catch {
      return null;
    }
  });
  // The keys this player hears (Players & colors; all eight unless some
  // were picked). A round saved with other keys starts again.
  const [allowed] = useState(() => (playerId ? singleNotesKeys(playerId) : [...KEYS.keys()]));
  const [queue, setQueue] = useState(() =>
    saved?.queue && saved.queue.every((q) => q.type !== 'note' || allowed.includes(q.k))
      ? saved.queue
      : buildQueue(chordColors, rounds, allowed),
  );
  // The first question not answered yet.
  const [roundIndex, setRoundIndex] = useState(() =>
    saved ? Math.min(rounds - 1, saved.roundIndex + (saved.roundIndex in (saved.outcomes || {}) ? 1 : 0)) : 0,
  );
  const [answered, setAnswered] = useState(null); // { key or color, correct }
  const [correctCount, setCorrectCount] = useState(saved?.correctCount || 0);
  const [outcomes, setOutcomes] = useState(saved?.outcomes || {});
  const [done, setDone] = useState(false);
  // The warm-up keyboard before the round: tap a key to hear it.
  const [warm, setWarm] = useState(false);
  const [warmKey, setWarmKey] = useState(null);
  const item = queue[roundIndex];
  const isChord = item.type === 'chord';
  const target = isChord ? null : item.k;
  const note = isChord ? null : KEYS[item.k];

  // The notes ready ahead of time, so each plays at once.
  useEffect(() => {
    KEYS.forEach((k) => engine.getPitchBuffer(k.letter, k.octave));
    chordColors.forEach((c) => engine.getChordBuffer(c.notes));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine]);

  // The question's sound: the note, or the chord.
  const play = () => (isChord ? engine.playChord(item.color.notes) : engine.playPitch(note.letter, note.octave));
  function hear() {
    newSound();
    play();
  }

  // Each new note plays by itself (not while warming up).
  useEffect(() => {
    if (done || warm) return undefined;
    const id = setTimeout(hear, 350);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roundIndex, done, warm]);

  useEffect(() => () => newSound(), []);

  // Keep the round's place (cleared when it's finished or started over).
  useEffect(() => {
    if (!saveKey) return;
    try {
      if (done) localStorage.removeItem(saveKey);
      else if (Object.keys(outcomes).length) localStorage.setItem(saveKey, JSON.stringify({ queue, roundIndex, correctCount, outcomes }));
    } catch {
      /* private mode */
    }
  }, [saveKey, queue, roundIndex, correctCount, outcomes, done]);

  // k: the key tapped (a note), or the color picked (a chord).
  function answer(k) {
    if (answered) return;
    const correct = isChord ? k === item.color.name : k === target;
    setAnswered({ key: k, correct });
    const firstTry = !(roundIndex in outcomes);
    setOutcomes((o) => ({ ...o, [roundIndex]: correct }));
    if (!isChord && firstTry) {
      const keyName = (i) => `${KEYS[i].letter}${KEYS[i].octave}`;
      recordNote(playerId, keyName(target), keyName(k));
      // Missed: the same note comes back a few questions later, to try
      // again while it's fresh.
      if (!correct) {
        setQueue((q) => {
          for (let j = roundIndex + 3; j <= Math.min(q.length - 1, roundIndex + 5); j++) {
            if (q[j].type !== 'note' || q[j].again) continue;
            if (q[j - 1]?.k === item.k || q[j + 1]?.k === item.k) continue;
            const nextQ = [...q];
            nextQ[j] = { type: 'note', k: item.k, again: true };
            return nextQ;
          }
          return q;
        });
      }
    }
    const soundId = newSound();
    if (correct) {
      playCorrectChime();
      setCorrectCount((c) => c + 1);
    } else {
      playWrongBuzz();
    }
    // Its name, then the sound again; then on to the next by itself (a
    // wrong answer stays a little longer, to see the right one). It moves
    // on even if the sound never finishes, so it can't get stuck.
    // Tapping to hear it again (a new sound) doesn't stop it moving on:
    // it's tied to this question, not to the sound. Next does it at once.
    const at = roundIndex;
    let moved = false;
    const moveOn = () => {
      if (moved || finishedRef.current || roundRef.current !== at || answeredAtRef.current !== at) return;
      moved = true;
      nextRef.current();
    };
    setTimeout(moveOn, correct ? 4500 : 6000);
    later(async () => {
      await (isChord ? speakColorName(item.color.name) : speakNoteName(note.letter));
      if (!isCurrent(soundId)) return;
      play();
      later(moveOn, correct ? 1500 : 2200);
    }, 400);
  }

  const nextRef = useRef(null);
  nextRef.current = next;
  // The question on screen, and the one answered (for moving on by itself).
  const roundRef = useRef(roundIndex);
  roundRef.current = roundIndex;
  const answeredAtRef = useRef(null);
  answeredAtRef.current = answered ? roundIndex : null;
  // Set once the last question is done, so it finishes only once.
  const finishedRef = useRef(false);

  function next() {
    if (finishedRef.current) return;
    newSound();
    if (roundIndex + 1 >= rounds) {
      finishedRef.current = true;
      setDone(true);
      speakResults(correctCount, rounds);
      onComplete?.(correctCount, rounds);
      return;
    }
    setRoundIndex((i) => i + 1);
    setAnswered(null);
  }

  function restart() {
    finishedRef.current = false;
    if (saveKey) {
      try {
        localStorage.removeItem(saveKey);
      } catch {
        /* private mode */
      }
    }
    setQueue(buildQueue(chordColors, rounds, allowed));
    setRoundIndex(0);
    setAnswered(null);
    setCorrectCount(0);
    setOutcomes({});
    setDone(false);
  }

  if (done) {
    return (
      <div className="complete-wrap">
        <div className="complete-emoji">
          <Icon name="keys" />
        </div>
        <h2 className="screen-title">{t('{part} complete!', { part: t(part || 'Single Notes') })}</h2>
        <p className="screen-sub">
          {t('You got {right} out of {total} right.', { right: correctCount, total: rounds })}
        </p>
        {onFinish ? (
          <button className="pill-btn-primary" onClick={onFinish}>
            {t('See my results')} →
          </button>
        ) : /* Play again only once the sticker is in. */
        (stickerSlot || ((then) => then))(
          <button className="pill-btn-primary" onClick={restart}>
            {t('Play again')} →
          </button>,
        )}
      </div>
    );
  }

  const name = (k) => (k === 0 ? t('middle C') : k === KEYS.length - 1 ? t('high C') : noteText(KEYS[k].letter));
  const cap = (n) => colorLabel(n);
  const rightName = isChord ? cap(item.color.name) : name(target);
  const pickedName = answered && (isChord ? cap(answered.key) : name(answered.key));

  const noAnswers = !Object.keys(outcomes).length && !answered;
  if (warm) {
    return (
      <div className="ns-screen sn-screen">
        {part && <span className="sn-part">{t(part)}</span>}
        <h2 className="screen-title ns-title">{t('Warm up: hear each note')}</h2>
        <p className="screen-sub">{t('Tap the keys and listen. Start the round when you’re ready.')}</p>
        <p className={`sn-warm-name${warmKey === null ? '' : ' sn-warm-name-on'}`} aria-live="polite">
          {warmKey === null ? ' ' : name(warmKey)}
        </p>
        <div className="tn-piano ns-piano sn-piano">
          {KEYS.map((k, i) => (
            <button
              key={i}
              className={`tn-key ns-key-${k.letter}${warmKey === i ? ' ns-key-right' : ''}${allowed.includes(i) ? '' : ' sn-key-off'}`}
              disabled={!allowed.includes(i)}
              onClick={() => {
                newSound();
                setWarmKey(i);
                engine.playPitch(k.letter, k.octave);
              }}
              aria-label={name(i)}
            >
              <span className="tn-key-letter">{keyText(k.letter)}</span>
            </button>
          ))}
          {KEYS.map((k, i) =>
            BLACK_AFTER.includes(k.letter) && i < KEYS.length - 1 ? (
              <span key={`${i}#`} className="tn-black ns-black" style={{ '--k': i + 1 }} aria-hidden="true" />
            ) : null,
          )}
        </div>
        <button
          className="pill-btn-primary pill-btn-full sn-warm-go"
          onClick={() => {
            newSound();
            setWarm(false);
            setWarmKey(null);
          }}
        >
          {t('Start the round')} →
        </button>
      </div>
    );
  }

  return (
    <div className="ns-screen sn-screen">
      <ProgressDots current={roundIndex + 1} total={rounds} outcomes={outcomes} />
      {part && <span className="sn-part">{t(part)}</span>}
      {noAnswers && roundIndex === 0 && (
        <button
          className="sn-warm-link"
          onClick={() => {
            newSound();
            setWarm(true);
          }}
        >
          <Icon name="keys" /> {t('Warm up first: hear each note')}
        </button>
      )}
      {item.again && !answered && <span className="sn-again">{t('This one came back: try it again!')}</span>}
      <h2 className="screen-title ns-title">{t(isChord ? 'Which color is this chord?' : 'What note did you hear?')}</h2>
      {/* Like Pitch Practice: tap the rainbow to hear it again. */}
      <button
        className={`rainbow-play-wrap rainbow-play-wrap-compact sn-rainbow${
          answered ? (answered.correct ? ' sn-listen-right' : ' sn-listen-wrong') : ''
        }`}
        onClick={hear}
        aria-label={isChord ? 'Hear the chord again' : 'Hear the note again'}
      >
        <Rainbow colors={rainbowColors} activeName={null} visible pretty />
        <span className="rainbow-center-btn">
          <SpeakerIcon />
        </span>
      </button>

      <div className="ns-answer">
        <p
          className={`note-feedback-text ns-key-prompt${answered ? (answered.correct ? ' note-feedback-correct' : '') : ' ns-key-prompt-ask'}`}
          aria-live="polite"
        >
          {answered ? (
            answered.correct ? (
              <>
                <Icon name="party" /> {t("Yes! That's {name}.", { name: rightName })}
              </>
            ) : (
              t(isChord ? "That's {right}. You picked {picked}." : "That's {right}. You tapped {picked}.", { right: rightName, picked: pickedName })
            )
          ) : isChord ? (
            t('Pick the color you hear')
          ) : (
            t('Tap the key you hear')
          )}
        </p>
        {isChord ? (
          // A black-key chord: pick its color, like Pitch Practice.
          <div
            className={`sn-colors sn-colors-${Math.min(answerColors.length, 4)}`}
            // The buttons share the rest of the screen, like Pitch Practice.
            style={{ '--sn-rows': Math.ceil(answerColors.length / Math.min(answerColors.length, 4) || 1) }}
          >
            {answerColors.map((c) => {
              const right = answered && c.name === item.color.name;
              const wrong = answered && !answered.correct && c.name === answered.key;
              return (
                <button
                  key={c.name}
                  className={`option-btn sn-color${right ? ' sn-color-right' : ''}${wrong ? ' sn-color-wrong' : ''}${
                    answered && !right && !wrong ? ' sn-color-dim' : ''
                  }`}
                  style={{ background: c.hex, color: c.text }}
                  onClick={() => answer(c.name)}
                  disabled={!!answered}
                >
                  {c.name}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="tn-piano ns-piano sn-piano">
            {KEYS.map((k, i) => {
              const right = answered && i === target;
              const wrong = answered && !answered.correct && i === answered.key;
              return (
                <button
                  key={i}
                  className={`tn-key ns-key-${k.letter}${right ? ' ns-key-right' : ''}${wrong ? ' tn-key-wrong' : ''}${allowed.includes(i) ? '' : ' sn-key-off'}`}
                  onClick={() => answer(i)}
                  disabled={!!answered || !allowed.includes(i)}
                  aria-label={name(i)}
                >
                  <span className="tn-key-letter">{keyText(k.letter)}</span>
                </button>
              );
            })}
            {KEYS.map((k, i) =>
              BLACK_AFTER.includes(k.letter) && i < KEYS.length - 1 ? (
                <span key={`${i}#`} className="tn-black ns-black" style={{ '--k': i + 1 }} aria-hidden="true" />
              ) : null,
            )}
          </div>
        )}
        {answered && (
          <button className="pill-btn-primary ns-next" onClick={next}>
            {t('Next')} →
          </button>
        )}
      </div>
    </div>
  );
}

// Note twins: the two notes a player mixed up most this week (noteStats.js),
// on their own: one of the two plays, they tap it, until 10 in a row (or 30
// tries). Only the two keys can be tapped. pair: key names ('E4', 'F4').
const TWIN_GOAL = 10;
const TWIN_MAX = 30;
export function NoteTwins({ engine, pair, rainbowColors = [], onComplete, stickerSlot }) {
  const two = pair.map((n) => KEYS.findIndex((k) => `${k.letter}${k.octave}` === n)).filter((i) => i >= 0);
  // Three to choose from: the two mixed up most, and a third (the one mixed
  // up with them next most, else the key beside them).
  const ks = two.length === 2 ? [...two, Math.max(...two) + 1 < KEYS.length ? Math.max(...two) + 1 : Math.min(...two) - 1].sort((x, y) => x - y) : [...two].sort((x, y) => x - y);
  const pick = (prev) => {
    // Never the same one more than three times running.
    const last = prev.slice(-3);
    if (last.length === 3 && last.every((x) => x === last[0])) return ks.find((x) => x !== last[0]);
    return ks[Math.floor(Math.random() * ks.length)];
  };
  const [history, setHistory] = useState(() => [pick([])]);
  const [streak, setStreak] = useState(0);
  const [best, setBest] = useState(0);
  const [tries, setTries] = useState(0);
  const [right, setRight] = useState(0);
  const [answered, setAnswered] = useState(null);
  const [done, setDone] = useState(false);
  const target = history[history.length - 1];
  const name = (k) => (k === 0 ? t('middle C') : k === KEYS.length - 1 ? t('high C') : noteText(KEYS[k].letter));
  const play = (k = target) => engine.playPitch(KEYS[k].letter, KEYS[k].octave);

  useEffect(() => {
    if (done) return undefined;
    const id = setTimeout(() => {
      newSound();
      play();
    }, 350);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [history.length, done]);
  useEffect(() => () => newSound(), []);

  function answer(k) {
    if (answered || done) return;
    const correct = k === target;
    newSound();
    if (correct) playCorrectChime();
    else playWrongBuzz();
    const nextStreak = correct ? streak + 1 : 0;
    const nextTries = tries + 1;
    setAnswered({ key: k, correct });
    setStreak(nextStreak);
    setBest((b) => Math.max(b, nextStreak));
    setTries(nextTries);
    if (correct) setRight((r) => r + 1);
    // A miss: hear both, the one tapped and then the right one.
    if (!correct) {
      later(() => play(k), 500);
      later(() => play(target), 1500);
    }
    later(
      () => {
        if (nextStreak >= TWIN_GOAL || nextTries >= TWIN_MAX) {
          setDone(true);
          onComplete?.(right + (correct ? 1 : 0), nextTries);
          return;
        }
        setAnswered(null);
        setHistory((h) => [...h, pick(h)]);
      },
      correct ? 1100 : 2800,
    );
  }

  if (done) {
    const won = best >= TWIN_GOAL;
    return (
      <div className="complete-wrap">
        <div className="complete-emoji">
          <Icon name={won ? 'party' : 'target'} />
        </div>
        <h2 className="screen-title">{won ? t('10 in a row!') : t('Good practice!')}</h2>
        <p className="screen-sub">
          {t('{a} or {b}: best {best} in a row.', { a: ks.slice(0, -1).map(name).join(', '), b: name(ks[ks.length - 1]), best })}
        </p>
        {(stickerSlot || ((then) => then))(
          <button
            className="pill-btn-primary"
            onClick={() => {
              setHistory([pick([])]);
              setStreak(0);
              setBest(0);
              setTries(0);
              setRight(0);
              setAnswered(null);
              setDone(false);
            }}
          >
            {t('Play again')} →
          </button>,
        )}
      </div>
    );
  }

  return (
    <div className="ns-screen sn-screen">
      <span className="sn-part">{t('Note twins')}</span>
      <h2 className="screen-title ns-title">{t('{a} or {b}?', { a: ks.slice(0, -1).map(name).join(', '), b: name(ks[ks.length - 1]) })}</h2>
      <button
        className="rainbow-play-wrap rainbow-play-wrap-compact sn-rainbow"
        onClick={() => {
          newSound();
          play();
        }}
        aria-label="Hear the note again"
      >
        <Rainbow colors={rainbowColors} activeName={null} visible pretty />
        <span className="rainbow-center-btn">
          <SpeakerIcon />
        </span>
      </button>
      <div className="ns-answer">
        <p className={`note-feedback-text ns-key-prompt${answered ? (answered.correct ? ' note-feedback-correct' : '') : ' ns-key-prompt-ask'}`} aria-live="polite">
          {answered
            ? answered.correct
              ? t('Yes! {n} in a row', { n: streak })
              : t('That was {right}. Listen: {picked}, then {right}.', { right: name(target), picked: name(answered.key) })
            : t('{n} in a row · get to 10', { n: streak })}
        </p>
        <div className="tn-piano ns-piano sn-piano">
          {KEYS.map((k, i) => {
            const on = ks.includes(i);
            const isRight = answered && i === target;
            const isWrong = answered && !answered.correct && i === answered.key;
            return (
              <button
                key={i}
                className={`tn-key ns-key-${k.letter}${isRight ? ' ns-key-right' : ''}${isWrong ? ' tn-key-wrong' : ''}${on ? '' : ' sn-key-off'}`}
                onClick={() => on && answer(i)}
                disabled={!on || !!answered}
                aria-label={name(i)}
              >
                <span className="tn-key-letter">{keyText(k.letter)}</span>
              </button>
            );
          })}
          {KEYS.map((k, i) =>
            BLACK_AFTER.includes(k.letter) && i < KEYS.length - 1 ? (
              <span key={`${i}#`} className="tn-black ns-black" style={{ '--k': i + 1 }} aria-hidden="true" />
            ) : null,
          )}
        </div>
      </div>
    </div>
  );
}
