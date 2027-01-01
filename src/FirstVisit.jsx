import { useEffect, useRef, useState } from 'react';
import { loadFirstVisit, saveFirstVisit } from './firstVisit.js';
import { later, newSound } from './soundBus.js';
import { playCorrectChime, playWrongBuzz, noteLabel } from './piano.js';
import { prewarmVoices, speakColorName } from './speech.js';
import { statHomeTap, statRoundDone } from './stats.js';
import { SoundNotice } from './SoundButton.jsx';
import Icon from './Icon.jsx';
import Melo, { Hat } from './Melo.jsx';
import Rainbow from './Rainbow.jsx';

// A new family's first two minutes, right after they make their account:
// Melo says hi, two colors, three easy questions, a prize for Melo to
// wear, and a present with the next color for tomorrow. Families who come
// for the piano go straight to the practice timer.
export const FIRST_COLORS = ['red', 'yellow'];
export const GIFT_COLOR = 'blue';
const PRIZES = [
  { id: 'wizard', name: 'Wizard hat', view: '14 0 76 76' },
  { id: 'cap', name: 'Cool cap', view: '16 30 84 52' },
  { id: 'crown', name: 'Crown', view: '24 24 56 50' },
];
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

function Present() {
  return (
    <svg className="fv-present" viewBox="0 0 150 140" role="img" aria-label="A wrapped present">
      <rect x="22" y="56" width="106" height="76" rx="8" fill="#6d9fe0" />
      <rect x="14" y="38" width="122" height="26" rx="7" fill="#8fb8ef" />
      <path d="M66 38h18v94H66z" fill="#FFD23F" />
      <path d="M75 38C52 38 38 26 46 14s26 4 29 24c3-20 21-36 29-24s-6 24-29 24z" fill="none" stroke="#FFD23F" strokeWidth="9" strokeLinejoin="round" />
    </svg>
  );
}

// onPrize(id): Melo's prize. onDone('home' | 'play' | 'practice'): on to
// the app itself.
export default function FirstVisit({ engine, colors, wear, onPrize, onDone }) {
  const [step, setStep] = useState(() => loadFirstVisit().step);
  const [queue, setQueue] = useState(null);
  const [picked, setPicked] = useState(null); // the prize, worn at once
  const go = (next) => {
    newSound();
    setStep(next);
    saveFirstVisit({ step: next });
  };
  const colorOf = (name) => colors.find((c) => c.name === name);
  // Closed part way through the questions: hear the colors again first.
  useEffect(() => {
    if (step === 'play' && !queue) setStep('meet');
  }, [step, queue]);

  function play(names) {
    setQueue(names);
    go('play');
  }

  function finished(right) {
    statRoundDone({ activity: 'first-visit', lang: 'en', correct: right, total: queue.length });
    go('prize');
  }

  return (
    <div className={`page fv-page${step === 'prize' ? ' fv-page-prize' : ''}`}>
      <main className="app fv" key={step}>
        <SoundNotice />

        {step === 'choose' && (
          <>
            <div className="fv-center">
              <Melo size={150} />
              <h1>Hi, I’m Melo! What shall we do first?</h1>
            </div>
            <button
              className="fv-choice"
              onClick={() => {
                statHomeTap('first:color');
                prewarmVoices();
                go('meet');
              }}
            >
              <span className="fv-choice-art"><Rainbow colors={colors} activeName={null} visible pretty /></span>
              <span><b>Color game</b>Hear a chord, pick its color. Best for kids.</span>
            </button>
            <button
              className="fv-choice"
              onClick={() => {
                statHomeTap('first:piano');
                onDone('practice');
              }}
            >
              <span className="fv-choice-art fv-choice-keys"><Icon name="keys" size="52px" /></span>
              <span><b>Practice piano</b>Time your practice and earn stickers.</span>
            </button>
          </>
        )}

        {step === 'meet' && (
          <Meet
            colors={FIRST_COLORS.map(colorOf)}
            engine={engine}
            onReady={() => play(['red', 'yellow', 'red'])}
          />
        )}

        {step === 'play' && queue && (
          <Questions
            queue={queue.map(colorOf)}
            options={FIRST_COLORS.map(colorOf)}
            rainbow={colors}
            engine={engine}
            onDone={finished}
          />
        )}

        {step === 'prize' && (
          <Prize
            onPick={(id) => {
              onPrize(id);
              setPicked(id);
              go('home');
            }}
          />
        )}

        {step === 'home' && (
          <>
            <div className="fv-hello">
              <Melo size={78} wear={picked ? { ...wear, hat: picked } : wear} />
              <h1>You know {FIRST_COLORS.length} colors already!</h1>
            </div>
            <section className="fv-gift">
              <Present />
              <h2>Tomorrow: meet {cap(GIFT_COLOR)}</h2>
              <p>Come back and open it with Melo.</p>
            </section>
            <section className="fv-more fv-bottom">
              <h2>Want more today?</h2>
              <button className="fv-main" onClick={() => onDone('play')}>Play a short round</button>
              <button className="fv-quiet" onClick={() => onDone('home')}>See everything in PitchPop</button>
            </section>
          </>
        )}

      </main>
    </div>
  );
}

