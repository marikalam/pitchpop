import { touchSettings } from './settingsClock.js';

// How notes are named for each player (a setting per player, synced like
// the others): letters (C D E) or Do Re Mi (fixed Do: C is always Do).
// Japanese players already see ドレミ. Picked in the header's language menu.
const KEY = 'pitchpop-note-names-v1';
let current = 'letters';

function load() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || {};
  } catch {
    return {};
  }
}

export function noteNames(profileId) {
  return load()[profileId] === 'doremi' ? 'doremi' : 'letters';
}

export function setNoteNames(profileId, value) {
  const next = { ...load() };
  if (value === 'doremi') next[profileId] = 'doremi';
  else delete next[profileId];
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  setTimeout(() => touchSettings(profileId), 0);
}

// Set by App on every render, for whoever is playing.
export function setNoteNamesNow(value) {
  current = value === 'doremi' ? 'doremi' : 'letters';
}
export const doReMiOn = () => current === 'doremi';

export const DO_RE_MI = { C: 'Do', D: 'Re', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Ti' };
// Spelled for the phone's voice, so "Re" isn't read as "ree".
export const DO_RE_MI_SOUNDS = { C: 'Doh', D: 'Ray', E: 'Mee', F: 'Fah', G: 'Soul', A: 'Lah', B: 'Tee' };

// A key's label on the little keyboards: the letter, or Do Re Mi.
export function keyText(letter = '') {
  if (!doReMiOn()) return letter;
  return (DO_RE_MI[letter.charAt(0)] || letter.charAt(0)) + letter.slice(1);
}
