import { useEffect, useState } from 'react';
import { loadFamilyMinutes, loadFamilyTimeline, loadFamilyTimeLog } from './cloud.js';

// For the owner (Give Plus free list): what one family's children have done
// in PitchPop or MathPop, newest first: finished rounds, practice, sheets,
// and (from Dec 2026) the screens they opened.
const NAMES = {
  'color-test': 'Pitch Practice',
  // Pitch Practice's own screens, in the order a round goes.
  'play-listen': 'Pitch Practice: about to hear a chord',
  'play-question': 'Pitch Practice: picking the color',
  'play-feedback': 'Pitch Practice: right answer shown',
  'play-relisten': 'Pitch Practice: hearing the chord again',
  'play-singles': 'Pitch Practice part 2: single notes',
  'play-twins': 'Pitch Practice part 2: twin practice',
  'play-complete': 'Pitch Practice: round finished, sticker',
  account: 'Account page',
  stats: 'Stats (owner)',
  stickers: 'Sticker book',
  closet: "Melo's closet",
  world: "Melo's World",
  explore: 'Explore (hear each color)',
  piano: 'Piano keyboard',
  plan: 'PitchPop Family plan page',
  settings: 'Players & colors',
  sheets: 'Sheet Music',
  progress: 'Progress',
  method: 'The Eguchi method',
  scales: 'Scales',
  hanon: 'Hanon',
  singlenotes: 'Single notes',
  tinytots: 'Tiny Tots',
  twins: 'Color Twins',
  'note-twins': 'Note Twins',
  notespeller: 'NoteSpeller',
  noterush: 'Note Rush',
  'single-notes': 'Single notes',
  theory: 'Theory quiz',
  tots: 'Tiny Tots',
  practice: 'Piano practice',
  'daily-math': 'Daily math',
  daily: 'Daily Math',
  madminute: 'Mad Minute',
};
// Time in a Pitch Practice round's steps counts as Pitch Practice.
const STEPS = ['play-listen', 'play-question', 'play-feedback', 'play-relisten'];
const gameOf = (what) => (STEPS.includes(what) ? 'color-test' : what);
// A round's steps (hear, pick, see the answer, for every chord) as one
// line, not a screen each.
function foldSteps(items) {
  const out = [];
  for (const i of items) {
    const step = i.kind === 'screen' && STEPS.includes(i.what);
    const last = out[out.length - 1];
    if (step && last?.what === 'pitch-steps') {
      last.steps.add(i.what);
      continue;
    }
    out.push(step ? { ...i, what: 'pitch-steps', steps: new Set([i.what]) } : i);
  }
  return out;
}
function stepsLine(steps) {
  const did = [];
  if (steps.has('play-listen') || steps.has('play-question')) did.push('heard chords');
  if (steps.has('play-question')) did.push('picked colors');
  if (steps.has('play-feedback')) did.push('saw the answers');
  if (steps.has('play-relisten')) did.push('heard a chord again');
  return `Pitch Practice: ${did.join(', ') || 'started'}`;
}
function pretty(what = '') {
  if (NAMES[what]) return NAMES[what];
  const game = what.startsWith('game-');
  if (what.startsWith('topic-')) return pretty(what.slice(6));
  const words = (game ? what.slice(5) : what)
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[-_]/g, ' ')
    .trim();
  const nice = words.charAt(0).toUpperCase() + words.slice(1);
  return game ? `Game: ${nice}` : nice;
}
function line(i) {
  if (i.kind === 'practice') return `Piano practice timer · ${i.minutes || 0} min`;
  if (i.kind === 'sheet') {
    const secs = i.secs ? ` · ${Math.round(i.secs)} sec` : '';
    // First try, and with second tries when that's more.
    if (i.first != null && i.first < (i.correct ?? 0)) return `Worksheet · ${i.first} of ${i.total ?? 0} right first try · ${i.correct} with second tries${secs}`;
    return `Worksheet · ${i.first ?? i.correct ?? 0} of ${i.total ?? 0} right${i.first != null ? ' first try' : ''}${secs}`;
  }
  if (i.what === 'pitch-steps') return stepsLine(i.steps);
  if (i.kind === 'screen') return `Opened ${pretty(i.what)}`;
  const score = i.total ? ` · ${i.correct ?? 0} of ${i.total} right` : '';
  return `${pretty(i.what)}${score}`;
}
// Pitch Practice: how each color went, worst first, with what it was
// mixed up with; then the warm-up and the twin check.
const HEX = { black: '#232323', blue: '#3B6FB0', red: '#D6473C', yellow: '#E4C13B', green: '#4C8858', orange: '#E98A2E', purple: '#7C4A9E', pink: '#D8688C', brown: '#7A5238', 'light green': '#9CCC65', beige: '#E4CFA6', lavender: '#B9A3E3' };
const cap = (n = '') => n.charAt(0).toUpperCase() + n.slice(1);
const mixText = (mixed) =>
  Object.entries(mixed || {})
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([c, n]) => `${c}${n > 1 ? ` ×${n}` : ''}`)
    .join(', ');
