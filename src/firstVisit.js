import { dayKey } from './streak.js';

// A new family's first visit (FirstVisit.jsx), right after they make their
// account: whether it's on, on this phone, and the screen they're on, so
// closing PitchPop part way comes back to it. What it gives the player
// (colors, Melo's prize, tomorrow's present) is kept with the account.
const KEY = 'pitchpop-first-visit-v1';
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

export const loadFirstVisit = () => ({ on: false, step: 'choose', ...read(KEY) });
export function saveFirstVisit(changes) {
  write(KEY, { ...loadFirstVisit(), ...changes });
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
