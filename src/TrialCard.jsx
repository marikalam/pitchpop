import { useEffect, useState } from 'react';
import { ownerRpc } from './cloud.js';

// For the owner (Settings -> Owner): the MathPop families in a free trial
// right now, soonest to end first: Apple's 7-day free trial (subscribed,
// nothing charged until it ends) or MathPop's own free week (older
// accounts). From mathpop_trial_families().
const day = (iso) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
function left(iso) {
  const d = Math.ceil((new Date(iso).getTime() - Date.now()) / 86400000);
  return d <= 0 ? 'ends today' : d === 1 ? '1 day left' : `${d} days left`;
}

export default function TrialCard() {
  const [rows, setRows] = useState(undefined);
  useEffect(() => {
    let live = true;
    ownerRpc('mathpop_trial_families').then((r) => live && setRows(r));
    return () => {
      live = false;
    };
  }, []);
  if (rows === undefined) return null;
  return (
    <section className="stats-card trial-card">
      <h3 className="stats-card-title">In a free trial now (MathPop) · {rows ? rows.length : '–'}</h3>
      {!rows ? (
        <p className="stats-empty">Couldn’t load the trials.</p>
      ) : rows.length === 0 ? (
        <p className="stats-empty">Nobody is in a free trial right now.</p>
      ) : (
        <ul className="trial-list">
          {rows.map((r) => (
            <li key={r.email} className="trial-row">
              <b>{r.name ? `${r.name} · ${r.email}` : r.email}</b>
              <span>
                {r.kind === 'apple' ? `Apple free week, then ${r.plan}` : 'Free week (no payment details)'} · {left(r.ends)} (ends {day(r.ends)})
              </span>
              <span>
                Started {day(r.started)} · {r.players} {r.players === 1 ? 'player' : 'players'}
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="stats-note">Apple free week: they subscribed and pay when it ends unless they cancel. PitchPop trials aren’t listed here yet.</p>
    </section>
  );
}
