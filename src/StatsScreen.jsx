import { useEffect, useState } from "react";
import Families from './Families.jsx';
import HomeTaps from './HomeTaps.jsx';
import { areaName, placeName } from "./area.js";
import { loadAppleSales, loadFamilyStats, loadMoneyProgress, loadStats, loadStoreStats } from "./cloud.js";

// PitchPop stats (Account -> PitchPop stats, for the accounts listed in
// supabase/pitchpop_stats.sql): how much the app is used, added up from
// anonymous events (stats.js). Big numbers first, then one bar chart a
// day, then what's played, then the family accounts.
// Everything since the stats began (Oct 21, 2026; the server keeps up to
// a year), instead of picking 7, 30 or 90 days.
const ALL_DAYS = Math.min(365, Math.ceil((Date.now() - Date.parse('2026-10-21T00:00:00')) / 86400000) + 1);
const PLATFORM_NAMES = { iphone: "iPhone", ipad: "iPad", web: "Website" };
const LANG_NAMES = { en: "English", ja: "日本語" };
const ACTIVITY_NAMES = {
  "color-test": "Pitch Practice",
  "first-visit": "First visit",
  "first:color": "First visit: color game",
  "first:piano": "First visit: piano",
  "first:account": "First visit: create account",
  "first:not-now": "First visit: not now",
  tots: "Tiny Tots",
  "single-notes": "Single Notes",
  twins: "Twin practice",
  notespeller: "NoteSpeller",
  noterush: "Note Rush",
  theory: "Theory quiz",
  practice: "Piano practice",
};

// For Players & colors (only shown to the accounts that can see the
// stats): all-time downloads and accounts, and a way to the full stats.
export function DownloadsCard({ onOpenStats }) {
  const [stats, setStats] = useState(undefined);
  useEffect(() => {
    let live = true;
    loadStats(7).then((s) => live && setStats(s));
    return () => {
      live = false;
    };
  }, []);
  if (stats === null) return null;
  const all = stats?.allTime;
  // Older database function (before allTime): what it does say.
  const app = all ? all.appInstalls : stats?.allTimeInstalls;
  const families = all ? all.families : stats?.families?.length;
  const dash = stats === undefined ? "…" : "–";
  return (
    <section className="stats-card downloads-card">
      <h3 className="stats-card-title">Downloads</h3>
      <div className="stats-tiles">
        <Tile
          value={app ?? dash}
          label={
            all ? "app downloads (iPhone & iPad)" : "downloads (app & website)"
          }
        />
        {all && <Tile value={all.webVisitors} label="website visitors" />}
        {all && <Tile value={all.accounts} label="accounts" />}
        <Tile value={families ?? dash} label="families with players" />
      </div>
      <p className="stats-note">
        Since stats began (Oct 26). A download is PitchPop opened for the first
        time on a device, TestFlight included.
      </p>
      {onOpenStats && (
        <button
          type="button"
          className="pill-btn-secondary pill-btn-full"
          onClick={onOpenStats}
        >
          See all stats
        </button>
      )}
    </section>
  );
}

// Money by currency ({ USD: 4.24, EUR: 1.2 }): US dollars first.
function money(byCurrency = {}) {
  const entries = Object.entries(byCurrency).filter(([, v]) => Number(v));
  if (!entries.length) return "$0";
  entries.sort(([a], [b]) => (a === "USD" ? -1 : b === "USD" ? 1 : 0));
  return entries
    .map(([cur, v]) =>
      new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: cur,
        maximumFractionDigits: 2,
      }).format(Number(v)),
    )
    .join(" + ");
}

