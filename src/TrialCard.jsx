import { useEffect, useState } from 'react';
import { ownerRpc } from './cloud.js';

// For the owner (Settings -> Owner, the same file in MathPop and
// PitchPop): the families in a free trial right now, soonest to end first,
// for both apps. MathPop: Apple's 7-day free trial (subscribed, nothing
// charged until it ends) or MathPop's own free week (older accounts),
// from mathpop_trial_families(). PitchPop: Apple's free week, checked
// with Apple (pitchpop_paid; older versions reported it, pitchpop_plans),
// from pitchpop_trial_families().
const day = (iso) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
function left(iso) {
  const d = Math.ceil((new Date(iso).getTime() - Date.now()) / 86400000);
  return d <= 0 ? 'ends today' : d === 1 ? '1 day left' : `${d} days left`;
}

function TrialList({ rows }) {
  if (!rows) return <p className="stats-empty">Couldn’t load the trials.</p>;
  if (rows.length === 0) return <p className="stats-empty">Nobody is in a free trial right now.</p>;
  return (
    <ul className="trial-list">
      {rows.map((r) => (
        <li key={r.email} className="trial-row">
          <b>{r.name ? `${r.name} · ${r.email}` : r.email}</b>
          <span>
            {r.kind === 'apple' ? `Apple free week, then ${r.plan}` : 'Free week (no payment details)'} · {left(r.ends)} (ends {day(r.ends)})
            {r.renews === false ? ' · cancelled' : ''}
          </span>
          <span>
            Started {r.started ? day(r.started) : '–'}
            {r.players != null ? ` · ${r.players} ${r.players === 1 ? 'player' : 'players'}` : ''}
          </span>
        </li>
      ))}
    </ul>
  );
}

export default function TrialCard() {
  const [math, setMath] = useState(undefined);
  const [pitch, setPitch] = useState(undefined);
  useEffect(() => {
    let live = true;
    ownerRpc('mathpop_trial_families').then((r) => live && setMath(r));
    ownerRpc('pitchpop_trial_families').then((r) => live && setPitch(r));
    return () => {
      live = false;
    };
  }, []);
  if (math === undefined || pitch === undefined) return null;
  const n = (rows) => (rows ? rows.length : '–');
  return (
    <section className="stats-card trial-card">
      <h3 className="stats-card-title">In a free trial now · {n(math)} MathPop · {n(pitch)} PitchPop</h3>
      <h4 className="trial-app">MathPop · {n(math)}</h4>
      <TrialList rows={math} />
      <h4 className="trial-app">PitchPop · {n(pitch)}</h4>
      <TrialList rows={pitch} />
      <p className="stats-note">
        Apple free week: they subscribed and pay when it ends unless they cancel. PitchPop trials show once the family opens PitchPop 1.12 or later.
      </p>
    </section>
  );
}
