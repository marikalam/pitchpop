// Single Notes, per note: how often each key was right on the first try,
// and which notes a player mixes up (the note played and the key tapped),
// day by day, kept on this device for a month. For the Progress page's
// Single Notes card, Note twins (the two notes mixed up most this week),
// and Today's practice.
const KEY = 'pitchpop-note-stats-v1';
const KEEP_DAYS = 31;

function load() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || {};
  } catch {
    return {};
  }
}

function dayKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// target, tapped: key names ('E4', 'C5').
export function recordNote(playerId, target, tapped) {
  if (!playerId) return;
  const all = load();
  const mine = all[playerId] || {};
  const today = dayKey();
  const day = mine[today] || { r: {}, t: {}, mix: {} };
  day.t[target] = (day.t[target] || 0) + 1;
  if (target === tapped) day.r[target] = (day.r[target] || 0) + 1;
  else day.mix[`${target}>${tapped}`] = (day.mix[`${target}>${tapped}`] || 0) + 1;
  mine[today] = day;
  const oldest = dayKey(new Date(Date.now() - KEEP_DAYS * 86400000));
  Object.keys(mine).forEach((k) => {
    if (k < oldest) delete mine[k];
  });
  all[playerId] = mine;
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* private mode */
  }
}

// The last 7 days: keys { 'E4': { right, total } }, and the pair mixed up
// most ({ a, b, count }, either way round, at least twice), or null.
export function noteWeek(playerId) {
  const mine = load()[playerId] || {};
  const since = dayKey(new Date(Date.now() - 6 * 86400000));
  const keys = {};
  const pairs = {};
  Object.entries(mine).forEach(([day, d]) => {
    if (day < since) return;
    Object.entries(d.t || {}).forEach(([k, n]) => {
      keys[k] = keys[k] || { right: 0, total: 0 };
      keys[k].total += n;
      keys[k].right += d.r?.[k] || 0;
    });
    Object.entries(d.mix || {}).forEach(([pair, n]) => {
      const [x, y] = pair.split('>');
      const id = [x, y].sort().join('|');
      pairs[id] = (pairs[id] || 0) + n;
    });
  });
  const [best] = Object.entries(pairs).sort((p, q) => q[1] - p[1]);
  const pair = best && best[1] >= 2 ? { a: best[0].split('|')[0], b: best[0].split('|')[1], count: best[1] } : null;
  // A third note for Note twins: the one most mixed up with either.
  if (pair) {
    const near = Object.entries(pairs)
      .map(([id, n]) => [id.split('|'), n])
      .filter(([[x, y]]) => [x, y].some((k) => k === pair.a || k === pair.b) && ![x, y].every((k) => k === pair.a || k === pair.b))
      .sort((p, q) => q[1] - p[1])[0];
    if (near) pair.c = near[0].find((k) => k !== pair.a && k !== pair.b);
  }
  return { keys, pair };
}
