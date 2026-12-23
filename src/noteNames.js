import { touchSettings } from './settingsClock.js';

// How notes are named for each player (a setting per player, synced like
// the others): letters (C D E), Do Re Mi (fixed Do: C is always Do), or
// katakana ドレミ.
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

const pickNames = (v) => (v === 'doremi' || v === 'katakana' ? v : 'letters');
export function noteNames(profileId) {
  return pickNames(load()[profileId]);
}

export function setNoteNames(profileId, value) {
  const next = { ...load() };
  if (value === 'doremi' || value === 'katakana') next[profileId] = value;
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
  current = pickNames(value);
  // For the styles: katakana note names get a Japanese font's spacing.
  if (typeof document !== 'undefined') document.documentElement.dataset.notes = current;
}
export const doReMiOn = () => current === 'doremi';
export const katakanaOn = () => current === 'katakana';
export const KATAKANA = { C: 'ド', D: 'レ', E: 'ミ', F: 'ファ', G: 'ソ', A: 'ラ', B: 'シ' };

export const DO_RE_MI = { C: 'Do', D: 'Re', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Ti' };
// Spelled for the phone's voice, so "Re" isn't read as "ree".
export const DO_RE_MI_SOUNDS = { C: 'Doh', D: 'Ray', E: 'Mee', F: 'Fah', G: 'Soul', A: 'Lah', B: 'Tee' };

// A key's label on the little keyboards: the letter, or Do Re Mi.
export function keyText(letter = '') {
  // Japanese screens (i18n.js sets the page's lang) always use ドレミ.
  const ja = typeof document !== 'undefined' && document.documentElement.lang === 'ja';
  const names = ja || katakanaOn() ? KATAKANA : doReMiOn() ? DO_RE_MI : null;
  if (!names) return letter;
  return (names[letter.charAt(0)] || letter.charAt(0)) + letter.slice(1);
}
