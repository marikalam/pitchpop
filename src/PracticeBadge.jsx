import { useEffect, useState } from 'react';
import { pausePracticeNow, readPracticeTimer, resumePracticeNow } from './PracticeMode.jsx';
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

