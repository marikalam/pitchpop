import { useEffect, useState } from 'react';
import { playCorrectChime, playWrongBuzz } from './piano.js';
import { isCurrent, later, newSound } from './soundBus.js';
import { speakResults, speakWords, voiceReady } from './speech.js';
import { GLOSSARY, termLevel } from './theoryGlossary.js';
import { TheoryPicture } from './MusicTheory.jsx';
import ProgressDots from './ProgressDots.jsx';
import Icon from './Icon.jsx';

// The Music Theory quiz: 20 pictures from the glossary, one at a time
// ("What is this?"), with four names to pick from - like Pitch Practice
// and NoteSpeller. The wrong choices come from the same topic when they
// can (a half rest with the other rests), so it tests the sign, not the
// topic. After each answer its meaning shows, and Next goes on to the
// next question. A right answer leaves only that button; a wrong one shows
// the right one in green next to the pick.
//
// For players who can't read yet, everything is said out loud: the
// question ("What is this?") and its four choices, each button lit up as
// its name is said; then after a pick, the answer and what it means. Tap
// the picture to hear it again.
const SESSION_ROUNDS = 20;
const CHOICES = 4;

function shuffle(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// A choice the way it's said and shown: "Piano (p)" is "Piano", "Sharp ♯"
// is "Sharp" (the sign in the name would give the answer away), "Bar line
// & measure" is "Bar line and measure".
// A sign written as letters, like mf in "Mezzo forte (mf)": the letters
// themselves, so the answer can say "mf is mezzo forte". null if none.
const symbolOf = (term) => {
  const m = term.match(/\(([a-z]{1,3})\)/);
  return m ? m[1] : null;
};
// The letters read one by one ("M F"), so the voice spells them.
const spell = (symbol) => symbol.toUpperCase().split('').join(' ');

const spoken = (term) =>
  term
    .replace(/\(.*?\)/g, '')
    .replace(/&/g, 'and')
    .replace(/[♯♭♮]/g, '')
    .trim();

// Waits for the words, but never more than a few seconds (a voice that's
// slow to load shouldn't hold up the rest).
const sayAtMost = (text, ms) => Promise.race([speakWords(text), new Promise((resolve) => setTimeout(resolve, ms))]);
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Up to 20 questions from the terms at the player's level (and the
// levels below it); the wrong choices come from the same terms.
function buildQuiz(level = 3) {
  const pool = GLOSSARY.filter((e) => termLevel(e) <= level);
  return shuffle(pool)
    .slice(0, SESSION_ROUNDS)
    .map((entry) => {
      const mates = shuffle(pool.filter((e) => e.id !== entry.id && e.category === entry.category));
      const others = shuffle(pool.filter((e) => e.category !== entry.category));
      const wrong = [...mates, ...others].slice(0, CHOICES - 1);
      return { entry, choices: shuffle([entry, ...wrong]) };
    });
}

export default function TheoryQuiz({ level = 3, onComplete, stickerSlot }) {
  const [quiz, setQuiz] = useState(() => buildQuiz(level));
  const total = quiz.length;
  const [index, setIndex] = useState(0);
  const [answered, setAnswered] = useState(null);
  const [correctCount, setCorrectCount] = useState(0);
  // Right or wrong for each question answered ({ [index]: true | false }).
  const [outcomes, setOutcomes] = useState({});
  const [done, setDone] = useState(false);
  // The choice being read out loud right now (its id), lit up.
  const [reading, setReading] = useState(null);
  const { entry, choices } = quiz[index];

  // Says the question, then the four choices one at a time, each button
  // lit while its name is said. Any newer sound (an answer, the next
  // question) stops it.
  async function readQuestion() {
    const soundId = newSound();
    await voiceReady();
    if (!isCurrent(soundId)) return;
    await sayAtMost('What is this?', 4000);
    await pause(300);
    for (const choice of choices) {
      if (!isCurrent(soundId)) return;
      setReading(choice.id);
      await sayAtMost(spoken(choice.term), 3500);
      await pause(300);
    }
    if (isCurrent(soundId)) setReading(null);
  }

  // The answer out loud: right or not, its name, then what it means.
  async function readAnswer(correct, soundId = newSound()) {
    const symbol = symbolOf(entry.term);
    const name = symbol ? `${spell(symbol)} is ${spoken(entry.term).toLowerCase()}` : spoken(entry.term);
    await sayAtMost(correct ? `Yes! ${name}.` : symbol ? `Not quite. ${name}.` : `That's ${name}.`, 4500);
    if (!isCurrent(soundId)) return;
    await pause(300);
    if (isCurrent(soundId)) await speakWords(entry.text);
  }

  // Each new question is read out loud.
  useEffect(() => {
    if (!done) readQuestion();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, quiz, done]);

  useEffect(() => () => newSound(), []);

  function hearAgain() {
    if (answered) readAnswer(answered.correct);
    else readQuestion();
  }

  function answer(choice) {
    if (answered) return;
    const correct = choice.id === entry.id;
    setAnswered({ picked: choice.id, correct });
    setOutcomes((o) => ({ ...o, [index]: correct }));
    setReading(null);
    const soundId = newSound();
    // Then the answer and its meaning, out loud.
    later(() => readAnswer(correct, soundId), 600);
    if (correct) {
      playCorrectChime();
      setCorrectCount((c) => c + 1);
    } else {
      playWrongBuzz();
    }
  }

  function next() {
    newSound();
    if (index + 1 >= total) {
      setDone(true);
      speakResults(correctCount, total);
      onComplete?.(correctCount, total);
      return;
    }
    setIndex((i) => i + 1);
    setAnswered(null);
  }

  function restart() {
    setQuiz(buildQuiz(level));
    setIndex(0);
    setAnswered(null);
    setCorrectCount(0);
    setOutcomes({});
    setDone(false);
  }

  if (done) {
    return (
      <div className="complete-wrap">
        <div className="complete-emoji">
          <Icon name="book" />
        </div>
        <h2 className="screen-title">Theory quiz complete!</h2>
        <p className="screen-sub">
          You got {correctCount} out of {total} right.
        </p>
        {/* Play again only once the sticker is in. */}
        {(stickerSlot || ((then) => then))(
          <button className="pill-btn-primary" onClick={restart}>
            Play again →
          </button>,
        )}
      </div>
    );
  }

  const state = (choice) => {
    if (!answered) return '';
    if (choice.id === entry.id) return ' tq-choice-right';
    if (choice.id === answered.picked) return ' tq-choice-wrong';
    return ' tq-choice-dim';
  };

  return (
    <div className="tq-screen">
      <ProgressDots current={index + 1} total={total} outcomes={outcomes} />
      <h2 className="screen-title tq-title">
        What is this? <Icon name="staff" />
      </h2>
      <div
        className={`staff-card tq-card${answered ? (answered.correct ? ' ns-staff-right' : ' ns-staff-wrong') : ''}`}
        // Tap the picture to hear it again: the question and choices, or
        // once answered, the answer and its meaning.
        role="button"
        tabIndex={0}
        aria-label={answered ? 'Hear the answer' : 'Hear the question'}
        onClick={hearAgain}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && hearAgain()}
      >
        <span className="ns-tap-hint" aria-hidden="true">
          <Icon name="speaker" /> Tap to hear
        </span>
        <TheoryPicture key={entry.id} picture={entry.picture} label="Music sign" />
      </div>
      {answered ? (
        <div className="tq-feedback">
          <p className={`note-feedback-text${answered.correct ? ' note-feedback-correct' : ''}`}>
            {answered.correct ? (
              <>
                <Icon name="party" /> Yes!{' '}
              </>
            ) : symbolOf(entry.term) ? (
              'Not quite: '
            ) : (
              "That's "
            )}
            {symbolOf(entry.term) ? (
              <>
                <b className="tq-symbol">{symbolOf(entry.term)}</b> is {spoken(entry.term).toLowerCase()}
              </>
            ) : (
              spoken(entry.term)
            )}
          </p>
          <p className="tq-meaning">
            <b>It means:</b> {entry.text}
          </p>
        </div>
      ) : null}
      {/* Right: the choices go (the line above says the answer), so Next is
          the only button. Wrong: they stay, flat, showing the right one. */}
      {!answered?.correct && (
      <div className={`tq-choices${answered ? ' tq-choices-answered' : ''}`}>
        {choices
          .map((choice) => (
            <button
              key={choice.id}
              className={`tq-choice${state(choice)}${reading === choice.id ? ' tq-choice-reading' : ''}`}
              onClick={() => answer(choice)}
              disabled={!!answered}
            >
              {spoken(choice.term)}
            </button>
          ))}
      </div>
      )}
      {answered && (
        <button className="pill-btn-primary tq-next" onClick={next}>
          {index + 1 >= total ? 'Finish' : 'Next'} →
        </button>
      )}
    </div>
  );
}
