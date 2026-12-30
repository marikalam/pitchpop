import { useEffect, useRef, useState } from 'react';
import { loadFirstVisit, saveFirstVisit } from './firstVisit.js';
import { later, newSound } from './soundBus.js';
import { playCorrectChime, playWrongBuzz, noteLabel } from './piano.js';
import { prewarmVoices, speakColorName } from './speech.js';
import { statHomeTap, statRoundDone } from './stats.js';
import { dayKey } from './streak.js';
import { plansOn } from './plan.js';
import { SoundNotice } from './SoundButton.jsx';
import Icon from './Icon.jsx';
import Melo, { Hat } from './Melo.jsx';
import Piano from './Piano.jsx';
import Rainbow from './Rainbow.jsx';

// A new family's first two minutes, before the account: Melo says hi, two
// colors, three easy questions, a prize for Melo to wear, then the
// grown-up is asked to make an account to keep it. Tomorrow a present with
// the next color is waiting. Families who come for the piano get the piano
// tools instead. What's happened is kept in firstVisit.js.
const FIRST_COLORS = ['red', 'yellow'];
export const GIFT_COLOR = 'blue';
const PRIZES = [
  { id: 'wizard', name: 'Wizard hat', view: '14 0 76 76' },
  { id: 'cap', name: 'Cool cap', view: '16 30 84 52' },
  { id: 'crown', name: 'Crown', view: '24 24 56 50' },
];
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// A short round from the colors met: shuffled, never three in a row.
function shortRound(names, total = 5) {
  const out = [];
  while (out.length < total) {
    const n = out.length;
    const ok = names.filter((c) => !(n >= 2 && out[n - 1] === c && out[n - 2] === c));
    out.push(ok[Math.floor(Math.random() * ok.length)]);
  }
  return out;
}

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

