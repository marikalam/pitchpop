import { Capacitor } from '@capacitor/core';
import { sendStatEvents } from './cloud.js';

// PitchPop's own usage stats (supabase/pitchpop_stats.sql): anonymous counts
// for the grown-up who runs PitchPop. Nothing identifies a child, a family
// or a device - there's no id at all. The app says only that it was opened
// (and whether that's the first time today, or the first time ever, on
// this device, so the server can count devices without knowing which),
// and when a round is finished: which activity, the language and the score.
// On the website the "opened" is only sent with the first finished round,
// so a website user is someone who played: link previews, bots and quick
// bounces (which load the page and leave) aren't counted. The server only
// counts a website "opened" that came in together with a round. In the
// iPhone and iPad app the "opened" is sent at once, as before (opening the
// app means it was downloaded, and the new-download alert needs it).
// Events that can't be sent (offline) wait here and go with the next one.
const DAY_KEY = 'pitchpop-stats-day-v1';
const INSTALLED_KEY = 'pitchpop-stats-installed-v1';
const QUEUE_KEY = 'pitchpop-stats-queue-v1';
const MAX_QUEUED = 100;

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function platform() {
  if (!Capacitor.isNativePlatform()) return 'web';
  return Math.min(window.screen.width, window.screen.height) >= 600 ? 'ipad' : 'iphone';
}

function read(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* ignore */
  }
}

// No stats from test copies: a local development server, or a browser
// driven by a test (automated browsers say so in navigator.webdriver).
// Otherwise every test run counts as a new player.
const IS_TEST =
  import.meta.env.DEV ||
  (typeof navigator !== 'undefined' && navigator.webdriver) ||
  // (The iPhone app's own page is capacitor://localhost: that one counts.)
  (!Capacitor.isNativePlatform() && typeof location !== 'undefined' && ['localhost', '127.0.0.1'].includes(location.hostname));

// Every event with every field, inside the server's limits. Events are sent
// in one batch, and a batch with an "open" and a "round" together leaves
// fields empty (the round has no first_today), which the server turns away
// - every time, so the queue would be stuck. Filling in every field fixes
// that, and fixes events already waiting in the queue.
const clamp = (n, lo, hi) => (Number.isFinite(Number(n)) ? Math.max(lo, Math.min(hi, Math.round(Number(n)))) : null);
function full(e) {
  const round = e.event === 'round';
  return {
    event: round ? 'round' : 'open',
    day: e.day,
    platform: ['iphone', 'ipad', 'web'].includes(e.platform) ? e.platform : 'web',
    first_today: Boolean(e.first_today),
    new_install: Boolean(e.new_install),
    activity: round && e.activity ? String(e.activity).slice(0, 40) : null,
    lang: round ? (e.lang === 'ja' ? 'ja' : 'en') : null,
    correct: round && e.correct != null ? clamp(e.correct, 0, 100) : null,
    total: round && e.total != null ? clamp(e.total, 1, 100) : null,
  };
}

let sending = false;
async function send(...events) {
  if (IS_TEST) return;
  let queue = [];
  try {
    queue = JSON.parse(read(QUEUE_KEY) || '[]');
  } catch {
    /* start over */
  }
  // Old events the server would turn away (more than two days old) are dropped.
  const oldest = new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10);
  queue = [...queue.filter((e) => e.day >= oldest), ...events.map((event) => ({ ...event, day: today(), platform: platform() }))]
    .map(full)
    .slice(-MAX_QUEUED);
  write(QUEUE_KEY, JSON.stringify(queue));
  if (sending) return;
  sending = true;
  // Sent, or turned away for what's in it (which would happen every time):
  // either way these leave the queue. Offline: they wait for the next send.
  if ((await sendStatEvents(queue)) !== 'offline') {
    // Keep anything added while these were on their way.
    let now = [];
    try {
      now = JSON.parse(read(QUEUE_KEY) || '[]');
    } catch {
      /* ignore */
    }
    write(QUEUE_KEY, JSON.stringify(now.slice(queue.length)));
  }
  sending = false;
}

function openEvent() {
  const day = today();
  const firstToday = read(DAY_KEY) !== day;
  const newInstall = !read(INSTALLED_KEY);
  write(DAY_KEY, day);
  write(INSTALLED_KEY, '1');
  return { event: 'open', first_today: firstToday, new_install: newInstall };
}

// Once each time the app starts. In the app: sent now. On the website:
// noted, and sent with the first finished round.
let openedPending = false;
export function statAppOpened() {
  if (Capacitor.isNativePlatform()) send(openEvent());
  else openedPending = true;
}

// A finished round: Pitch Practice ('color-test'), NoteSpeller, the Theory
// quiz, Tiny Tots or piano practice; the score when it has one.
export function statRoundDone({ activity, lang, correct = null, total = null }) {
  const round = { event: 'round', activity: String(activity).slice(0, 40), lang, correct, total };
  if (openedPending) {
    openedPending = false;
    send(openEvent(), round);
  } else send(round);
}