function byColor(colors) {
  return Object.entries(colors || {})
    .filter(([, c]) => c && c.total > 0)
    .sort((a, b) => a[1].right / a[1].total - b[1].right / b[1].total || b[1].total - a[1].total);
}
function ColorRows({ colors }) {
  return (
    <ul className="ft-colors">
      {byColor(colors).map(([name, c]) => {
        const mixed = mixText(c.mixedWith);
        const pct = Math.round((c.right / c.total) * 100);
        return (
          <li key={name}>
            <i style={{ background: HEX[name] || '#adb5bd' }} aria-hidden="true" />
            <span className="ft-color-name">{cap(name)}</span>
            <b className={pct >= 85 ? 'ft-good' : pct < 60 ? 'ft-low' : undefined}>
              {c.right} of {c.total}
            </b>
            {mixed && <small>mixed up with {mixed}</small>}
          </li>
        );
      })}
    </ul>
  );
}
function RoundDetail({ d }) {
  if (!d) return null;
  const w = d.warmup;
  const k = d.checks;
  return (
    <div className="ft-round-detail">
      {d.colors && <ColorRows colors={d.colors} />}
      {w && w.total > 0 && (
        <p>
          <b>Warm-up:</b> {w.right} of {w.total}
          {Array.isArray(w.items) && w.items.length > 0 && ` (${w.items.map((x) => `${x.name} ${x.right ? '✓' : '✗'}`).join(', ')})`}
        </p>
      )}
      {k && k.total > 0 && (
        <p>
          <b>Twin check{Array.isArray(k.pair) ? `, ${k.pair.join(' or ')}` : ''}:</b> {k.right} of {k.total}
        </p>
      )}
    </div>
  );
}
// Each player's Pitch Practice over the rounds loaded (newest 120 things
// done): their scores lately, and each color, hardest first.
function PitchSummary({ items }) {
  const rounds = (items || []).filter((i) => i.what === 'color-test' && i.kind === 'round');
  if (!rounds.length) return null;
  const players = [...new Set(rounds.map((i) => i.player || ''))];
  return (
    <div className="ft-pitch">
      <p className="ft-time-title">Pitch Practice</p>
      {players.map((pl) => {
        const mine = rounds.filter((i) => (i.player || '') === pl);
        const colors = {};
        mine.forEach((i) =>
          Object.entries(i.detail?.colors || {}).forEach(([name, c]) => {
            const t = (colors[name] ||= { right: 0, total: 0, mixedWith: {} });
            t.right += c.right || 0;
            t.total += c.total || 0;
            Object.entries(c.mixedWith || {}).forEach(([m, n]) => (t.mixedWith[m] = (t.mixedWith[m] || 0) + n));
          }),
        );
        const right = mine.reduce((a, i) => a + (i.correct || 0), 0);
        const total = mine.reduce((a, i) => a + (i.total || 0), 0);
        return (
          <div key={pl} className="ft-pitch-player">
            <p>
              {pl && <b>{pl}: </b>}
              {mine.length} {mine.length === 1 ? 'round' : 'rounds'}
              {total > 0 && ` · ${Math.round((right / total) * 100)}% right`}
              {' · last: '}
              {mine
                .slice(0, 6)
                .map((i) => `${i.correct ?? 0}/${i.total ?? 0}`)
                .join(', ')}
            </p>
            {Object.keys(colors).length > 0 && <ColorRows colors={colors} />}
          </div>
        );
      })}
    </div>
  );
}

function mins(secs) {
  if (secs < 60) return `${Math.round(secs)} sec`;
  const m = Math.round(secs / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}
const when = (at) =>
  new Date(at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const clock = (t) => new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
const day = (t) => new Date(t).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });

// A new session starts after this long with nothing played.
const GAP = 15 * 60 * 1000;
// Sessions: each player's play, split where they stopped for a while.
// Each has its time in each game (from the time log), and what was
// finished and opened, newest first.
function sessions(items, times) {
  const ev = [];
  for (const i of items) {
    const end = new Date(i.at).getTime();
    const start = i.kind === 'sheet' && i.secs ? end - i.secs * 1000 : end;
    ev.push({ player: i.player || '', start, end, item: i });
  }
  for (const t of times || []) {
    const end = new Date(t.at).getTime();
    ev.push({ player: t.player || '', start: end - t.secs * 1000, end, time: t });
  }
  ev.sort((a, b) => a.start - b.start);
  const open = {};
  const out = [];
  for (const e of ev) {
    let s = open[e.player];
    if (!s || e.start > s.end + GAP) {
      s = { player: e.player, start: e.start, end: e.end, items: [], games: {}, secs: 0 };
      open[e.player] = s;
      out.push(s);
    }
    s.end = Math.max(s.end, e.end);
    if (e.item) s.items.push(e.item);
    else {
      const g = gameOf(e.time.what);
      s.games[g] = (s.games[g] || 0) + e.time.secs;
      s.secs += e.time.secs;
    }
  }
  for (const s of out) {
    s.items = foldSteps(s.items.reverse());
    if (!s.secs) s.secs = (s.end - s.start) / 1000;
    s.list = Object.entries(s.games).sort((a, b) => b[1] - a[1]);
    s.done = s.items.filter((i) => i.kind !== 'screen').length;
  }
  return out.sort((a, b) => b.end - a.end);
}

