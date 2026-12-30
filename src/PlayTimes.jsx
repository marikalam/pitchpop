import { useEffect, useState } from 'react';
import { loadMyPlayTimes } from './cloud.js';

// Settings > Play times: when each player played, in MathPop and PitchPop
// (the same family account), grouped into sessions, newest first. Tap a
// session for its minutes in each game.
const NAMES = {
  daily: 'Daily Math',
  closet: "Pip's Closet",
  project: "Pip's projects",
  island: "Pip's Island",
  pipworld: "Pip's World",
  'play-question': 'Pitch Practice',
  'play-feedback': 'Pitch Practice',
  'play-complete': 'Pitch Practice',
  'play-singles': 'Single notes',
  'play-listen': 'Pitch Practice',
  'play-relisten': 'Pitch Practice',
  'play-twins': 'Color Twins',
  noterush: 'Note Rush',
  notespeller: 'NoteSpeller',
  singlenotes: 'Single notes',
  notetwins: 'Note Twins',
  twins: 'Color Twins',
  theory: 'Theory quiz',
  practice: 'Piano practice',
  scales: 'Scales',
  explore: 'Explore',
  stickers: 'Stickers',
  piano: 'Piano',
  sheets: 'Sheet music',
  hanon: 'Hanon',
  world: 'World',
};
function pretty(what = '') {
  if (NAMES[what]) return NAMES[what];
  const w = (what.startsWith('game-') ? what.slice(5) : what)
    .replace(/([a-z])([A-Z0-9])/g, '$1 $2')
    .replace(/[-_]/g, ' ')
    .trim();
  return w.charAt(0).toUpperCase() + w.slice(1);
}
function mins(secs) {
  if (secs < 60) return `${Math.round(secs)} sec`;
  const m = Math.round(secs / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}
const clock = (t) => new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
const dayName = (t) => {
  const d = new Date(t);
  const today = new Date();
  const y = new Date(Date.now() - 864e5);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === y.toDateString()) return 'Yesterday';
  return d.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
};
const APP = { mathpop: 'MathPop', pitchpop: 'PitchPop' };

// A new session after 15 minutes with nothing played.
const GAP = 15 * 60 * 1000;
function sessions(rows) {
  const ev = rows
    .map((r) => {
      const end = new Date(r.at).getTime();
      return { ...r, end, start: end - r.secs * 1000 };
    })
    .sort((a, b) => a.start - b.start);
  const open = {};
  const out = [];
  for (const e of ev) {
    let s = open[e.player];
    if (!s || e.start > s.end + GAP) {
      s = { player: e.player, start: e.start, end: e.end, secs: 0, apps: {}, games: {} };
      open[e.player] = s;
      out.push(s);
    }
    s.end = Math.max(s.end, e.end);
    s.secs += e.secs;
    s.apps[e.app] = (s.apps[e.app] || 0) + e.secs;
    const k = `${e.app}|${pretty(e.what)}`;
    s.games[k] = (s.games[k] || 0) + e.secs;
  }
  return out.sort((a, b) => b.end - a.end);
}

export default function PlayTimes({ signedIn, onSignIn }) {
  const [rows, setRows] = useState(undefined);
  const [open, setOpen] = useState(null);
  useEffect(() => {
    if (!signedIn) return undefined;
    let live = true;
    loadMyPlayTimes().then((r) => live && setRows(r));
    return () => {
      live = false;
    };
  }, [signedIn]);
  if (!signedIn) {
    return (
      <div className="plt-box">
        <p className="plt-note">Sign in to see when each player played, in MathPop and PitchPop.</p>
        {onSignIn && (
          <button type="button" className="plt-signin" onClick={onSignIn}>
            Sign in
          </button>
        )}
      </div>
    );
  }
  if (rows === undefined) return <p className="plt-note">Loading…</p>;
  if (!rows) return <p className="plt-note">Couldn&apos;t load. Try again when online.</p>;
  const list = sessions(rows);
  if (!list.length) return <p className="plt-note">No play in the last 3 weeks yet.</p>;
  let lastDay = '';
  return (
    <div className="plt-box">
      <p className="plt-note">The last 3 weeks, in MathPop and PitchPop. Tap one to see each game.</p>
      <ul className="plt-list">
        {list.map((s) => {
          const k = `${s.player}-${s.start}`;
          const on = open === k;
          const d = dayName(s.start);
          const head = d !== lastDay;
          lastDay = d;
          const apps = Object.entries(s.apps).sort((a, b) => b[1] - a[1]);
          return [
            head && (
              <li key={`d-${k}`} className="plt-day">
                {d}
              </li>
            ),
            <li key={k} className={`plt-session${on ? ' plt-session-on' : ''}`}>
              <button type="button" className="plt-head" aria-expanded={on} onClick={() => setOpen(on ? null : k)}>
                <span className="plt-when">
                  {clock(s.start)}
                  {s.end - s.start > 60000 ? ` – ${clock(s.end)}` : ''}
                </span>
                <span className="plt-who">
                  {s.player && <b>{s.player}</b>} {mins(s.secs)}
                </span>
                <span className="plt-apps">
                  {apps.map(([a, secs]) => (
                    <span key={a} className={`plt-app plt-app-${a}`}>
                      {APP[a] || a}
                      {apps.length > 1 ? ` ${mins(secs)}` : ''}
                    </span>
                  ))}
                </span>
                <i aria-hidden="true">{on ? '▾' : '▸'}</i>
              </button>
              {on && (
                <ul className="plt-games">
                  {Object.entries(s.games)
                    .sort((a, b) => b[1] - a[1])
                    .map(([g, secs]) => {
                      const [a, name] = g.split('|');
                      return (
                        <li key={g}>
                          <span>
                            {name}
                            {apps.length > 1 && <small> · {APP[a] || a}</small>}
                          </span>
                          <b>{mins(secs)}</b>
                        </li>
                      );
                    })}
                </ul>
              )}
            </li>,
          ];
        })}
      </ul>
    </div>
  );
}
