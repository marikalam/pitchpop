import { useEffect, useState } from 'react';
import { pausePracticeNow, readPracticeTimer, resumePracticeNow, startPracticeNow } from './PracticeMode.jsx';
import { practiceElsewhere } from './livePractice.js';
import Icon from './Icon.jsx';

// A small pill in the header while a practice is on, so the timer stays in
// view on every screen (Practice Mode's other tabs too): a pulsing green
// dot, "Practicing" and the minutes while it runs, a coffee cup while it's
// on a break. Tapping it goes back to the timer. The
// timer lives in PracticeMode's saved state, so this just re-reads it.
export default function PracticeBadge({ onOpen }) {
  const [timer, setTimer] = useState(readPracticeTimer);

  useEffect(() => {
    const id = setInterval(() => setTimer(readPracticeTimer()), 1000);
    return () => clearInterval(id);
  }, []);

  if (timer.status !== 'running' && timer.status !== 'paused') return null;
  const running = timer.status === 'running';
  const label = `${running ? 'Practicing' : 'On a break'} · ${timer.minutes} min`;
  return (
    <button
      className={`practice-badge${running ? '' : ' practice-badge-paused'}`}
      onClick={onOpen}
      aria-label={`${running ? 'Practicing' : 'On a break'}, ${timer.minutes} minutes. Open the practice timer.`}
    >
      {running ? (
        <span className="practice-live-dot" aria-hidden="true" />
      ) : (
        <span aria-hidden="true"><Icon name="cup" /></span>
      )}
      {label}
    </button>
  );
}

// The home page's End practice button, while a practice is on: shows the
// minutes so far; tapping it ends the practice in Practice Mode (onEnd).
// Beside it, a round Pause / Resume button (nameOf gives the practicing
// player's name, for the Lock Screen timer).
export function EndPracticeButton({ onEnd, nameOf = () => '' }) {
  const [timer, setTimer] = useState(readPracticeTimer);

  useEffect(() => {
    const id = setInterval(() => setTimer(readPracticeTimer()), 1000);
    return () => clearInterval(id);
  }, []);

  if (timer.status !== 'running' && timer.status !== 'paused') return null;
  const running = timer.status === 'running';
  function togglePause() {
    if (running) pausePracticeNow(nameOf(timer.profileId));
    else resumePracticeNow(nameOf(timer.profileId));
    setTimer(readPracticeTimer());
  }
  return (
    <>
      <button
        className={`home-practice home-practice-pause${running ? '' : ' home-practice-paused'}`}
        onClick={togglePause}
        aria-label={running ? 'Pause practice' : 'Resume practice'}
      >
        {running ? (
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
            <rect x="3" y="2" width="3.6" height="12" rx="1.2" fill="#fff" />
            <rect x="9.4" y="2" width="3.6" height="12" rx="1.2" fill="#fff" />
          </svg>
        ) : (
          <span aria-hidden="true">{'▶\uFE0E'}</span>
        )}
      </button>
      <button className="home-practice home-practice-end" onClick={() => onEnd(timer.profileId)}>
        <span className="home-practice-icon" aria-hidden="true">
          {'■\uFE0E'}
        </span>
        End<span className="home-end-word"> practice</span> · {timer.minutes} min
      </button>
    </>
  );
}

// The header's practice buttons, on every screen: ▶ starts the practice
// timer right where the player is (no need to go to the home page first);
// while it runs, ⏸ pauses it and ▶ starts it counting again, and ■ ends it
// (App.jsx opens Practice Mode's end screen for that, so the minutes and
// the sticker are saved as usual).
export function HeaderPractice({ profile, nameOf = () => '' }) {
  const [timer, setTimer] = useState(readPracticeTimer);

  useEffect(() => {
    const refresh = () => setTimer(readPracticeTimer());
    const id = setInterval(refresh, 1000);
    window.addEventListener('pitchpop-practice-changed', refresh);
    return () => {
      clearInterval(id);
      window.removeEventListener('pitchpop-practice-changed', refresh);
    };
  }, []);

  const on = timer.status === 'running' || timer.status === 'paused';
  // Already practicing on another phone: that phone has the buttons.
  if (!on && (!profile || practiceElsewhere(profile))) return null;
  const running = timer.status === 'running';

  function playPause() {
    if (!on) startPracticeNow(profile);
    else if (running) pausePracticeNow(nameOf(timer.profileId));
    else resumePracticeNow(nameOf(timer.profileId));
    setTimer(readPracticeTimer());
  }

  return (
    <div className="head-practice">
      <button
        className={`head-practice-btn${running ? ' head-practice-running' : ''}`}
        onClick={playPause}
        aria-label={!on ? 'Start practice' : running ? 'Pause practice' : 'Resume practice'}
      >
        {running ? (
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <rect x="3" y="2" width="3.6" height="12" rx="1.2" fill="currentColor" />
            <rect x="9.4" y="2" width="3.6" height="12" rx="1.2" fill="currentColor" />
          </svg>
        ) : (
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <path d="M4 2.2v11.6a1 1 0 0 0 1.5.86l9.2-5.8a1 1 0 0 0 0-1.72L5.5 1.34A1 1 0 0 0 4 2.2z" fill="currentColor" />
          </svg>
        )}
      </button>
      {on && (
        <button
          className="head-practice-btn head-practice-stop"
          onClick={() => window.dispatchEvent(new CustomEvent('pitchpop-end-practice', { detail: timer.profileId }))}
          aria-label="End practice"
        >
          <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
            <rect x="2.5" y="2.5" width="11" height="11" rx="2" fill="currentColor" />
          </svg>
        </button>
      )}
    </div>
  );
}
