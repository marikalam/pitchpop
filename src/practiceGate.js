import { dayKey } from './streak.js';

// "Practice first" (a setting for each player, Settings > Melo's Island):
// Melo's Island and Melo's Closet open once the player has, today, saved
// a piano practice (Practice Mode), finished a round of flags (Pitch
// Practice) and a round of Note Speller. Both the setting and what's done
// each day sync with the family account (familySync.js), so it's the same
// on every phone.
const ON_KEY = 'pitchpop-practice-first-v1'; // { playerId: true }
const DONE_KEY = 'pitchpop-practice-first-done-v1'; // { playerId: { day: { practice, flags, speller } } }
const KEEP_DAYS = 3;
export const GATE_TASKS = ['practice', 'flags', 'speller'];

function read(key) {
  try {
    const v = JSON.parse(localStorage.getItem(key));
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
}
function write(key, v) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* full: keep going */
  }
  window.dispatchEvent(new Event('pitchpop-practice-first'));
}

export const practiceFirstOn = (playerId) => !!read(ON_KEY)[playerId];
export function setPracticeFirst(playerId, on) {
  write(ON_KEY, { ...read(ON_KEY), [playerId]: !!on });
}

// What's done today: { practice: 1, flags: 2, speller: 0 }.
export function doneToday(playerId) {
  const today = read(DONE_KEY)[playerId]?.[dayKey()] || {};
  return Object.fromEntries(GATE_TASKS.map((k) => [k, Number(today[k]) || 0]));
}

// One more of a task done today ('practice', 'flags' or 'speller').
export function gateDone(playerId, task) {
  if (!playerId || !GATE_TASKS.includes(task)) return;
  const all = read(DONE_KEY);
  const mine = { ...(all[playerId] || {}) };
  const day = dayKey();
  mine[day] = { ...(mine[day] || {}), [task]: (Number(mine[day]?.[task]) || 0) + 1 };
  const days = Object.keys(mine).sort().slice(-KEEP_DAYS);
  write(DONE_KEY, { ...all, [playerId]: Object.fromEntries(days.map((d) => [d, mine[d]])) });
}

// Today's tasks: Note Speller only for families with a plan (it's part of
// PitchPop Family), so no one is ever locked out by a game they can't open.
export const gateTasks = (withSpeller = true) => (withSpeller ? GATE_TASKS : GATE_TASKS.filter((k) => k !== 'speller'));

// Closed for now: the setting is on and something is still to do today.
export function islandClosed(playerId, withSpeller = true) {
  if (!practiceFirstOn(playerId)) return false;
  const d = doneToday(playerId);
  return gateTasks(withSpeller).some((k) => !d[k]);
}
