import { useEffect, useMemo, useState } from 'react';
import { loadFamilyAccounts, ownerRpc, setPlusGift } from './cloud.js';
import { isHawaii, placeName } from './area.js';
import FamilyTimeline from './FamilyTimeline.jsx';
import { startViewAs } from './viewAs.js';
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

// Roughly where a player is. MathPop: the furthest Daily Math step (56
// steps, preschool to 4th grade, as in dailyMath.js gradeOfStep), else the
// grade they were set up with. PitchPop: the chord colors they've learned.
const GRADE = { p: 'preschool', k: 'kindergarten', 1: '1st grade', 2: '2nd grade', 3: '3rd grade', 4: '4th grade' };
const stepGrade = (n) => (n < 11 ? 'p' : n < 16 ? 'k' : n < 26 ? '1' : n < 36 ? '2' : n < 50 ? '3' : '4');
function levelText(app, p, stepName) {
  if (app === 'pitchpop') {
    const c = Array.isArray(p.colors) ? p.colors : [];
    if (!c.length) return null;
    return `${c.length} ${c.length === 1 ? 'color' : 'colors'} learned · newest: ${c[c.length - 1]}`;
  }
  if (Number.isFinite(p.step)) {
    const name = stepName ? `: ${stepName(p.step)}` : '';
    return `Daily Math step ${p.step + 1} of 56${name} · like ${GRADE[stepGrade(p.step)]}`;
  }
  return GRADE[p.grade] ? `Set up for ${GRADE[p.grade]} · no Daily Math sheets yet` : null;
}

