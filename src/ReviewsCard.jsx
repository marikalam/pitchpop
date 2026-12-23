import { useEffect, useState } from 'react';
import './ownerCards.css';

// App Store ratings and reviews of MathPop and PitchPop, only for the
// owner (Settings -> Owner, in both apps). Read straight from Apple's
// public App Store pages (the iTunes lookup for the star rating and how
// many ratings, the reviews feed for the written reviews), store by
// store, since each country's App Store keeps its own ratings.
const APPS = [
  { id: '6819345004', name: 'MathPop' },
  { id: '6817101852', name: 'PitchPop' },
];
const COUNTRIES = ['us', 'ca', 'gb', 'au', 'nz', 'ie', 'sg', 'hk', 'jp', 'tw', 'kr', 'de', 'fr'];

async function json(url) {
  try {
    const res = await fetch(url);
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

async function loadAll() {
  const ids = APPS.map((a) => a.id).join(',');
  const looks = await Promise.all(COUNTRIES.map((c) => json(`https://itunes.apple.com/lookup?id=${ids}&country=${c}`).then((r) => [c, r])));
  if (looks.every(([, r]) => !r)) return null;
  const out = Object.fromEntries(APPS.map((a) => [a.id, { ...a, count: 0, sum: 0, countries: [], reviews: [], version: null, currentAvg: null, url: null }]));
  for (const [country, r] of looks) {
    for (const app of r?.results || []) {
      const o = out[String(app.trackId)];
      if (!o) continue;
      if (country === 'us' || !o.url) {
        o.version = app.version;
        o.url = app.trackViewUrl;
        o.currentAvg = app.averageUserRatingForCurrentVersion ?? null;
        o.currentCount = app.userRatingCountForCurrentVersion ?? null;
      }
      const n = app.userRatingCount || 0;
      if (n > 0) {
        o.count += n;
        o.sum += n * (app.averageUserRating || 0);
        o.countries.push({ country, n, avg: app.averageUserRating });
      }
    }
  }
  // The written reviews, from the stores that have ratings.
  await Promise.all(
    Object.values(out).flatMap((o) =>
      o.countries.map(async ({ country }) => {
        const feed = await json(`https://itunes.apple.com/${country}/rss/customerreviews/id=${o.id}/sortby=mostrecent/json`);
        let entries = feed?.feed?.entry || [];
        if (!Array.isArray(entries)) entries = [entries];
        for (const e of entries) {
          if (!e?.['im:rating']) continue;
          o.reviews.push({
            id: e.id?.label,
            country,
            stars: Number(e['im:rating'].label),
            title: e.title?.label || '',
            body: e.content?.label || '',
            author: e.author?.name?.label || '',
            version: e['im:version']?.label || '',
            at: e.updated?.label,
          });
        }
      }),
    ),
  );
  for (const o of Object.values(out)) {
    o.reviews.sort((a, b) => new Date(b.at) - new Date(a.at));
    o.countries.sort((a, b) => b.n - a.n);
  }
  return APPS.map((a) => out[a.id]);
}

function Stars({ value }) {
  const full = Math.round(value || 0);
  return (
    <span className="rev-stars" aria-label={`${value} out of 5 stars`}>
      {'★'.repeat(full)}
      <span className="rev-stars-off">{'★'.repeat(5 - full)}</span>
    </span>
  );
}

function countryName(code) {
  try {
    return new Intl.DisplayNames(undefined, { type: 'region' }).of(code.toUpperCase()) || code;
  } catch {
    return code.toUpperCase();
  }
}

function AppReviews({ app, open, onToggle }) {
  const avg = app.count ? Math.round((app.sum / app.count) * 10) / 10 : null;
  const dist = [5, 4, 3, 2, 1].map((s) => ({ s, n: app.reviews.filter((r) => r.stars === s).length }));
  const maxDist = Math.max(1, ...dist.map((d) => d.n));
  const shown = open ? app.reviews : app.reviews.slice(0, 3);
  return (
    <div className="rev-app">
      <div className="rev-top">
        <div>
          <span className="rev-name">{app.name}</span>
          <span className="rev-avg">{avg ?? '–'}</span>
          <Stars value={avg} />
        </div>
        <div className="rev-counts">
          <span>
            <strong>{app.count}</strong> {app.count === 1 ? 'rating' : 'ratings'}
          </span>
          <small>
            {app.reviews.length} written {app.reviews.length === 1 ? 'review' : 'reviews'}
            {app.version && ` · version ${app.version}`}
            {app.currentCount != null && ` (${app.currentCount} on this version)`}
          </small>
        </div>
      </div>
      {app.reviews.length > 0 && (
        <ul className="rev-dist" aria-label="Written reviews by stars">
          {dist.map((d) => (
            <li key={d.s}>
              <span>{d.s}★</span>
              <span className="rev-dist-track">
                <span style={{ width: `${(d.n / maxDist) * 100}%` }} />
              </span>
              <span>{d.n}</span>
            </li>
          ))}
        </ul>
      )}
      {app.countries.length > 0 && (
        <p className="stats-note rev-where">{app.countries.map((c) => `${countryName(c.country)} ${c.n} (${c.avg}★)`).join(' · ')}</p>
      )}
      {app.reviews.length === 0 ? (
        <p className="stats-empty">No written reviews yet{app.count ? ' (only star ratings)' : ''}.</p>
      ) : (
        <ul className="rev-list">
          {shown.map((r) => (
            <li key={`${r.country}:${r.id}`} className="rev-item">
              <span className="rev-item-head">
                <Stars value={r.stars} />
                <strong>{r.title}</strong>
              </span>
              <p className="rev-body">{r.body}</p>
              <span className="rev-meta">
                {r.author} · {new Date(r.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })} · {countryName(r.country)}
                {r.version && ` · v${r.version}`}
              </span>
            </li>
          ))}
        </ul>
      )}
      {app.reviews.length > 3 && (
        <button type="button" className="pay-link" onClick={onToggle}>
          {open ? 'Show fewer' : `Show all ${app.reviews.length} reviews`}
        </button>
      )}
    </div>
  );
}

export default function ReviewsCard({ app }) {
  const [apps, setApps] = useState(undefined);
  const [open, setOpen] = useState(null);
  useEffect(() => {
    let live = true;
    loadAll().then((a) => live && setApps(a));
    return () => {
      live = false;
    };
  }, []);
  return (
    <section className="stats-card rev-card">
      <h3 className="stats-card-title">App Store ratings &amp; reviews</h3>
      {apps === undefined && <p className="stats-empty">Loading…</p>}
      {apps === null && <p className="stats-empty">Couldn’t reach the App Store. Check the internet connection.</p>}
      {apps &&
        apps.filter((a) => !app || a.name.toLowerCase() === app).map((a) => <AppReviews key={a.id} app={a} open={open === a.id} onToggle={() => setOpen(open === a.id ? null : a.id)} />)}
      <p className="stats-note">From Apple’s App Store, store by store. New ratings can take a day to show.</p>
    </section>
  );
}
