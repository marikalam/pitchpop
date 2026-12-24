import { useEffect, useState } from 'react';
import { ownerRpc } from './cloud.js';

// For the owner's Stats (the same file in PitchPop and MathPop): which games
// and tools on the home page get tapped most, from anonymous taps
// (home_taps). `name` turns a tap's id into the name on the button.
const DAYS = [
  [7, '7 days'],
  [30, '30 days'],
  [365, 'All'],
];
const SHARED = { daily: 'Daily Math', madminute: 'Mad Minute' };

export default function HomeTaps({ app, name = (id) => id }) {
  const [days, setDays] = useState(30);
  const [data, setData] = useState(undefined);
  useEffect(() => {
    let live = true;
    setData(undefined);
    ownerRpc('home_tap_stats', { p_app: app, days }).then((d) => live && setData(d || null));
    return () => {
      live = false;
    };
  }, [app, days]);
  if (data === null) return null;
  const label = (id) => (id.startsWith('today:') ? `${name(id.slice(6))} (Today's practice)` : SHARED[id] || name(id));
  const rows = (data?.rows || []).map((r) => ({ label: label(r.target), value: r.taps, today: r.today }));
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <section className="stats-card">
      <h3 className="stats-card-title">Most tapped on the home page</h3>
      <div className="fam-filters">
        {DAYS.map(([d, text]) => (
          <button key={d} type="button" className={`fam-chip${days === d ? ' fam-chip-on' : ''}`} onClick={() => setDays(d)}>
            {text}
          </button>
        ))}
      </div>
      {data === undefined ? (
        <p className="stats-empty">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="stats-empty">No taps yet. They're counted from the next app update.</p>
      ) : (
        <ul className="stats-bars">
          {rows.map((r) => (
            <li key={r.label} className="stats-bar-row">
              <span className="stats-bar-label">{r.label}</span>
              <span className="stats-bar-track">
                <span className="stats-bar-fill" style={{ width: `${(r.value / max) * 100}%` }} />
              </span>
              <span className="stats-bar-value">
                {r.value}
                {r.today > 0 && <span className="stats-bar-note"> · {r.today} today</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="stats-note">Each tap on a game or tool, from every phone, tablet and the website. Anonymous: no names or devices.</p>
    </section>
  );
}
