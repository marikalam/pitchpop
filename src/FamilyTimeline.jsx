import { useEffect, useState } from 'react';
import { loadFamilyMinutes, loadFamilyTimeline } from './cloud.js';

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
  if (i.kind === 'sheet') return `Worksheet · ${i.correct ?? 0} of ${i.total ?? 0} right${i.secs ? ` · ${Math.round(i.secs)} sec` : ''}`;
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

export default function FamilyTimeline({ email, apps }) {
  const [app, setApp] = useState(apps[0]);
  const [items, setItems] = useState(undefined);
  const [time, setTime] = useState(null);
  useEffect(() => {
    let live = true;
    setItems(undefined);
    setTime(null);
    loadFamilyTimeline(email, app).then((r) => live && setItems(r));
    loadFamilyMinutes(email, app).then((r) => live && setTime(r));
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
        <ul className="ft-list">
          {items.map((i, n) => (
            <li key={n} className={`ft-item ft-${i.kind}`}>
              <small>{when(i.at)}{i.player ? ` · ${i.player}` : ''}</small>
              <span>{line(i)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