function PlayerLines({ app, family, stepName }) {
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
            {levelText(app, p, stepName) && <em className="fam-level">Level: {levelText(app, p, stepName)}</em>}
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

export default function Families({ app, stepName }) {
  const [data, setData] = useState(undefined);
  const [find, setFind] = useState('');
  const [only, setOnly] = useState('all');
  const [open, setOpen] = useState(null);
  const [busy, setBusy] = useState(null);
  // Newest sign-up first, or whoever played most recently first.
  const [sort, setSort] = useState('signup');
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
    // Only this app's families: those with players in it, or (no players
    // yet) who signed up in it. Everything below is about this app only.
    const rows = data.accounts.map((a) => {
      const pp = app === 'pitchpop' ? ppBy[a.email] : null;
      const mp = app === 'mathpop' ? mpBy[a.email] : null;
      const last = latest(pp?.lastActive, mp?.lastActive);
      const lv = app === 'pitchpop' ? level(pp?.lastActive, ppWeek(pp)) : level(mp?.lastActive, mpWeek(mp));
      const players = a[`${app}_players`] || [];
      const place = placeName({ city: a.city, cityRegion: a.city_region, timeZone: a.time_zone, region: a.region });
      const paying = !a.mathpop_trial && a.mathpop_paid_until && new Date(a.mathpop_paid_until) > new Date();
      const key = String(a.email || '').toLowerCase();
      const signup = data.plans.mathpop[key]?.signup || data.plans.pitchpop[key]?.signup;
      const other = app === 'pitchpop' ? mpBy[a.email] || a.mathpop_players?.length : ppBy[a.email] || a.pitchpop_players?.length;
      const mine = !!(pp || mp || players.length) || (!other && (signup || 'pitchpop') === app);
      return { a, pp, mp, last, level: lv, players, place, paying: app === 'mathpop' && paying, mine, plan: data.plans[app][key] || null };
    });
    return rows.filter((r) => r.mine);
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
      .filter((r) => !q || `${r.a.email} ${r.a.name || ''} ${r.players.join(' ')} ${r.place || ''} ${r.a.heard || ''} ${r.a.device || ''}`.toLowerCase().includes(q))
      .sort((x, y) => (sort === 'played' ? (y.last || '').localeCompare(x.last || '') : 0) || (y.a.created_at || '').localeCompare(x.a.created_at || ''));
  }, [rows, find, only, sort]);

  if (data === undefined) return <section className="stats-card fam-card"><h3 className="stats-card-title">Families</h3><p className="fam-none">Loading…</p></section>;
  if (data === null) return null;
  const hawaii = rows.filter((r) => isHawaii(r.a.time_zone) || /hawaii/i.test(r.a.city_region || '')).length;

  return (
    <section className="stats-card fam-card">
      <h3 className="stats-card-title">Families ({rows.length})</h3>
      <p className="fam-note">Every {APP_NAME[app]} family, {sort === 'played' ? 'most recently played first' : 'newest sign-up first'}. Tap a family to see its players and what they've done.</p>
      {(() => {
        const n = {};
        rows.forEach((r) => r.a.heard && (n[r.a.heard.replace(/^Other: .*/, 'Other')] = (n[r.a.heard.replace(/^Other: .*/, 'Other')] || 0) + 1));
        const top = Object.entries(n).sort((x, y) => y[1] - x[1]);
        return top.length > 0 && (
          <p className="fam-heard">
            <b>How families found you:</b> {top.map(([k, c]) => `${k} ${c}`).join(' · ')}
          </p>
        );
      })()}
      <input className="fam-find" type="search" placeholder="Search name, email, player or town" value={find} onChange={(e) => setFind(e.target.value)} aria-label="Search families" />
      <div className="fam-sort" role="group" aria-label="Sort families">
        <span className="fam-filters-label">Sort:</span>
        <button type="button" className={`fam-chip${sort === 'signup' ? ' fam-chip-on' : ''}`} aria-pressed={sort === 'signup'} onClick={() => setSort('signup')}>
          Newest sign-up
        </button>
        <button type="button" className={`fam-chip${sort === 'played' ? ' fam-chip-on' : ''}`} aria-pressed={sort === 'played'} onClick={() => setSort('played')}>
          Last played
        </button>
      </div>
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
                  {r.plan ? (
                    <em className={`fam-tag fam-plan fam-plan-${r.plan.status}`}>{planText(app, r.plan)}</em>
                  ) : (
                    r.paying && <em className="fam-tag fam-tag-pay">Paying</em>
                  )}
                  <span className="fam-caret" aria-hidden="true">{isOpen ? '−' : '+'}</span>
                </span>
                {r.a.name && <small className="fam-email">{r.a.email}</small>}
                {r.players.length > 0 && <small className="fam-kids">Players: {r.players.join(', ')}</small>}
                <small>
                  {[r.place, r.players.length ? null : 'No players yet', `joined ${shortDate(r.a.created_at)}`, `played ${ago(r.last)}`].filter(Boolean).join(' · ')}
                </small>
              </button>
              {isOpen && (
                <div className="fam-details">
                  {/* See the app the way this family does (nothing saved). */}
                  <button type="button" className="fam-view-as" onClick={() => startViewAs(r.a)}>
                    View the app as this family
                  </button>
                  {/* Give it free, or take a gift back; not for families who
                      already have it (paying or founders). */}
                  {(() => {
                    const name = app === 'mathpop' ? 'MathPop Plus' : 'PitchPop Family';
                    const on = !!r.a[`${app}_gift`];
                    if (!on && ['paid', 'founder', 'gift'].includes(r.plan?.status)) return null;
                    return (
                      <div className="fam-gifts">
                        <button type="button" className={`fam-gift${on ? ' fam-gift-on' : ''}`} disabled={busy === `${r.a.id}:${app}`} onClick={() => gift(r, app, !on)}>
                          {on ? `Take back free ${name}` : `Give ${name} free`}
                        </button>
                      </div>
                    );
                  })()}
                  {(() => {
                    const v = r.a[`${app}_version`];
                    const phone = [r.a.device || (r.a.platform && DEVICE[r.a.platform]), r.a.os, v && `${APP_NAME[app]} ${v}`].filter(Boolean).join(' · ');
                    return (
                      <p className="fam-facts">
                        <span>
                          <b>Phone:</b> {phone || 'not known yet (older app version)'}
                        </span>
                        <span>
                          <b>Heard about us:</b> {r.a.heard || 'not answered yet (the app asks them on the home page)'}
                        </span>
                      </p>
                    );
                  })()}
                  <h4>Players</h4>
                  <PlayerLines app={app} family={app === 'pitchpop' ? r.pp : r.mp} stepName={stepName} />
                  <h4>What they've done</h4>
                  <FamilyTimeline email={r.a.email} apps={[app]} />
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