function Meet({ colors, engine, onReady }) {
  const [heard, setHeard] = useState([]);
  function hear(color) {
    newSound();
    engine.playChord(color.notes);
    setHeard((h) => [...new Set([...h, color.name])]);
    // The name once the chord has rung, never on top of it.
    later(() => speakColorName(color.name, { asColor: true }), 1100);
  }
  const ready = colors.every((c) => heard.includes(c.name));
  return (
    <>
      <h1>Every chord has a color</h1>
      <p>Tap each one to hear it.</p>
      <div className="fv-cards">
        {colors.map((c) => (
          <button key={c.name} style={{ background: c.hex, color: c.text }} onClick={() => hear(c)} aria-label={`Hear ${c.name}`}>
            <Icon name="speaker" size="30px" />
            <b>{cap(c.name)}</b>
            <span>{c.notes.map(noteLabel).join(' ')}</span>
          </button>
        ))}
      </div>
      {/* The questions need both sounds: wait until each has been heard. */}
      <button className="fv-main" disabled={!ready} onClick={onReady}>
        {ready ? 'I’m ready' : 'Tap both colors'}
      </button>
    </>
  );
}

// Easy questions: a wrong tap fades that color and plays the chord again,
// so every child gets there.
function Questions({ queue, options, rainbow, engine, onDone }) {
  const [at, setAt] = useState(0);
  const [out, setOut] = useState([]);
  const [solved, setSolved] = useState(false);
  const right = useRef(0);
  const color = queue[at];
  const last = at === queue.length - 1;
  const hear = () => {
    newSound();
    engine.playChord(color.notes);
  };
  function pick(c) {
    newSound();
    if (c.name === color.name) {
      if (!out.length) right.current += 1;
      setSolved(true);
      playCorrectChime();
      later(() => speakColorName(color.name, { asColor: true }), 450);
      return;
    }
    setOut((o) => [...o, c.name]);
    playWrongBuzz();
    later(() => engine.playChord(color.notes), 700);
  }
  function next() {
    if (last) return onDone(right.current);
    const upcoming = queue[at + 1];
    newSound();
    setAt(at + 1);
    setOut([]);
    setSolved(false);
    later(() => engine.playChord(upcoming.notes), 300);
    return undefined;
  }
  return (
    <>
      <div className="fv-dots" role="img" aria-label={`Question ${at + 1} of ${queue.length}`}>
        {queue.map((_, i) => (
          <i key={i} className={i < at || (i === at && solved) ? 'fv-dot-done' : i === at ? 'fv-dot-now' : ''} />
        ))}
      </div>
      <div className="fv-ask" aria-live="polite">
        <h1>{solved ? `Yes! That was ${cap(color.name)}.` : out.length ? 'Close! Listen once more.' : 'Which color is it?'}</h1>
        <p>{solved ? (last ? 'You finished them all.' : 'Great listening.') : 'Tap the rainbow, then pick.'}</p>
      </div>
      <button className="rainbow-play-wrap fv-rainbow" onClick={hear} aria-label="Hear the chord">
        <Rainbow colors={rainbow} activeName={null} visible pretty />
        <span className="rainbow-center-btn"><Icon name="speaker" size="28px" /></span>
      </button>
      {solved ? (
        <button className="fv-main fv-bottom" onClick={next}>
          {last ? 'Open your prize' : 'Next one'}
        </button>
      ) : (
        <div className="fv-options fv-bottom">
          {options.map((c) => (
            <button key={c.name} style={{ background: c.hex, color: c.text }} disabled={out.includes(c.name)} onClick={() => pick(c)}>
              {cap(c.name)}
            </button>
          ))}
        </div>
      )}
    </>
  );
}

function Prize({ onPick }) {
  const [id, setId] = useState(PRIZES[0].id);
  return (
    <>
      <h1>You did it! Pick a prize for Melo</h1>
      <div className="fv-center fv-grow">
        <Melo size={210} mood="cheer" wear={{ hat: id }} />
      </div>
      <div className="fv-prizes" role="group" aria-label="Prizes">
        {PRIZES.map((p) => (
          <button key={p.id} aria-pressed={id === p.id} onClick={() => setId(p.id)}>
            <svg viewBox={p.view} width="56" height="50" aria-hidden="true"><Hat id={p.id} /></svg>
            {p.name}
          </button>
        ))}
      </div>
      <button className="fv-main" onClick={() => onPick(id)}>Melo loves it</button>
    </>
  );
}

// The next day, in the app: Melo's present, with the next color inside.
export function MeloGift({ wear, onOpen, onLater }) {
  return (
    <div className="welcome-backdrop">
      <div className="welcome-card fv-giftcard" role="dialog" aria-labelledby="gift-title">
        <Present />
        <h2 id="gift-title">Melo has a present for you!</h2>
        <Melo size={70} wear={wear} />
        <p>There’s a new color inside.</p>
        <button className="fv-main" onClick={onOpen}>Open it</button>
        <button className="fv-quiet" onClick={onLater}>Later</button>
      </div>
    </div>
  );
}
