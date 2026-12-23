import { useEffect, useState } from 'react';
import { loadFamilyTimeline } from './cloud.js';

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
  madminute: 'Mad Minute',
};
function pretty(what = '') {
  if (NAMES[what]) return NAMES[what];
  const game = what.startsWith('game-');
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
const when = (at) =>
  new Date(at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

export default function FamilyTimeline({ email, apps }) {
  const [app, setApp] = useState(apps[0]);
  const [items, setItems] = useState(undefined);
  useEffect(() => {
    let live = true;
    setItems(undefined);
    loadFamilyTimeline(email, app).then((r) => live && setItems(r));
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
