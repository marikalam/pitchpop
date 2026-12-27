// The owner's "View as this family" (Families on the Stats page): the app
// opens as that family would see it, with their players, progress,
// stickers and closet, but nothing is kept. While viewing, this phone's
// saved data is set aside (an in-memory copy stands in for it), the
// family's players come from the server (owner_view_family), and nothing
// is sent to any account (cloud.js viewFetch). Exit puts everything back.
// Imported first in main.jsx, before anything reads saved data.
const KEY = 'pitchpop-view-as-v1';
const TABLE = 'pitchpop_profiles';

let who = null;
try {
  who = JSON.parse(sessionStorage.getItem(KEY));
} catch {
  who = null;
}
export const viewAs = who && who.id ? who : null;

// What carries over from this phone while viewing: staying signed in and
// the one-time tips, nothing about the players.
const KEEP = /^sb-|-auth-token|account-user|welcome|welcomed|tip|sound|mute|owner-device|language-picked/;

if (viewAs) {
  try {
    const real = window.localStorage;
    const mem = new Map();
    for (let i = 0; i < real.length; i += 1) {
      const k = real.key(i);
      if (k && KEEP.test(k)) mem.set(k, real.getItem(k));
    }
    const shim = {
      getItem: (k) => (mem.has(String(k)) ? mem.get(String(k)) : null),
      setItem: (k, v) => mem.set(String(k), String(v)),
      removeItem: (k) => mem.delete(String(k)),
      clear: () => mem.clear(),
      key: (i) => [...mem.keys()][i] ?? null,
      get length() {
        return mem.size;
      },
    };
    Object.defineProperty(window, 'localStorage', { value: shim, configurable: true });
  } catch {
    /* can't set it aside: don't view */
    sessionStorage.removeItem(KEY);
  }
}

export function startViewAs(family) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ id: family.id, name: family.name || family.email, email: family.email }));
  } catch {
    return;
  }
  window.location.reload();
}

export function stopViewAs() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
  window.location.reload();
}

// RPCs that change something: never sent while viewing.
const WRITES = /^(merge_|claim|release|save|set_|owner_set|delete|report|record|touch|send)/;

let rows = null;
function familyRows(url, headers, realFetch) {
  if (!rows) {
    const base = url.slice(0, url.indexOf('/rest/v1/'));
    const h = new Headers(headers || {});
    h.set('Content-Type', 'application/json');
    h.set('Accept', 'application/json');
    rows = realFetch(`${base}/rest/v1/rpc/owner_view_family`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({ target: viewAs.id, for_app: 'pitchpop' }),
    })
      .then((r) => (r.ok ? r.json() : []))
      .catch(() => []);
  }
  return rows;
}

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

// The account's fetch while viewing: reads of the players come from the
// viewed family; anything that would save is answered "done" and dropped.
export function viewFetch(input, init = {}) {
  const realFetch = window.fetch.bind(window);
  const url = typeof input === 'string' ? input : input.url;
  const method = String(init.method || (typeof input !== 'string' && input.method) || 'GET').toUpperCase();
  if (url.includes('/functions/v1/')) return Promise.resolve(json({}));
  const rpc = url.match(/\/rest\/v1\/rpc\/([a-z0-9_]+)/);
  if (rpc) return WRITES.test(rpc[1]) ? Promise.resolve(new Response(null, { status: 204 })) : realFetch(input, init);
  if (url.includes(`/rest/v1/${TABLE}`) && method === 'GET') {
    const headers = new Headers(init.headers || {});
    return familyRows(url, init.headers, realFetch).then((all) => {
      const key = new URL(url).searchParams.get('profile_key');
      const list = key && key.startsWith('eq.') ? all.filter((r) => r.profile_key === key.slice(3)) : all;
      const one = (headers.get('Accept') || '').includes('vnd.pgrst.object');
      return one ? json(list[0] ?? null) : json(list);
    });
  }
  if (url.includes('/rest/v1/') && method !== 'GET' && method !== 'HEAD') return Promise.resolve(new Response(null, { status: 204 }));
  return realFetch(input, init);
}
