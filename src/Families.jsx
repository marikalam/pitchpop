import { useEffect, useMemo, useState } from 'react';
import { loadFamilyAccounts, ownerRpc, setPlusGift } from './cloud.js';
import { isHawaii, placeName } from './area.js';
import FamilyTimeline from './FamilyTimeline.jsx';
import './families.css';

// For the owner, on the Stats page of both apps (the same file in PitchPop
// and MathPop): every family account once, for both apps together. Each
// row: who they are, their players, their town, how often they play, and
// whether they pay. Tap a family for its details and what they've done.
const DEVICE = { iphone: 'iPhone', ipad: 'iPad', web: 'Website' };
const LEVELS = [
  ['hot', 'Plays a lot'],
  ['warm', 'Played in the last 2 weeks'],
  ['cold', 'Not lately'],
  ['none', 'Never played'],
];
const RANK = { hot: 0, warm: 1, cold: 2, none: 3 };
// Each app's plan right now (mathpop_plan_status, pitchpop_plan_status):
// a badge for each app the family uses, and filters for this app's.
const APP_NAME = { mathpop: 'MathPop', pitchpop: 'PitchPop' };
const PLANS = [
  ['trial', 'Trial'],
  ['paid', 'Paying'],
  ['gift', 'Free gift'],
  ['founder', 'Free (founder)'],
  ['none', 'No plan'],
];
const PLAN_NAME = Object.fromEntries(PLANS);
function left(iso) {
  const d = Math.ceil((Date.parse(iso) - Date.now()) / 86400000);
  return d <= 0 ? 'ends today' : d === 1 ? '1 day left' : `${d} days left`;
}
function planText(app, p) {
  const mp = app === 'mathpop';
  if (p.status === 'trial') return `Trial · ${left(p.ends)}`;
  if (p.status === 'paid') return mp ? `Plus · ${p.plan}` : `Paying · ${p.plan}`;
  if (p.status === 'gift') return mp ? 'Plus free (gift)' : 'Free (gift)';
  if (p.status === 'founder') return mp ? 'Plus free (founder)' : 'Free (founder)';
  if (p.status === 'none' && p.lapsed) return mp ? 'No Plus (stopped paying)' : 'No plan (stopped paying)';
  return mp ? 'No Plus' : 'No plan';
}
const loadPlans = () =>
  Promise.all([ownerRpc('mathpop_plan_status'), ownerRpc('pitchpop_plan_status')]).then(([mathpop, pitchpop]) => ({ mathpop: mathpop || {}, pitchpop: pitchpop || {} }));

const daysAgo = (iso) => (iso ? (Date.now() - Date.parse(iso)) / 86400000 : Infinity);
function level(last, week) {
  if (!last) return 'none';
  const d = daysAgo(last);
  if (d <= 3 && week >= 5) return 'hot';
  if (d <= 14) return 'warm';
  return 'cold';
}
const ppWeek = (f) => (f?.players || []).reduce((n, p) => n + (p.rounds7 || 0) + Math.round((p.minutes7 || 0) / 10), 0);
const mpWeek = (f) => (f?.players || []).reduce((n, p) => n + (p.rounds7 || 0) + (p.sheets7 || 0), 0);
const latest = (...isos) => isos.filter(Boolean).sort().pop() || null;

