import { useEffect, useState } from 'react';
import { loadFamilyMinutes, loadFamilyTimeline, loadFamilyTimeLog } from './cloud.js';

// For the owner (Give Plus free list): what one family's children have done
// in PitchPop or MathPop, newest first: finished rounds, practice, sheets,
// and (from Dec 2026) the screens they opened.
const NAMES = {
  'color-test': 'Pitch Practice',
  twins: 'Color Twins',
  'note-twins': 'Note Twins',
  notespeller: 'NoteSpeller',
  noterush: 'Note Rush',
  'single-notes': 'Single notes',
  theory: 'Theory quiz',
  tots: 'Tiny Tots',
  practice: 'Piano practice',
  'daily-math': 'Daily math',
  daily: 'Daily Math',
  madminute: 'Mad Minute',
};
function pretty(what = '') {
  if (NAMES[what]) return NAMES[what];
  const game = what.startsWith('game-');
  if (what.startsWith('topic-')) return pretty(what.slice(6));
  const words = (game ? what.slice(5) : what)
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[-_]/g, ' ')
    .trim();
  const nice = words.charAt(0).toUpperCase() + words.slice(1);
  return game ? `Game: ${nice}` : nice;
}
function line(i) {
  if (i.kind === 'practice') return `Piano practice timer · ${i.minutes || 0} min`;
  if (i.kind === 'sheet') {
    const secs = i.secs ? ` · ${Math.round(i.secs)} sec` : '';
    // First try, and with second tries when that's more.
    if (i.first != null && i.first < (i.correct ?? 0)) return `Worksheet · ${i.first} of ${i.total ?? 0} right first try · ${i.correct} with second tries${secs}`;
    return `Worksheet · ${i.first ?? i.correct ?? 0} of ${i.total ?? 0} right${i.first != null ? ' first try' : ''}${secs}`;
  }
  if (i.kind === 'screen') return `Opened ${pretty(i.what)}`;
  const score = i.total ? ` · ${i.correct ?? 0} of ${i.total} right` : '';
  return `${pretty(i.what)}${score}`;
}
function mins(secs) {
  if (secs < 60) return `${Math.round(secs)} sec`;
  const m = Math.round(secs / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}
const when = (at) =>
  new Date(at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const clock = (t) => new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
const day = (t) => new Date(t).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });

// A new session starts after this long with nothing played.
const GAP = 15 * 60 * 1000;
// Sessions: each player's play, split where they stopped for a while.
// Each has its time in each game (from the time log), and what was
// finished and opened, newest first.
function sessions(items, times) {
  const ev = [];
  for (const i of items) {
    const end = new Date(i.at).getTime();
    const start = i.kind === 'sheet' && i.secs ? end - i.secs * 1000 : end;
    ev.push({ player: i.player || '', start, end, item: i });
  }
  for (const t of times || []) {
    const end = new Date(t.at).getTime();
    ev.push({ player: t.player || '', start: end - t.secs * 1000, end, time: t });
  }
  ev.sort((a, b) => a.start - b.start);
  const open = {};
  const out = [];
  for (const e of ev) {
    let s = open[e.player];
    if (!s || e.start > s.end + GAP) {
      s = { player: e.player, start: e.start, end: e.end, items: [], games: {}, secs: 0 };
      open[e.player] = s;
      out.push(s);
    }
    s.end = Math.max(s.end, e.end);
    if (e.item) s.items.push(e.item);
    else {
      s.games[e.time.what] = (s.games[e.time.what] || 0) + e.time.secs;
      s.secs += e.time.secs;
    }
  }
  for (const s of out) {
    s.items.reverse();
    if (!s.secs) s.secs = (s.end - s.start) / 1000;
    s.list = Object.entries(s.games).sort((a, b) => b[1] - a[1]);
    s.done = s.items.filter((i) => i.kind !== 'screen').length;
  }
  return out.sort((a, b) => b.end - a.end);
}

export default function FamilyTimeline({ email, apps }) {
  const [app, setApp] = useState(apps[0]);
  const [items, setItems] = useState(undefined);
  const [time, setTime] = useState(null);
  const [log, setLog] = useState(null);
  const [open, setOpen] = useState(null);
  useEffect(() => {
    let live = true;
    setItems(undefined);
    setTime(null);
    setLog(null);
    setOpen(null);
    loadFamilyTimeline(email, app).then((r) => live && setItems(r));
    loadFamilyMinutes(email, app).then((r) => live && setTime(r));
    loadFamilyTimeLog(email, app).then((r) => live && setLog(r || []));
    return () => {
      live = false;
    };
  }, [email, app]);
  return (
    <div className="ft">
      {apps.length > 1 && (
        <div className="ft-tabs">
          {apps.map((a) => (
            <button key={a} type="button" className={`ft-tab${a === app ? ' ft-tab-on' : ''}`} onClick={() => setApp(a)}>
              {a === 'pitchpop' ? 'PitchPop' : 'MathPop'}
            </button>
          ))}
        </div>
      )}
      {/* Time in each game or tool, all players together, most first. */}
      {time && time.length > 0 && (
        <div className="ft-time">
          <p className="ft-time-title">Time in each game</p>
          <ul className="ft-time-list">
            {time.map((t) => (
              <li key={t.what}>
                <span>{pretty(t.what)}</span>
                <b>{mins(t.secs)}</b>
                <small>
                  {t.times} {t.times === 1 ? 'time' : 'times'}
                </small>
              </li>
            ))}
          </ul>
        </div>
      )}
      {items === undefined ? (
        <p className="ft-note">Loading…</p>
      ) : !items ? (
        <p className="ft-note">Couldn&apos;t load. Try again when online.</p>
      ) : items.length === 0 ? (
        <p className="ft-note">Nothing played yet.</p>
      ) : (
        // One row a session: tap it for its minutes in each game and
        // everything done in it.
        <ul className="ft-list">
          {sessions(items, log).map((x) => {
            const k = `${x.player}-${x.start}`;
            const on = open === k;
            const what = x.list.slice(0, 3).map(([w]) => pretty(w).replace(/^Game: /, ''));
            return (
              <li key={k} className={`ft-session${on ? ' ft-session-on' : ''}`}>
                <button type="button" className="ft-session-head" aria-expanded={on} onClick={() => setOpen(on ? null : k)}>
                  <small>
                    {day(x.start)} · {clock(x.start)}
                    {x.end - x.start > 60000 ? `–${clock(x.end)}` : ''}
                    {x.player ? ` · ${x.player}` : ''}
                  </small>
                  <span>
                    {x.secs >= 1 && <b>{mins(x.secs)}</b>}
                    {x.done > 0 && `${x.secs >= 1 ? ' · ' : ''}${x.done} finished`}
                    {what.length > 0 && ` · ${what.join(', ')}${x.list.length > 3 ? '…' : ''}`}
                  </span>
                  <i aria-hidden="true">{on ? '▾' : '▸'}</i>
                </button>
                {on && (
                  <div className="ft-session-body">
                    {x.list.length > 0 && (
                      <ul className="ft-time-list">
                        {x.list.map(([w, secs]) => (
                          <li key={w}>
                            <span>{pretty(w)}</span>
                            <b>{mins(secs)}</b>
                          </li>
                        ))}
                      </ul>
                    )}
                    <ul className="ft-session-items">
                      {x.items.map((i, n) => (
                        <li key={n} className={`ft-item ft-${i.kind}`}>
                          <small>{clock(i.at)}</small>
                          <span>{line(i)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
