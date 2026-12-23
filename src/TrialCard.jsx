import { useEffect, useState } from 'react';
import { ownerRpc } from './cloud.js';

// For the owner (Settings -> Owner, the same file in MathPop and
// PitchPop): who's in a free trial right now in this app, soonest to end
// first. MathPop: Apple's 7-day free trial (subscribed, nothing charged
// until it ends) or MathPop's own free week (older accounts), from
// mathpop_trial_families(). PitchPop: Apple's free week, checked with
// Apple (pitchpop_paid; older versions reported it, pitchpop_plans), from
// pitchpop_trial_families(); and who's paying for PitchPop Family
// (pitchpop_paying_families), as MathPop's PayingCard does for Plus.
const NAMES = { mathpop: 'MathPop', pitchpop: 'PitchPop' };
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

function PayingList({ rows }) {
  if (!rows) return <p className="stats-empty">Couldn’t load who’s paying.</p>;
  if (rows.length === 0) return <p className="stats-empty">Nobody is paying yet.</p>;
  return (
    <ul className="trial-list">
      {rows.map((r) => (
        <li key={r.email} className="trial-row trial-row-paid">
          <b>{r.name ? `${r.name} · ${r.email}` : r.email}</b>
          <span>
            {r.plan}
            {r.started ? ` · since ${day(r.started)}` : ''}
            {r.ends ? ` · renews or ends ${day(r.ends)}` : ''}
          </span>
        </li>
      ))}
    </ul>
  );
}

export default function TrialCard({ app }) {
  const [trials, setTrials] = useState(undefined);
  const [paying, setPaying] = useState(undefined);
  useEffect(() => {
    let live = true;
    ownerRpc(`${app}_trial_families`).then((r) => live && setTrials(r));
    if (app === 'pitchpop') ownerRpc('pitchpop_paying_families').then((r) => live && setPaying(r));
    return () => {
      live = false;
    };
  }, [app]);
  if (trials === undefined) return null;
  return (
    <section className="stats-card trial-card">
      <h3 className="stats-card-title">
        In a free trial now ({NAMES[app]}) · {trials ? trials.length : '–'}
      </h3>
      <TrialList rows={trials} />
      {app === 'pitchpop' && paying !== undefined && (
        <>
          <h4 className="trial-app">Paying for PitchPop Family · {paying ? paying.length : '–'}</h4>
          <PayingList rows={paying} />
        </>
      )}
      <p className="stats-note">
        Apple free week: they subscribed and pay when it ends unless they cancel.
        {app === 'pitchpop' ? ' PitchPop trials and plans show once the family opens PitchPop 1.12 or later.' : ''}
      </p>
    </section>
  );
}
