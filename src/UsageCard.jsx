import { useEffect, useState } from 'react';
import { ownerRpc } from './cloud.js';
import './ownerCards.css';

// Families ranked by how much they use PitchPop and MathPop, only for the
// owner (the server checks: owner_usage_ranking in
// supabase/pitchpop_payments.sql, PitchPop's repo). The same card is in
// MathPop and PitchPop (Settings -> Owner). Use = PitchPop practice minutes
// and rounds plus MathPop rounds, games and sheets; "This week" ranks by
// the last 7 days, "All time" by everything.
const SHOWN = 10;

function ago(iso) {
  if (!iso) return 'never';
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  return days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`;
}

function parts(f, week) {
  const p = f.pitchpop || {};
  const m = f.mathpop || {};
  const out = [];
  const min = week ? p.minutes7 : p.minutes;
  const pr = week ? p.rounds7 : p.rounds;
  const mr = week ? m.rounds7 : m.rounds;
  if (min || pr) out.push(`PitchPop ${min ? `${min} min` : ''}${min && pr ? ', ' : ''}${pr ? `${pr} rounds` : ''}`);
  if (mr) out.push(`MathPop ${mr} rounds`);
  return out.join(' · ') || 'No use yet';
}

export default function UsageCard() {
  const [rows, setRows] = useState(undefined);
  const [week, setWeek] = useState(true);
  const [all, setAll] = useState(false);
  useEffect(() => {
    ownerRpc('owner_usage_ranking').then((d) => setRows(d));
  }, []);
  const key = week ? 'score7' : 'score';
  const ranked = (rows || []).filter((f) => f[key] > 0).sort((a, b) => b[key] - a[key] || b.score - a.score);
  const shown = all ? ranked : ranked.slice(0, SHOWN);
  return (
    <section className="stats-card pay-card">
      <div className="pay-head">
        <h3 className="stats-card-title">Top families</h3>
        <span className="plan-tabs" role="tablist" aria-label="When">
          {[
            [true, 'This week'],
            [false, 'All time'],
          ].map(([w, name]) => (
            <button key={name} type="button" role="tab" aria-selected={week === w} className={`pay-btn${week === w ? ' plan-tab-on' : ''}`} onClick={() => setWeek(w)}>
              {name}
            </button>
          ))}
        </span>
      </div>
      {rows === undefined ? (
        <p className="pay-meta">Loading…</p>
      ) : rows === null ? (
        <p className="pay-meta">Couldn’t load. Check the internet and try again.</p>
      ) : !ranked.length ? (
        <p className="pay-meta">{week ? 'Nobody has played this week yet.' : 'Nobody has played yet.'}</p>
      ) : (
        <>
          <p className="pay-meta">
            {ranked.length} of {rows.length} families played {week ? 'in the last 7 days' : 'so far'}. Ranked by PitchPop minutes and rounds plus MathPop rounds.
          </p>
          <ol className="pay-list">
            {shown.map((f, i) => (
              <li key={f.email} className="pay-row">
                <span className="pay-email">
                  <span className="usage-rank">{i + 1}</span>
                  {f.email}
                </span>
                <span className="pay-meta">{parts(f, week)}</span>
                <span className="pay-meta">
                  {f.players} {f.players === 1 ? 'player' : 'players'} · last played {ago(f.lastActive)}
                </span>
              </li>
            ))}
          </ol>
          {ranked.length > SHOWN && (
            <button type="button" className="pay-link" onClick={() => setAll(!all)}>
              {all ? 'Show top 10' : `Show all ${ranked.length}`}
            </button>
          )}
        </>
      )}
    </section>
  );
}