// Apple's own numbers for PitchPop (App Store Connect's daily sales
// reports, supabase/apple_sales.sql): downloads and money earned. On the
// stats page and in Players & colors, only for the owner. `full` adds the
// day-by-day chart and the countries.
export function AppleCard({ full = false }) {
  const [apps, setApps] = useState(undefined);
  useEffect(() => {
    let live = true;
    loadAppleSales().then((a) => live && setApps(a));
    return () => {
      live = false;
    };
  }, []);
  if (apps === null) return null;
  const app = apps?.find((a) => /pitch/i.test(a.title || ""));
  if (!app) {
    return full && apps !== undefined ? (
      <section className="stats-card apple-card">
        <h3 className="stats-card-title">From Apple (App Store)</h3>
        <p className="stats-note">
          Apple’s downloads and money earned show here once the daily report is
          set up and runs.
        </p>
      </section>
    ) : null;
  }
  const daily = app.daily || [];
  const max = Math.max(1, ...daily.map((d) => d.downloads));
  return (
    <section className="stats-card apple-card">
      <h3 className="stats-card-title">From Apple (App Store)</h3>
      <div className="stats-tiles">
        <Tile value={app.allTime.downloads} label="downloads, all time" />
        <Tile value={app.last30.downloads} label="downloads, last 30 days" />
        <Tile value={money(app.allTime.proceeds)} label="earned, all time" />
        <Tile value={money(app.last30.proceeds)} label="earned, last 30 days" />
      </div>
      <p className="stats-note">
        {app.allTime.purchases}{" "}
        {app.allTime.purchases === 1 ? "purchase" : "purchases"} ·{" "}
        {app.allTime.redownloads} re-downloads. Money is what Apple pays you,
        after its cut. Through {shortDay(app.lastDay)}; Apple’s reports are a
        day behind.
      </p>
      {full && daily.length > 1 && (
        <>
          <div
            className="stats-chart apple-chart"
            aria-label="Downloads each day"
          >
            {daily.map((d) => (
              <span
                key={d.day}
                className="stats-col"
                title={`${shortDay(d.day)}: ${d.downloads}`}
              >
                <span
                  className="stats-col-fill"
                  style={{ height: `${(d.downloads / max) * 100}%` }}
                />
              </span>
            ))}
          </div>
          <div className="stats-axis">
            <span>{shortDay(daily[0].day)}</span>
            <span>{shortDay(daily[daily.length - 1].day)}</span>
          </div>
        </>
      )}
      {full && Object.keys(app.countries || {}).length > 0 && (
        <BarList
          title="Downloads by country"
          rows={Object.entries(app.countries)
            .map(([label, value]) => ({ label, value }))
            .sort((a, b) => b.value - a.value)}
        />
      )}
    </section>
  );
}

function shortDay(iso) {
  const [, m, d] = iso.split("-").map(Number);
  return `${m}/${d}`;
}

function Tile({ value, label, wide = false }) {
  return (
    <div className={`stats-tile${wide ? " stats-tile-wide" : ""}`}>
      <span className="stats-tile-value">{value}</span>
      <span className="stats-tile-label">{label}</span>
    </div>
  );
}

