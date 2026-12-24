import { activityWhoNow, logTime } from './cloud.js';

// How long a child stays in each game or tool, for the owner's "What
// they've done" (the same file in PitchPop and MathPop). Counts only while
// the app is on screen; sent when they leave the screen or the app goes
// into the background. Under 5 seconds isn't sent.
let cur = null; // { what, who, start, secs }

function send() {
  if (!cur) return;
  if (cur.start) cur.secs += (Date.now() - cur.start) / 1000;
  cur.start = null;
  const secs = Math.round(Math.min(cur.secs, 4 * 3600));
  cur.secs = 0;
  if (secs >= 5) logTime(cur.what, secs, cur.who);
}

export function screenStart(what) {
  screenEnd();
  if (!what || what === 'home') return;
  cur = { what, who: activityWhoNow(), start: typeof document !== 'undefined' && document.hidden ? null : Date.now(), secs: 0 };
}

export function screenEnd() {
  send();
  cur = null;
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (!cur) return;
    if (document.hidden) send();
    else cur.start = Date.now();
  });
}
