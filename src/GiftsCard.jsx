import { useEffect, useMemo, useState } from 'react';
import { loadFamilyAccounts, setPlusGift } from './cloud.js';
import { areaName, isHawaii, placeName } from './area.js';
import FamilyTimeline from './FamilyTimeline.jsx';

// For the owner (Players & colors, stats viewers only): every family
// account by email, with switches to give MathPop Plus and PitchPop
// Family free (supabase/plus_gifts.sql). A gift turns the plan on in
// that app the next time the family opens it, on every device.
const place = (r) => placeName({ city: r.city, cityRegion: r.city_region, timeZone: r.time_zone, region: r.region });
const kids = (r) => [...new Set([...(r.pitchpop_players || []), ...(r.mathpop_players || [])])].join(', ');

export default function GiftsCard({ app: only }) {
  const [rows, setRows] = useState(null);
  const [find, setFind] = useState('');
  const [busy, setBusy] = useState(null);
  const [open, setOpen] = useState(false);
  // Just the families on Hawaii time (for a partner studio there).
  const [hawaii, setHawaii] = useState(false);
  // Just the families already given a free plan.
  const [giftOnly, setGiftOnly] = useState(false);
  // The family whose timeline is showing.
  const [showing, setShowing] = useState(null);
  // Loaded straight away, so who already has a free plan shows even with
  // the card closed.
  useEffect(() => {
    if (rows === null) loadFamilyAccounts().then((r) => setRows(r || []));
  }, [rows]);
  const hasGift = (r) => (only ? r[`${only}_gift`] : r.mathpop_gift || r.pitchpop_gift);
  const shown = useMemo(() => {
    const q = find.trim().toLowerCase();
    return (rows || []).filter(
      (r) => (!hawaii || isHawaii(r.time_zone)) && (!giftOnly || hasGift(r)) && (!q || `${r.email || ''} ${r.name || ''} ${place(r) || ''} ${kids(r)}`.toLowerCase().includes(q)),
    );
  }, [rows, find, hawaii, giftOnly]);
  async function toggle(row, app) {
    const key = `${row.id}:${app}`;
    const field = `${app}_gift`;
    const give = !row[field];
    setBusy(key);
    const ok = await setPlusGift(row.id, app, give);
    if (ok) setRows((list) => list.map((r) => (r.id === row.id ? { ...r, [field]: give } : r)));
    setBusy(null);
  }
  const giftList = (rows || []).filter(hasGift);
  const gifted = giftList.length;
  const planName = only === 'pitchpop' ? 'PitchPop Family' : 'Plus';
  return (
    <section className="gift-card" aria-labelledby="gift-title">
      <button type="button" className="gift-head" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span>
          <h3 id="gift-title">{only === 'pitchpop' ? 'Give PitchPop Family free' : 'Give Plus free'}</h3>
          <small>Pick a family's email and turn on {only === 'pitchpop' ? 'PitchPop Family' : only === 'mathpop' ? 'MathPop Plus' : 'MathPop Plus or PitchPop Family'} for free.</small>
        </span>
        <b aria-hidden="true">{open ? '−' : '+'}</b>
      </button>
      {rows !== null && (
        <div className="gift-given">
          <h4>
            Has free {planName} · {gifted}
          </h4>
          {gifted === 0 ? (
            <p className="gift-note">Nobody yet. Open this card to give it.</p>
          ) : (
            <ul className="gift-given-list">
              {giftList.map((r) => (
                <li key={r.id}>
                  <span>
                    <b>{r.name || r.email}</b>
                    {r.name && <small>{r.email}</small>}
                    {!only && (
                      <small>
                        {[r.mathpop_gift && 'MathPop Plus', r.pitchpop_gift && 'PitchPop Family'].filter(Boolean).join(' + ')} free
                      </small>
                    )}
                  </span>
                  <em className="gift-free-tag">Free</em>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {open && (
        <>
          <input className="gift-find" type="search" placeholder="Search email, name, player or town" value={find} onChange={(e) => setFind(e.target.value)} aria-label="Search email, name, player or town" />
          <button type="button" className={`gift-hawaii${hawaii ? ' gift-hawaii-on' : ''}`} aria-pressed={hawaii} onClick={() => setHawaii(!hawaii)}>
            {hawaii ? 'Showing Hawaii only · Show all' : `Hawaii only (${(rows || []).filter((r) => isHawaii(r.time_zone)).length})`}
          </button>
          <button type="button" className={`gift-hawaii${giftOnly ? ' gift-hawaii-on' : ''}`} aria-pressed={giftOnly} onClick={() => setGiftOnly(!giftOnly)}>
            {giftOnly ? 'Showing free gifts only · Show all' : `Free gift only (${gifted})`}
          </button>
          {rows === null ? (
            <p className="gift-note">Loading accounts…</p>
          ) : (
            <p className="gift-note">
              {rows.length} family accounts · {gifted} with a free gift
            </p>
          )}
          <ul className="gift-list">
            {shown.map((r) => (
              <li key={r.id} className="gift-row">
                <button type="button" className="gift-email gift-who" aria-expanded={showing === r.id} onClick={() => setShowing(showing === r.id ? null : r.id)}>
                  {r.name ? `${r.name} · ${r.email}` : r.email}
                  {kids(r) && <small className="gift-kids">Players: {kids(r)}</small>}
                  <small>
                    {place(r) ? `${place(r)} · ` : ''}
                    Joined {new Date(r.created_at).toLocaleDateString()}
                    {only !== 'pitchpop' && r.mathpop_paid_until && new Date(r.mathpop_paid_until) > new Date() ? (r.mathpop_trial ? ' · Plus trial (free week)' : ' · paying for Plus') : ''}
                  </small>
                  <small className="gift-tap">{showing === r.id ? 'Hide what they do' : 'Tap to see what they do'}</small>
                </button>
                <span className="gift-btns">
                  {[
                    ['mathpop', 'MathPop Plus'],
                    ['pitchpop', 'PitchPop Family'],
                  ].filter(([app]) => !only || app === only).map(([app, name]) => (
                    <button key={app} type="button" className={`gift-btn${r[`${app}_gift`] ? ' gift-on' : ''}`} aria-pressed={!!r[`${app}_gift`]} disabled={busy === `${r.id}:${app}`} onClick={() => toggle(r, app)}>
                      {r[`${app}_gift`] ? `${name}: free` : `Give ${name}`}
                    </button>
                  ))}
                </span>
                {showing === r.id && (
                  <FamilyTimeline
                    email={r.email}
                    apps={only === 'pitchpop' ? ['pitchpop'] : only === 'mathpop' ? ['mathpop'] : ['mathpop', 'pitchpop']}
                  />
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