// `signedIn`: the account was just made; only the last screen is left.
// onAccount('sign-up' | 'sign-in', tool): to the account form, and what to
// open after. onGo('play' | 'home'): on to the app itself.
export default function FirstVisit({ engine, colors, signedIn = false, onAccount, onGo }) {
  const [visit, setVisit] = useState(loadFirstVisit);
  const [queue, setQueue] = useState(null);
  const [pianoOpen, setPianoOpen] = useState(false);
  const save = (changes) => setVisit(saveFirstVisit(changes));
  const go = (step) => {
    newSound();
    save({ step });
  };
  const colorOf = (name) => colors.find((c) => c.name === name);
  const step = signedIn ? 'home' : visit.step;
  const wear = { hat: visit.prize };

  // Closed part way through the questions: hear the colors again first.
  useEffect(() => {
    if (step === 'play' && !queue) save({ step: 'meet' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, queue]);

  function play(names) {
    newSound();
    setQueue(names);
    save({ step: 'play' });
  }

  function finished(right) {
    statRoundDone({ activity: 'first-visit', lang: 'en', correct: right, total: queue.length });
    const met = [...new Set([...visit.colors, ...queue])];
    const first = !visit.prize;
    newSound();
    save({ colors: met, day: visit.day || dayKey(), step: first ? 'prize' : met.length > visit.colors.length ? 'save' : 'home' });
  }

  if (pianoOpen) {
    return <Piano engine={engine} onClose={() => setPianoOpen(false)} />;
  }

  const giftToday = !signedIn && visit.day && visit.day < dayKey() && !visit.colors.includes(GIFT_COLOR);
  const giftLater = visit.day && !giftToday && !visit.colors.includes(GIFT_COLOR);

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
                go('piano');
              }}
            >
              <span className="fv-choice-art fv-choice-keys"><Icon name="keys" size="52px" /></span>
              <span><b>Practice piano</b>Piano, practice timer and scales.</span>
            </button>
            <button className="fv-quiet fv-bottom" onClick={() => onAccount('sign-in')}>
              I already have an account
            </button>
          </>
        )}

        {step === 'meet' && (
          <Meet
            colors={(giftToday ? [GIFT_COLOR] : FIRST_COLORS).map(colorOf)}
            engine={engine}
            onReady={() => play(giftToday ? [GIFT_COLOR, 'red', 'yellow', GIFT_COLOR] : ['red', 'yellow', 'red'])}
          />
        )}

        {step === 'play' && queue && (
          <Questions
            key={queue.join()}
            queue={queue.map(colorOf)}
            options={['red', 'yellow', GIFT_COLOR].filter((n) => queue.includes(n) || visit.colors.includes(n)).map(colorOf)}
            rainbow={colors}
            engine={engine}
            prize={!visit.prize}
            onDone={finished}
          />
        )}

        {step === 'prize' && (
          <Prize
            onPick={(id) => {
              newSound();
              save({ prize: id, step: 'save' });
            }}
          />
        )}

        {step === 'save' && (
          <>
            <div className="fv-center fv-grow">
              <Melo size={170} wear={wear} />
              <h1>Grown-ups: keep Melo’s prize</h1>
              <p>A free family account saves prizes and progress on all your phones and tablets.</p>
            </div>
            <button className="fv-main" onClick={() => statHomeTap('first:account') || onAccount('sign-up')}>
              Create a free account
            </button>
            <button className="fv-quiet" onClick={() => statHomeTap('first:not-now') || go('home')}>
              Not now
            </button>
          </>
        )}

        {step === 'home' && (
          <>
            <div className="fv-hello">
              <Melo size={78} wear={wear} />
              <h1>You know {visit.colors.length} colors already!</h1>
            </div>
            {(giftToday || giftLater) && (
              <section className="fv-gift">
                <Present />
                <h2>{giftToday ? 'Your present is ready!' : `Tomorrow: meet ${cap(GIFT_COLOR)}`}</h2>
                {giftToday ? (
                  <button className="fv-main fv-main-light" onClick={() => go('meet')}>Open it</button>
                ) : (
                  <p>Come back and open it with Melo.</p>
                )}
              </section>
            )}
            {!giftToday && (
              <section className="fv-more fv-bottom">
                <h2>Want more today?</h2>
                <button className="fv-main" onClick={() => (signedIn ? onGo('play') : play(shortRound(visit.colors)))}>
                  Play a short round
                </button>
                {signedIn ? (
                  <button className="fv-quiet" onClick={() => onGo('home')}>See everything in PitchPop</button>
                ) : (
                  <button className="fv-quiet" onClick={() => go('piano')}>Try the piano tools</button>
                )}
              </section>
            )}
            {!signedIn && (
              <button className="fv-quiet" onClick={() => onAccount('sign-up')}>
                Create a free account
              </button>
            )}
          </>
        )}

        {step === 'piano' && (
          <>
            <h1 className="fv-left">Ready to practice?</h1>
            <section className="fv-tip">
              <Melo size={72} mood="cheer" wear={wear} />
              <p>Practice 5 minutes and Melo gives you a sticker.</p>
            </section>
            <button className="fv-tool" onClick={() => setPianoOpen(true)}>
              <span><b>Piano</b>Play the keys and hear each note.</span>
            </button>
            <button className="fv-tool" onClick={() => onAccount('sign-up', 'practice')}>
              <span><b>Practice timer</b>Counts your minutes at the piano.</span>
              <em>Free account</em>
            </button>
            <button className="fv-tool" onClick={() => onAccount('sign-up', 'scales')}>
              <span><b>Scales</b>Every key, with fingers shown.</span>
              <em>{plansOn() ? 'Family plan' : 'Free account'}</em>
            </button>
            <div className="fv-bottom fv-stack">
              <button className="fv-main" onClick={() => go(visit.prize ? 'home' : 'meet')}>Try the color game</button>
              <button className="fv-quiet" onClick={() => onAccount('sign-in')}>I already have an account</button>
            </div>
          </>
        )}
      </main>
    </div>
  );
}

function Meet({ colors, engine, onReady }) {
  const [heard, setHeard] = useState([]);
  const one = colors.length === 1;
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
      <h1>{one ? `Meet ${cap(colors[0].name)}!` : 'Every chord has a color'}</h1>
      <p>{one ? 'Tap to hear it.' : 'Tap each one to hear it.'}</p>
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
        {ready ? 'I’m ready' : one ? 'Tap the color' : 'Tap both colors'}
      </button>
    </>
  );
}

// Easy questions: a wrong tap fades that color and plays the chord again,
// so every child gets there.
function Questions({ queue, options, rainbow, engine, prize, onDone }) {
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
          {!last ? 'Next one' : prize ? 'Open your prize' : 'All done!'}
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