// Bars for a few named counts, biggest first, each with its number.
function BarList({ title, rows }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <section className="stats-card">
      <h3 className="stats-card-title">{title}</h3>
      {rows.length === 0 ? (
        <p className="stats-empty">Nothing yet</p>
      ) : (
        <ul className="stats-bars">
          {rows.map((r) => (
            <li key={r.label} className="stats-bar-row">
              <span className="stats-bar-label">{r.label}</span>
              <span className="stats-bar-track">
                <span
                  className="stats-bar-fill"
                  style={{ width: `${(r.value / max) * 100}%` }}
                />
              </span>
              <span className="stats-bar-value">
                {r.value}
                {r.note && <span className="stats-bar-note"> · {r.note}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const REGION_NAMES =
  typeof Intl !== "undefined" && Intl.DisplayNames
    ? new Intl.DisplayNames(["en"], { type: "region" })
    : null;
const countryName = (code) => {
  try {
    return REGION_NAMES?.of(code) || code;
  } catch {
    return code;
  }
};
const longDay = (iso) =>
  iso
    ? new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "–";

// "App Store (from Apple)" for the chosen range, laid out like MathPop's:
// downloads, re-downloads, the store page (not connected yet), money
// earned, then downloads by country.
function StoreCard({ days }) {
  const [store, setStore] = useState(undefined);
  useEffect(() => {
    let live = true;
    setStore(undefined);
    loadStoreStats(days).then((s) => live && setStore(s));
    return () => {
      live = false;
    };
  }, [days]);
  if (store === null) return null;
  const t = store?.totals;
  const dash = store === undefined ? "…" : "–";
  return (
    <>
      <section className="stats-card apple-card">
        <h3 className="stats-card-title">App Store (from Apple)</h3>
        <div className="stats-tiles">
          <Tile value={t?.download ?? dash} label="downloads" />
          <Tile value={t?.redownload ?? dash} label="redownloads" />
          <Tile value="–" label="saw it in the App Store" />
          <Tile value="–" label="opened its page" />
          <Tile value={store ? money(store.proceeds) : dash} label="earned" />
          <Tile value={t?.purchase ?? dash} label="purchases" />
          <Tile value="–" label="page → download" wide />
        </div>
        <p className="stats-note">
          Since the start, up to {longDay(store?.through)}.{" "}
          {store?.allTime?.download ?? 0} downloads and{" "}
          {store ? money(store.proceedsAllTime) : "$0"} earned in all. Apple’s
          numbers run a day or two behind. Money is what Apple pays you, after
          its cut.
        </p>
      </section>
      <BarList
        title="Downloads by country"
        rows={(store?.countries || []).map((c) => ({
          label: countryName(c.territory),
          value: c.downloads,
        }))}
      />
    </>
  );
}

function shortDate(iso) {
  return iso
    ? new Date(iso).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "–";
}

const DEVICE = { iphone: "iPhone", ipad: "iPad", web: "Website" };

function ago(iso) {
  if (!iso) return "never";
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  return `${days} days ago`;
}

function hours(minutes) {
  if (!minutes) return "0 min";
  return minutes < 60 ? `${minutes} min` : `${Math.round(minutes / 6) / 10} h`;
}

// One line of what the whole family has done: rounds (this week / recent
// ones kept), practice time and days played.
function familyUsage(f) {
  const sum = (k) => f.players.reduce((n, p) => n + (p[k] || 0), 0);
  if (!sum("rounds") && !sum("minutes")) return "Hasn't played yet";
  return `${sum("rounds7")} rounds this week (${sum("rounds")} recent) · practice ${hours(sum("minutes7"))} this week, ${hours(sum("minutes"))} in all · played on ${Math.max(0, ...f.players.map((p) => p.daysPlayed || 0))}+ days`;
}

// Each family account: the grown-up's name (from sign-up), the device, and
// for each player rounds, accuracy, practice time, days played, stickers
// and when they last played. Tap a family to see its players. Other
// families' children show as Player 1, 2... (supabase/family_details.sql)
// How often a family plays, for the color by each family: very often
// (played in the last 3 days and a good amount this week), now and then
// (played in the last 2 weeks), not lately, or never.
const ACTIVITY = [
  ["hot", "Plays a lot"],
  ["warm", "Plays now and then"],
  ["cold", "Not lately"],
  ["none", "Never played"],
];
function activity(f) {
  const sum = (k) => f.players.reduce((n, p) => n + (p[k] || 0), 0);
  if (!f.lastActive) return "none";
  const days = (Date.now() - new Date(f.lastActive).getTime()) / 86400000;
  const week = sum("rounds7") + Math.round(sum("minutes7") / 10);
  if (days <= 3 && week >= 5) return "hot";
  if (days <= 14) return "warm";
  return "cold";
}

function FamilyDetails() {
  const [families, setFamilies] = useState(undefined);
  const [open, setOpen] = useState(null);
  useEffect(() => {
    let live = true;
    loadFamilyStats().then((f) => live && setFamilies(f));
    return () => {
      live = false;
    };
  }, []);
  if (families === undefined) return null;
  if (!families) return null;
  return (
    <>
      <section className="stats-card">
        <h3 className="stats-card-title">Each family ({families.length})</h3>
        <p className="stats-note">Newest sign-ups first, colored by how often they play. Tap one to see its players. The area (from the phone's time zone) and device show after they next open the app.</p>
        <div className="stats-activity-key">
          {ACTIVITY.map(([k, label]) => (
            <span key={k} className={`stats-activity stats-activity-${k}`}>
              <i aria-hidden="true" /> {label} ({families.filter((f) => activity(f) === k).length})
            </span>
          ))}
        </div>
        <ul className="stats-families">
          {[...families].sort((a, b) => (b.joined || "").localeCompare(a.joined || "")).map((f) => {
            const isOpen = open === f.email;
            const level = activity(f);
            return (
              <li key={f.email} className={`stats-family stats-family-${level}`}>
                <button type="button" className="stats-family-head" onClick={() => setOpen(isOpen ? null : f.email)} aria-expanded={isOpen}>
                  {f.name && <span className="stats-family-email">{f.name}</span>}
                  <span className={f.name ? "stats-family-meta" : "stats-family-email"}>{f.email}</span>
                  <span className="stats-family-meta">
                    {placeName(f.place) ? `${placeName(f.place)} · ` : ""}{f.place?.platform ? DEVICE[f.place.platform] || f.place.platform : "Device not known yet"}
                    {f.place?.version ? ` ${f.place.version}` : ""}
                  </span>
                  <span className="stats-family-meta">
                    Joined {shortDate(f.joined)} · played {ago(f.lastActive)} · {f.players.length} {f.players.length === 1 ? "player" : "players"}
                  </span>
                  <span className="stats-family-meta">{familyUsage(f)}</span>
                </button>
                {isOpen && (
                  <ul className="stats-players">
                    {f.players.map((p) => (
                      <li key={p.name} className="stats-player">
                        <b>{p.name}</b>
                        <span>
                          {p.rounds7} rounds this week · {p.rounds} recent rounds
                          {p.answered ? ` · ${Math.round((p.correct / p.answered) * 100)}% right` : ""}
                        </span>
                        <span>
                          Practice: {hours(p.minutes7)} this week · {hours(p.minutes)} in all ({p.practices} {p.practices === 1 ? "time" : "times"})
                        </span>
                        <span>
                          {p.daysPlayed} days played · {p.stickers} stickers · last played {ago(p.lastActive)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}

function sortedRows(obj, names = {}) {
  return Object.entries(obj || {})
    .map(([k, v]) => ({ label: names[k] || k, value: v }))
    .sort((a, b) => b.value - a.value);
}

// The one number to watch, at the top: how many kids play PitchPop each
// day (devices that opened it): today so far, compared with yesterday,
// and the last DAYS days as bars (tap one for its number). Below it, this
// week's path: new downloads -> family sign-ups -> paying families.
const DAYS = 30;

// The few numbers that matter, since the start, in plain words:
// downloads (Apple's App Store reports), users (devices that played, on
// the app or the website), family accounts and paying families.
// The days as this phone sees them. Each event is saved under the day on
// the device that sent it, but the server lists days up to its own date
// (UTC), which is already tomorrow in the evening in the Americas: so the
// list is cut at this phone's today, and today is always this phone's
// today (with zeros if nothing came in yet).
const localDay = (offset = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export function untilToday(list) {
  const today = localDay();
  const out = (list || []).filter((d) => d.day <= today);
  if (!out.length || out[out.length - 1].day !== today) out.push({ day: today, devices: 0, rounds: 0, newInstalls: 0 });
  return out;
}

// The most important number first: everyone who has used PitchPop (each
// phone, tablet or computer that played), with how many are new this
// week, and a graph of that total over time (growing, or staying the
// same) with the devices playing each day under it.
export function UsersCard({ onOpenStats }) {
  const days = ALL_DAYS;
  const [stats, setStats] = useState(undefined);
  useEffect(() => {
    let live = true;
    setStats(undefined);
    loadStats(days).then((s) => live && setStats(s));
    return () => {
      live = false;
    };
  }, [days]);
  if (stats === null) return null;
  const daily = stats ? untilToday(stats.daily) : [];
  const total = stats?.allTimeInstalls;
  const newInRange = daily.reduce((a, d) => a + (d.newInstalls || 0), 0);
  // The total at the end of each day: what it was before the range, plus each day's new users.
  let run = (total || 0) - newInRange;
  const line = daily.map((d) => (run += d.newInstalls || 0));
  const week = daily.slice(-7).reduce((a, d) => a + (d.newInstalls || 0), 0);
  const lastWeek = daily.slice(-14, -7).reduce((a, d) => a + (d.newInstalls || 0), 0);
  const trend = week > lastWeek ? 'up' : week < lastWeek ? 'down' : 'same';
  const W = 320;
  const H = 110;
  const lo = Math.min(...line, total || 0);
  const hi = Math.max(...line, lo + 1);
  const x = (i) => (line.length > 1 ? (i / (line.length - 1)) * W : W / 2);
  const y = (v) => H - 8 - ((v - lo) / (hi - lo || 1)) * (H - 20);
  const path = line.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
  const maxDev = Math.max(1, ...daily.map((d) => d.devices || 0));
  return (
    <section className="stats-card users-card">
      <div className="users-top">
        <div>
          <span className="users-label">Users</span>
          <span className="users-num">{total ?? (stats === undefined ? '…' : '–')}</span>
        </div>
        <span className={`users-trend users-${trend}`}>
          {trend === 'up' ? '▲' : trend === 'down' ? '▼' : '●'} +{week} this week
          <small>{lastWeek} the week before</small>
        </span>
      </div>
      {line.length > 1 && (
        <svg className="users-graph" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Users went from ${line[0]} to ${line[line.length - 1]} in ${days} days`}>
          <path d={`${path} L${W} ${H} L0 ${H} Z`} className="users-area" />
          <path d={path} className="users-line" />
          <text x="2" y={y(line[0]) - 4} className="users-tick">{line[0]}</text>
          <text x={W - 2} y={Math.max(12, y(line[line.length - 1]) - 6)} textAnchor="end" className="users-tick">{line[line.length - 1]}</text>
        </svg>
      )}
      {daily.length > 1 && (
        <>
          <div className="users-bars" aria-hidden="true">
            {daily.map((d) => (
              <i key={d.day} style={{ height: `${Math.max(4, ((d.devices || 0) / maxDev) * 100)}%` }} title={`${d.day}: ${d.devices} playing`} />
            ))}
          </div>
          <p className="stats-note">
            Line: all users so far. Bars: devices playing each day ({daily[daily.length - 1].devices || 0} today).
          </p>
        </>
      )}
      {onOpenStats && (
        <button type="button" className="users-more" onClick={onOpenStats}>
          See all stats ›
        </button>
      )}
    </section>
  );
}

function TotalsCard() {
  const [apple, setApple] = useState(undefined);
  const [stats, setStats] = useState(undefined);
  const [money, setMoney] = useState(undefined);
  useEffect(() => {
    let live = true;
    loadAppleSales().then((a) => live && setApple(a));
    loadStats(7).then((s) => live && setStats(s));
    loadMoneyProgress().then((m) => live && setMoney(m));
    return () => {
      live = false;
    };
  }, []);
  const dash = (v) => (v === undefined ? "…" : "–");
  const mine = Array.isArray(apple) ? apple.find((a) => /pitchpop/i.test(a.title || "")) : null;
  const all = stats?.allTime;
  const appUsers = all?.appInstalls;
  const webUsers = all?.webVisitors;
  const users = appUsers != null ? appUsers + (webUsers || 0) : stats?.allTimeInstalls;
  const families = all ? all.families : undefined;
  const paying = money?.paying?.pitchpop;
  return (
    <section className="stats-card totals-card">
      <h3 className="stats-card-title">All time</h3>
      <div className="totals-grid">
        <div className="totals-item">
          <span className="totals-num">{mine?.allTime?.downloads ?? dash(apple)}</span>
          <span className="totals-label">Downloads</span>
          <span className="totals-sub">
            from the App Store{mine?.allTime?.redownloads ? ` (+${mine.allTime.redownloads} re-downloads)` : ""}
          </span>
        </div>
        <div className="totals-item">
          <span className="totals-num">{users ?? dash(stats)}</span>
          <span className="totals-label">Users</span>
          <span className="totals-sub">
            {appUsers != null ? `${appUsers} on iPhone & iPad, ${webUsers || 0} on the website` : "devices that played"}
          </span>
        </div>
        <div className="totals-item">
          <span className="totals-num">{families ?? dash(stats)}</span>
          <span className="totals-label">Family accounts</span>
          <span className="totals-sub">signed up, with PitchPop players</span>
        </div>
        <div className="totals-item">
          <span className="totals-num">{paying ?? dash(money)}</span>
          <span className="totals-label">Paying</span>
          <span className="totals-sub">families with PitchPop Plus</span>
        </div>
      </div>
      <p className="stats-note">
        Apple’s download numbers run a day or two behind. A user is a phone, tablet or computer that opened PitchPop.
      </p>
    </section>
  );
}

function ProgressCard() {
  const [stats, setStats] = useState(undefined);
  const [money, setMoney] = useState(undefined);
  const [pick, setPick] = useState(null);
  useEffect(() => {
    let live = true;
    loadStats(DAYS).then((s) => live && setStats(s));
    loadMoneyProgress().then((m) => live && setMoney(m));
    return () => {
      live = false;
    };
  }, []);
  if (stats === null) return null;
  if (stats === undefined) return <section className="stats-card progress-card"><p className="stats-empty">Loading…</p></section>;
  const daily = (stats.daily || []).slice(-DAYS);
  if (!daily.length) return null;
  const today = daily[daily.length - 1];
  const yesterday = daily[daily.length - 2];
  const weekAgo = daily[daily.length - 8];
  const max = Math.max(1, ...daily.map((d) => d.devices));
  const shown = daily[pick ?? daily.length - 1];
  const week = daily.slice(-7);
  const weekStart = week[0].day;
  const weekInstalls = week.reduce((n, d) => n + d.newInstalls, 0);
  const signups = (stats.families || []).filter((f) => f.joined && f.joined.slice(0, 10) >= weekStart).length;
  const paying = money?.paying?.pitchpop;
  return (
    <section className="stats-card progress-card">
      <h3 className="stats-card-title">Kids playing each day</h3>
      <div className="progress-big">
        <span className="progress-num">{today.devices}</span>
        <span className="progress-today">today so far</span>
      </div>
      <p className="progress-sub">
        Yesterday: <strong>{yesterday ? yesterday.devices : "–"}</strong>
        {weekAgo && (
          <>
            {" · "}Same day last week: <strong>{weekAgo.devices}</strong>
          </>
        )}
      </p>
      <div className="progress-chart progress-chart-days" onMouseLeave={() => setPick(null)}>
        {daily.map((d, i) => (
          <button
            key={d.day}
            type="button"
            className={`progress-bar${shown === d ? " progress-bar-on" : ""}`}
            onClick={() => setPick(i)}
            onMouseEnter={() => setPick(i)}
            aria-label={`${shortDay(d.day)}: ${d.devices} playing`}
          >
            <span style={{ height: `${Math.max(3, (d.devices / max) * 100)}%` }} />
          </button>
        ))}
      </div>
      <div className="stats-axis">
        <span>{shortDay(daily[0].day)}</span>
        <span>
          {shown === today ? "Today" : shortDay(shown.day)}: <strong>{shown.devices}</strong> playing
          {shown.newInstalls > 0 && ` · ${shown.newInstalls} new`}
        </span>
      </div>
      <div className="progress-funnel">
        <span className="progress-funnel-title">Last 7 days</span>
        <span className="progress-step"><strong>{weekInstalls}</strong> new downloads</span>
        <span className="progress-arrow">→</span>
        <span className="progress-step"><strong>{signups}</strong> signed up</span>
        <span className="progress-arrow">→</span>
        <span className="progress-step"><strong>{paying ?? "–"}</strong> paying</span>
      </div>
    </section>
  );
}

export default function StatsScreen() {
  const days = ALL_DAYS;
  const [stats, setStats] = useState(undefined);
  const [hover, setHover] = useState(null);

  useEffect(() => {
    let live = true;
    setStats(undefined);
    loadStats(days).then((s) => live && setStats(s));
    return () => {
      live = false;
    };
  }, [days]);

  const t = stats?.totals;
  const daily = stats?.daily || [];
  const maxDevices = Math.max(1, ...daily.map((d) => d.devices));
  const shown = hover ?? daily.length - 1;

  return (
    <div className="stats-screen">
      <UsersCard />
      <TotalsCard />
      <ProgressCard />
      <Families app="pitchpop" />
      <HomeTaps app="pitchpop" name={(id) => ({ explore: 'Explore', piano: 'Piano', practice: 'Practice', scales: 'Scales', hanon: 'Hanon', notespeller: 'Notes', noterush: 'Note Rush', theory: 'Theory', ...ACTIVITY_NAMES })[id] || id} />
      {/* Everything else, shown straight away. */}
      <div className="stats-more">

      {stats === undefined && <p className="screen-sub">Loading…</p>}
      {stats === null && (
        <p className="screen-sub">
          Couldn’t load the stats. Check the internet connection, and that
          supabase/pitchpop_stats.sql has been run.
        </p>
      )}

      {t && (
        <>
          <div className="stats-tiles">
            <Tile
              value={
                Math.round(
                  (t.activeDays / (stats.daily?.length || days)) * 10,
                ) / 10
              }
              label="devices a day (average)"
            />
            <Tile value={t.newInstalls} label="new devices" />
            <Tile
              value={
                (stats.families || []).filter(
                  (f) => f.joined && f.joined.slice(0, 10) >= stats.since,
                ).length
              }
              label="new sign-ups"
            />
            <Tile value={t.rounds} label="rounds played" />
            <Tile
              value={
                t.answered
                  ? `${Math.round((t.correct / t.answered) * 100)}%`
                  : "–"
              }
              label="answered right"
              wide
            />
          </div>
          <p className="stats-note">
            {stats.allTimeInstalls}{" "}
            {stats.allTimeInstalls === 1 ? "device" : "devices"} since stats
            began. The usage counts are anonymous; only the family accounts list
            below shows emails.
          </p>

          <StoreCard days={days} />

          <section className="stats-card">
            <h3 className="stats-card-title">
              Devices using PitchPop each day
            </h3>
            {daily[shown] && (
              <p className="stats-chart-readout">
                <strong>{shortDay(daily[shown].day)}</strong> ·{" "}
                {daily[shown].devices}{" "}
                {daily[shown].devices === 1 ? "device" : "devices"} ·{" "}
                {daily[shown].rounds}{" "}
                {daily[shown].rounds === 1 ? "round" : "rounds"}
                {daily[shown].newInstalls > 0 &&
                  ` · ${daily[shown].newInstalls} new`}
              </p>
            )}
            <div className="stats-chart" onMouseLeave={() => setHover(null)}>
              {daily.map((d, i) => (
                <button
                  key={d.day}
                  type="button"
                  className={`stats-col${i === shown ? " stats-col-on" : ""}`}
                  onMouseEnter={() => setHover(i)}
                  onFocus={() => setHover(i)}
                  onClick={() => setHover(i)}
                  aria-label={`${shortDay(d.day)}: ${d.devices} devices, ${d.rounds} rounds`}
                >
                  <span
                    className="stats-col-fill"
                    style={{ height: `${(d.devices / maxDevices) * 100}%` }}
                  />
                </button>
              ))}
            </div>
            <div className="stats-axis">
              <span>{daily[0] && shortDay(daily[0].day)}</span>
              <span>Today</span>
            </div>
          </section>

          <BarList
            title="iPhone, iPad or website (devices a day, added up)"
            rows={sortedRows(stats.platforms, PLATFORM_NAMES)}
          />
          <BarList
            title="Most played"
            rows={(stats.activities || []).map((x) => ({
              label: ACTIVITY_NAMES[x.activity] || x.activity,
              value: x.rounds,
              note: x.answered
                ? `${Math.round((x.correct / x.answered) * 100)}% right`
                : null,
            }))}
          />
          <BarList
            title="Language"
            rows={sortedRows(stats.languages, LANG_NAMES)}
          />
        </>
      )}
      </div>
    </div>
  );
}
