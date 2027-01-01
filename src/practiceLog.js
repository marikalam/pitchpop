import { keepsRecords } from './records.js';
import { gateDone } from './practiceGate.js';
import { dayKey, streakFor } from './streak.js';

// Saved practices, per player, on this device: [{ day, minutes, endedAt }].
// Only practices of MIN_PRACTICE_MINUTES or more are saved; the practice
// streak counts days with at least one saved practice, using the same
// rules as the game streak (streak.js).
const LOG_KEY = 'pitchpop-practice-log-v1';
export const MIN_PRACTICE_MINUTES = 5;

export function loadPracticeLog() {
  try {
    const saved = JSON.parse(localStorage.getItem(LOG_KEY));
    return saved && typeof saved === 'object' ? saved : {};
  } catch {
    return {};
  }
}

// Returns the updated log.
export function recordPractice(log, profileId, minutes, ended = new Date()) {
  gateDone(profileId, 'practice');
  if (!keepsRecords()) return log;
  const entry = { day: dayKey(ended), minutes, endedAt: ended.toISOString() };
  const next = { ...log, [profileId]: [...(log[profileId] || []), entry] };
  try {
    localStorage.setItem(LOG_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  // historySync.js sends it to the family account.
  window.dispatchEvent(new CustomEvent('pitchpop-history-changed', { detail: profileId }));
  return next;
}

// Takes in one player's saved practices from the family account (keeping
// any saved here while the sync was on its way).
export function replacePlayerPractices(profileId, entries) {
  const log = loadPracticeLog();
  const byEnd = new Map([...(log[profileId] || []), ...entries].map((e) => [e.endedAt, e]));
  const merged = [...byEnd.values()].sort((a, b) => (a.endedAt < b.endedAt ? -1 : a.endedAt > b.endedAt ? 1 : 0));
  const next = { ...log, [profileId]: merged };
  try {
    localStorage.setItem(LOG_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  return next;
}

export function practiceStats(entries = [], today = new Date()) {
  const todayKey = dayKey(today);
  const weekStart = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6);
  const weekStartKey = dayKey(weekStart);
  const sum = (list) => list.reduce((total, e) => total + e.minutes, 0);
  return {
    todayMinutes: sum(entries.filter((e) => e.day === todayKey)),
    weekMinutes: sum(entries.filter((e) => e.day >= weekStartKey)),
    totalMinutes: sum(entries),
    count: entries.length,
    streak: streakFor(
      entries.map((e) => e.day),
      todayKey,
    ),
    recent: [...entries].reverse().slice(0, 5),
    // Minutes on each of the last 7 days, oldest first.
    week: Array.from({ length: 7 }, (_, i) => {
      const key = dayKey(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6 + i));
      return { key, minutes: sum(entries.filter((e) => e.day === key)) };
    }),
  };
}

// "45 min", "1 h", "2 h 5 min"
export function formatMinutes(minutes) {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}
