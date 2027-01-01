// Note Rush levels: each player's notes grow one at a time. They start
// with a few notes around middle C on the treble staff; every strong round
// unlocks the next note on the path below, which brings in the bass clef
// around middle C, then works outward on both staffs, one line or space
// at a time, up to two ledger lines. The level (how many notes are
// unlocked) is kept with the family account, per player.
import { readingLetters } from './noteReading.js';

const N = (clef, name) => ({ clef, letter: name[0], octave: Number(name.slice(1)) });
const T = (name) => N('treble', name);
const B = (name) => N('bass', name);

export const PATH = [
  // Middle C position, right hand.
  T('C4'), T('D4'), T('E4'), T('F4'), T('G4'),
  // Middle C position, left hand: the bass clef comes in.
  B('C4'), B('B3'), B('A3'), B('G3'), B('F3'),
  // Outward on both staffs, a few notes at a time.
  T('A4'), T('B4'), T('C5'),
  B('E3'), B('D3'), B('C3'),
  T('D5'), T('E5'), T('F5'),
  B('B2'), B('A2'), B('G2'),
  T('G5'), T('A5'),
  B('F2'), B('E2'),
  // Ledger lines.
  T('B3'), T('A3'),
  B('D4'), B('E4'),
  T('B5'), T('C6'),
  B('D2'), B('C2'),
];
const FIRST = 3; // a new player starts on C D E

const KEY = 'pitchpop-noterush-path-v1';

function readAll() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || {};
  } catch {
    return {};
  }
}

// How many of PATH's notes the player has. A player who already played
// Note Rush or NoteSpeller before levels came starts further along: by
// their note-reading level and their Note Rush speed.
export function unlockedCount(playerId, { readingLevel = 'medium', speed = 0, played = false } = {}) {
  const saved = readAll()[playerId];
  if (Number.isFinite(saved)) return Math.max(FIRST, Math.min(PATH.length, saved));
  const start = played ? { easy: 5, medium: 8, hard: 14 }[readingLevel] + speed : { easy: FIRST, medium: 5, hard: 8 }[readingLevel];
  return Math.max(FIRST, Math.min(PATH.length, start ?? 5));
}

export function saveUnlocked(playerId, count) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...readAll(), [playerId]: count }));
  } catch {
    /* ignore */
  }
}

// The notes a round uses: the unlocked part of the path, only the letters a
// parent picked for the player (all by default). A pick that leaves fewer
// than two notes is ignored.
export function poolFor(playerId, count) {
  const letters = readingLetters(playerId);
  const open = PATH.slice(0, count);
  const mine = open.filter((n) => letters.includes(n.letter));
  return mine.length >= 2 ? mine : open;
}

const same = (a, b) => a && b && a.clef === b.clef && a.letter === b.letter && a.octave === b.octave;

function shuffle(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// A round's notes: shuffled passes through the pool, with the newest note
// coming up more (about one in four) so it gets learned; never the same
// note twice in a row.
export function buildSong(pool, total, newest) {
  const rest = newest ? pool.filter((n) => !same(n, newest)) : pool;
  const round = [];
  let pass = [];
  while (round.length < total) {
    const prev = round[round.length - 1];
    if (newest && rest.length && round.length % 4 === 1 && !same(prev, newest)) {
      round.push(newest);
      continue;
    }
    if (!pass.length) pass = shuffle(rest.length ? rest : pool);
    let i = pass.findIndex((n) => !same(n, prev));
    if (i < 0) i = 0;
    round.push(pass.splice(i, 1)[0]);
  }
  return round;
}