export default function FamilyTimeline({ email, apps }) {
  const [app, setApp] = useState(apps[0]);
  const [items, setItems] = useState(undefined);
  const [time, setTime] = useState(null);
  const [log, setLog] = useState(null);
  const [open, setOpen] = useState(null);
  useEffect(() => {
    let live = true;
    setItems(undefined);
    setTime(null);
    setLog(null);
    setOpen(null);
    loadFamilyTimeline(email, app).then((r) => live && setItems(r));
    loadFamilyMinutes(email, app).then((r) => {
      if (!live) return;
      // A round's steps add up under Pitch Practice.
      const by = {};
      (r || []).forEach((t) => {
        const g = gameOf(t.what);
        const x = (by[g] ||= { what: g, secs: 0, times: 0 });
        x.secs += t.secs || 0;
        x.times = Math.max(x.times, t.times || 0);
      });
      setTime(r ? Object.values(by).sort((a, b) => b.secs - a.secs) : r);
    });
    loadFamilyTimeLog(email, app).then((r) => live && setLog(r || []));
    return () => {
      live = false;
    };
  }, [email, app]);
  return (
    <div className="ft">
      {apps.length > 1 && (
        <div className="ft-tabs">
          {apps.map((a) => (
            <button key={a} type="button" className={`ft-tab${a === app ? ' ft-tab-on' : ''}`} onClick={() => setApp(a)}>
              {a === 'pitchpop' ? 'PitchPop' : 'MathPop'}
            </button>
          ))}
        </div>
      )}
      {app === 'pitchpop' && <PitchSummary items={items} />}
      {/* Time in each game or tool, all players together, most first. */}
      {time && time.length > 0 && (
        <div className="ft-time">
          <p className="ft-time-title">Time in each game</p>
          <ul className="ft-time-list">
            {time.map((t) => (
              <li key={t.what}>
                <span>{pretty(t.what)}</span>
                <b>{mins(t.secs)}</b>
                <small>
                  {t.times} {t.times === 1 ? 'time' : 'times'}
                </small>
              </li>
            ))}
          </ul>
        </div>
      )}
      {items === undefined ? (
        <p className="ft-note">Loading…</p>
      ) : !items ? (
        <p className="ft-note">Couldn&apos;t load. Try again when online.</p>
      ) : items.length === 0 ? (
        <p className="ft-note">Nothing played yet.</p>
      ) : (
        // One row a session: tap it for its minutes in each game and
        // everything done in it.
        <ul className="ft-list">
          {sessions(items, log).map((x) => {
            const k = `${x.player}-${x.start}`;
            const on = open === k;
            const what = x.list.slice(0, 3).map(([w]) => pretty(w).replace(/^Game: /, ''));
            return (
              <li key={k} className={`ft-session${on ? ' ft-session-on' : ''}`}>
                <button type="button" className="ft-session-head" aria-expanded={on} onClick={() => setOpen(on ? null : k)}>
                  <small>
                    {day(x.start)} · {clock(x.start)}
                    {x.end - x.start > 60000 ? `–${clock(x.end)}` : ''}
                    {x.player ? ` · ${x.player}` : ''}
                  </small>
                  <span>
                    {x.secs >= 1 && <b>{mins(x.secs)}</b>}
                    {x.done > 0 && `${x.secs >= 1 ? ' · ' : ''}${x.done} finished`}
                    {what.length > 0 && ` · ${what.join(', ')}${x.list.length > 3 ? '…' : ''}`}
                  </span>
                  <i aria-hidden="true">{on ? '▾' : '▸'}</i>
                </button>
                {on && (
                  <div className="ft-session-body">
                    {x.list.length > 0 && (
                      <ul className="ft-time-list">
                        {x.list.map(([w, secs]) => (
                          <li key={w}>
                            <span>{pretty(w)}</span>
                            <b>{mins(secs)}</b>
                          </li>
                        ))}
                      </ul>
                    )}
                    <ul className="ft-session-items">
                      {x.items.map((i, n) => (
                        <li key={n} className={`ft-item ft-${i.kind}`}>
                          <small>{clock(i.at)}</small>
                          <span>{line(i)}</span>
                          {i.what === 'color-test' && <RoundDetail d={i.detail} />}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