function shortDate(iso) {
  return iso ? new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '';
}
function ago(iso) {
  if (!iso) return 'never';
  const d = Math.floor(daysAgo(iso));
  if (d <= 0) return 'today';
  if (d === 1) return 'yesterday';
  if (d < 30) return `${d} days ago`;
  return shortDate(iso);
}
const mins = (m) => (m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m || 0} min`);

function PlayerLines({ app, family }) {
  if (!family) return <p className="fam-none">Not playing {app === 'pitchpop' ? 'PitchPop' : 'MathPop'} yet.</p>;
  const pl = family.place;
  return (
    <>
      <p className="fam-device">
        {pl?.platform ? DEVICE[pl.platform] || pl.platform : 'Device not known yet'}
        {pl?.version ? ` · version ${pl.version}` : ''}
      </p>
      <ul className="fam-players">
        {family.players.map((p, i) => (
          <li key={i}>
            <b>{p.name}</b>
            {app === 'pitchpop' ? (
              <span>
                {p.rounds} rounds{p.answered ? ` · ${Math.round((p.correct / p.answered) * 100)}% right` : ''} · practice {mins(p.minutes)} · {p.daysPlayed} days · {p.stickers} stickers
              </span>
            ) : (
              <span>
                {p.sheets} sheets · {p.rounds} rounds · {p.games} games{p.answered ? ` · ${Math.round((p.correct / p.answered) * 100)}% right` : ''} · {p.daysPlayed} days
              </span>
            )}
            <small>Last played {ago(p.lastActive)}</small>
          </li>
        ))}
      </ul>
    </>
  );
}

export default function Families({ app }) {
  const [data, setData] = useState(undefined);
  const [find, setFind] = useState('');
  const [only, setOnly] = useState('all');
  const [open, setOpen] = useState(null);
  const [busy, setBusy] = useState(null);
  useEffect(() => {
    let live = true;
    Promise.all([loadFamilyAccounts(), ownerRpc('pitchpop_family_stats'), ownerRpc('mathpop_family_stats'), loadPlans()]).then(([accounts, pp, mp, plans]) => {
      if (live) setData(accounts ? { accounts, pp: pp || [], mp: mp || [], plans } : null);
    });
    return () => {
      live = false;
    };
  }, []);

  const rows = useMemo(() => {
    if (!data) return [];
    const ppBy = Object.fromEntries(data.pp.map((f) => [f.email, f]));
    const mpBy = Object.fromEntries(data.mp.map((f) => [f.email, f]));
    return data.accounts.map((a) => {
      const pp = ppBy[a.email];
      const mp = mpBy[a.email];
      const last = latest(pp?.lastActive, mp?.lastActive);
      const lv = [level(pp?.lastActive, ppWeek(pp)), level(mp?.lastActive, mpWeek(mp))].sort((x, y) => RANK[x] - RANK[y])[0];
      const players = [...new Set([...(a.pitchpop_players || []), ...(a.mathpop_players || [])])];
      const place = placeName({ city: a.city, cityRegion: a.city_region, timeZone: a.time_zone, region: a.region });
      const paying = a.mathpop_paid_until && new Date(a.mathpop_paid_until) > new Date();
      const apps = [pp || a.pitchpop_players?.length ? 'PitchPop' : null, mp || a.mathpop_players?.length ? 'MathPop' : null].filter(Boolean);
      const key = String(a.email || '').toLowerCase();
      const plans = { mathpop: data.plans.mathpop[key] || null, pitchpop: data.plans.pitchpop[key] || null };
      // Badges for the apps they use (none yet: this app's).
      const planApps = ['pitchpop', 'mathpop'].filter((x) => apps.includes(APP_NAME[x]) && plans[x]);
      if (!planApps.length && plans[app]) planApps.push(app);
      return { a, pp, mp, last, level: lv, players, place, paying, apps, plans, planApps, plan: plans[app] };
    });
  }, [data]);

  const counts = useMemo(
    () => Object.fromEntries([...LEVELS.map(([k]) => [k, rows.filter((r) => r.level === k).length]), ...PLANS.map(([k]) => [`plan-${k}`, rows.filter((r) => r.plan?.status === k).length])]),
    [rows],
  );
  // Give or take back a free plan (plus_gifts), then refresh the badges.
  async function gift(r, app, give) {
    setBusy(`${r.a.id}:${app}`);
    if (await setPlusGift(r.a.id, app, give)) {
      const plans = await loadPlans();
      setData((d) => ({ ...d, plans, accounts: d.accounts.map((x) => (x.id === r.a.id ? { ...x, [`${app}_gift`]: give } : x)) }));
    }
    setBusy(null);
  }
  const shown = useMemo(() => {
    const q = find.trim().toLowerCase();
    return rows
      .filter((r) => only === 'all' || (only === 'hawaii' ? isHawaii(r.a.time_zone) || /hawaii/i.test(r.a.city_region || '') : only.startsWith('plan-') ? r.plan?.status === only.slice(5) : r.level === only))
      .filter((r) => !q || `${r.a.email} ${r.a.name || ''} ${r.players.join(' ')} ${r.place || ''}`.toLowerCase().includes(q))
      .sort((x, y) => (y.a.created_at || '').localeCompare(x.a.created_at || ''));
  }, [rows, find, only]);

  if (data === undefined) return <section className="stats-card fam-card"><h3 className="stats-card-title">Families</h3><p className="fam-none">Loading…</p></section>;
  if (data === null) return null;
  const hawaii = rows.filter((r) => isHawaii(r.a.time_zone) || /hawaii/i.test(r.a.city_region || '')).length;

  return (
    <section className="stats-card fam-card">
      <h3 className="stats-card-title">Families ({rows.length})</h3>
      <p className="fam-note">Every family account once, for PitchPop and MathPop together, newest first. Tap a family to see its players and what they've done.</p>
      <input className="fam-find" type="search" placeholder="Search name, email, player or town" value={find} onChange={(e) => setFind(e.target.value)} aria-label="Search families" />
      <div className="fam-filters">
        <button type="button" className={`fam-chip${only === 'all' ? ' fam-chip-on' : ''}`} onClick={() => setOpen(null) || setOnly('all')}>
          All {rows.length}
        </button>
        {LEVELS.map(([k, label]) => (
          <button key={k} type="button" className={`fam-chip fam-chip-${k}${only === k ? ' fam-chip-on' : ''}`} onClick={() => setOnly(only === k ? 'all' : k)}>
            <i aria-hidden="true" /> {label} {counts[k]}
          </button>
        ))}
        {Object.keys(data.plans[app]).length > 0 && (
          <span className="fam-filters-label">{APP_NAME[app]} plan:</span>
        )}
        {Object.keys(data.plans[app]).length > 0 &&
          PLANS.map(([k, label]) => (
            <button key={k} type="button" className={`fam-chip fam-plan-chip-${k}${only === `plan-${k}` ? ' fam-chip-on' : ''}`} onClick={() => setOnly(only === `plan-${k}` ? 'all' : `plan-${k}`)}>
              {label} {counts[`plan-${k}`]}
            </button>
          ))}
        {hawaii > 0 && (
          <button type="button" className={`fam-chip${only === 'hawaii' ? ' fam-chip-on' : ''}`} onClick={() => setOnly(only === 'hawaii' ? 'all' : 'hawaii')}>
            Hawaii {hawaii}
          </button>
        )}
      </div>
      <ul className="fam-list">
        {shown.map((r) => {
          const isOpen = open === r.a.id;
          return (
            <li key={r.a.id} className={`fam-row fam-${r.level}`}>
              <button type="button" className="fam-head" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : r.a.id)}>
                <span className="fam-top">
                  <i className="fam-dot" aria-hidden="true" />
                  <b>{r.a.name || r.a.email}</b>
                  {r.planApps.length > 0
                    ? r.planApps.map((x) => (
                        <em key={x} className={`fam-tag fam-plan fam-plan-${r.plans[x].status}`}>
                          {r.planApps.length > 1 || x !== app ? `${APP_NAME[x]}: ` : ''}
                          {planText(x, r.plans[x])}
                        </em>
                      ))
                    : r.paying && <em className="fam-tag fam-tag-pay">Paying</em>}
                  <span className="fam-caret" aria-hidden="true">{isOpen ? '−' : '+'}</span>
                </span>
                {r.a.name && <small className="fam-email">{r.a.email}</small>}
                {r.players.length > 0 && <small className="fam-kids">Players: {r.players.join(', ')}</small>}
                <small>
                  {[r.place, r.apps.join(' + ') || 'No players yet', `joined ${shortDate(r.a.created_at)}`, `played ${ago(r.last)}`].filter(Boolean).join(' · ')}
                </small>
              </button>
              {isOpen && (
                <div className="fam-details">
                  <div className="fam-gifts">
                    {[
                      ['mathpop', 'MathPop Plus'],
                      ['pitchpop', 'PitchPop Family'],
                    ].map(([app, name]) => {
                      const on = !!r.a[`${app}_gift`];
                      return (
                        <button key={app} type="button" className={`fam-gift${on ? ' fam-gift-on' : ''}`} disabled={busy === `${r.a.id}:${app}`} onClick={() => gift(r, app, !on)}>
                          {on ? `Take back free ${name}` : `Give ${name} free`}
                        </button>
                      );
                    })}
                  </div>
                  <h4>PitchPop</h4>
                  <PlayerLines app="pitchpop" family={r.pp} />
                  <h4>MathPop</h4>
                  <PlayerLines app="mathpop" family={r.mp} />
                  <h4>What they've done</h4>
                  <FamilyTimeline email={r.a.email} apps={app === 'mathpop' ? ['mathpop', 'pitchpop'] : ['pitchpop', 'mathpop']} />
                </div>
              )}
            </li>
          );
        })}
        {shown.length === 0 && <li className="fam-none">No families match.</li>}
      </ul>
    </section>
  );
}
