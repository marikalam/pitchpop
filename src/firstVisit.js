import { dayKey } from './streak.js';

// A new family's first visit (FirstVisit.jsx): what's happened so far on
// this phone, before there's an account: the screen they're on, the colors
// met, Melo's prize and the day of the first game. Once the account is
// made, the prize and colors go to its first player (App handleSignedIn)
// and this is only marked done.
const KEY = 'pitchpop-first-visit-v1';
// The same key as App's welcome card: set on every phone a family has used.
const WELCOME_KEY = 'pitchpop-welcome-seen-v1';
const PROFILES_KEY = 'pitchpop-profiles-v1';

function read(key) {
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  } catch {
    return {};
  }
}
function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* private mode: it just isn't kept */
  }
}

export const loadFirstVisit = () => ({ step: 'choose', colors: [], prize: null, day: null, done: false, ...read(KEY) });
export function saveFirstVisit(changes) {
  const next = { ...loadFirstVisit(), ...changes };
  write(KEY, next);
  return next;
}

// Shown only on a phone no family has used: never signed in here, and not
// opened from an email's link (a new password, say).
export function isFirstVisit() {
  try {
    if (localStorage.getItem(WELCOME_KEY) === '1' || localStorage.getItem(PROFILES_KEY)) return false;
  } catch {
    return false;
  }
  if (/(access_token|error|type)=/.test(window.__pitchpopLaunchHash || '')) return false;
  return !loadFirstVisit().done;
}

// ---- A brand-new account's first player ----
// { [playerId]: { day, gift, opened } }, kept with the family account
// (familySync.js): the day they started, and the color waiting in Melo's
// present from the next day on.
const NEW_KEY = 'pitchpop-new-player-v1';
export const newPlayer = (playerId) => read(NEW_KEY)[playerId] || null;
export function saveNewPlayer(playerId, changes) {
  const all = read(NEW_KEY);
  write(NEW_KEY, { ...all, [playerId]: { ...(all[playerId] || {}), ...changes } });
  window.dispatchEvent(new Event('pitchpop-sync-soon'));
}

// The color in Melo's present if it can be opened today, else null.
export function giftReady(playerId, colorNames, today = dayKey()) {
  const p = newPlayer(playerId);
  if (!p?.gift || p.opened || !(p.day < today) || colorNames.includes(p.gift)) return null;
  return p.gift;
}

// Chords in a round of Pitch Practice: a new player's first rounds are
// short and grow to the full length. Everyone else always gets full ones.
export const FULL_ROUND = 20;
const FIRST_ROUNDS = [5, 5, 10, 10, 15];
export const ROUND_LENGTHS = [...new Set([...FIRST_ROUNDS, FULL_ROUND])];
export function roundLength(playerId, roundsPlayed) {
  return (newPlayer(playerId) && FIRST_ROUNDS[roundsPlayed]) || FULL_ROUND;
}
