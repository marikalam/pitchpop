// Island time: a parent can limit Melo's Island for a player (Settings ›
// Players). Then each finished activity (anything that wins a sticker)
// gives 5 minutes on the island, saved up to 15, and the minutes count
// down only while the island is open. Both are kept with the family
// account (familySync.js), keyed by player id.

export const LIMIT_KEY = 'pitchpop-island-limit-v1';
export const TIME_KEY = 'pitchpop-island-time-v1';
export const GIVEN = 5 * 60;
export const MOST = 15 * 60;

function read(key) {
  try {
    const v = JSON.parse(localStorage.getItem(key));
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
}
function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or off: island time just isn't remembered.
  }
  window.dispatchEvent(new Event('pitchpop-island-time'));
}

export function islandLimited(playerId) {
  return !!read(LIMIT_KEY)[playerId];
}

export function setIslandLimited(playerId, on) {
  const all = read(LIMIT_KEY);
  all[playerId] = !!on;
  write(LIMIT_KEY, all);
}

export function islandSecondsLeft(playerId) {
  const s = Number(read(TIME_KEY)[playerId]);
  return Number.isFinite(s) ? Math.max(0, Math.min(MOST, Math.round(s))) : 0;
}

// A finished activity.
export function giveIslandTime(playerId) {
  if (!playerId || !islandLimited(playerId)) return;
  const all = read(TIME_KEY);
  all[playerId] = Math.min(MOST, islandSecondsLeft(playerId) + GIVEN);
  write(TIME_KEY, all);
}

// What's left after time on the island.
export function setIslandSecondsLeft(playerId, seconds) {
  const all = read(TIME_KEY);
  all[playerId] = Math.max(0, Math.min(MOST, Math.round(seconds)));
  write(TIME_KEY, all);
}

export function clock(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
