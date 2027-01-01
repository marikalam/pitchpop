import { pendingStickers, playerStickers } from './stickerStore.js';
import { loadRoundHistory } from './roundHistory.js';
import { touchSettings } from './settingsClock.js';

// Melo's Closet: hats, glasses, ribbons, places, friends and magic for Melo, PitchPop's mascot
// (Melo.jsx). Like MathPop's Pip's Closet, hats, glasses and two special
// ribbons unlock as the sticker book fills up (a sticker for every
// finished round); nothing is spent. And each chord color has a ribbon of
// its own color that unlocks when the player has mastered that color by
// ear (MASTERED: 90% right over their recent rounds), so the best things
// to wear come from listening. Kept per player, and synced to the family
// account with the player's settings (playerSettings.js), so it's the same
// on every phone signed in:
// { seen: [item ids already tried on], wear: { hat, glasses, ribbon } }.
const KEY = 'pitchpop-melo-closet-v1';

// Stickers needed: [id, kind, name, stickers].
const STICKER_ITEMS = [
  ['party', 'hat', 'party hat', 0],
  ['round', 'glasses', 'round glasses', 0],
  ['bow', 'hat', 'bow', 2],
  ['stars', 'glasses', 'star glasses', 3],
  ['cap', 'hat', 'baseball cap', 4],
  ['crown', 'hat', 'crown', 7],
  ['sun', 'glasses', 'sunglasses', 9],
  ['headphones', 'hat', 'headphones', 11],
  ['bunny', 'hat', 'bunny ears', 13],
  ['hearts', 'glasses', 'heart glasses', 15],
  ['wizard', 'hat', 'wizard hat', 18],
  ['rainbow', 'ribbon', 'rainbow ribbon', 21],
  ['gold', 'ribbon', 'gold ribbon', 25],
].map(([id, kind, name, need]) => (need ? { id, kind, name, price: need } : { id, kind, name, need: 0 }));

// The shop: bigger prizes bought with stickers (spent, unlike the free
// unlocks above), up to a Rainbow Melo at 150. [id, kind, name, price].
const SHOP_ITEMS = [
  ['lei', 'hat', 'flower crown', 10],
  ['stage', 'place', 'spotlight stage', 12],
  ['pirate', 'hat', 'pirate hat', 14],
  ['goggles', 'glasses', 'swim goggles', 15],
  ['birdie', 'friend', 'bluebird friend', 18],
  ['chef', 'hat', 'chef hat', 20],
  ['beach', 'place', 'Hawaii beach', 22],
  ['notes', 'magic', 'dancing notes', 25],
  ['tophat', 'hat', 'top hat', 28],
  ['monocle', 'glasses', 'fancy monocle', 30],
  ['kitty', 'friend', 'kitty friend', 32],
  ['bubbles', 'magic', 'bubbles', 35],
  ['space', 'place', 'outer space', 40],
  ['unicorn', 'hat', 'unicorn horn', 45],
  ['puppy', 'friend', 'puppy friend', 50],
  ['concert', 'place', 'concert hall', 55],
  ['sparkles', 'magic', 'sparkles', 60],
  ['galaxy', 'ribbon', 'galaxy ribbon', 65],
  ['baby', 'friend', 'baby Melo', 70],
  ['sea', 'place', 'under the sea', 80],
  ['dragon', 'friend', 'little dragon', 90],
  ['golden', 'magic', 'Golden Melo', 120],
  ['rainbowmelo', 'magic', 'Rainbow Melo', 150],
].map(([id, kind, name, price]) => ({ id, kind, name, price }));

// A ribbon for each chord color, in the order they're learned.
const COLOR_ORDER = ['red', 'yellow', 'blue', 'black', 'green', 'orange', 'purple', 'pink', 'brown', 'light green', 'beige', 'lavender'];
// A color's ribbon: 5 stickers, or free for hearing that color right 9
// times out of 10.
export const RIBBON_PRICE = 5;
const COLOR_ITEMS = COLOR_ORDER.map((c) => ({ id: c, kind: 'ribbon', name: `${c} ribbon`, color: c, price: RIBBON_PRICE }));

export const CLOSET_ITEMS = [...STICKER_ITEMS, ...SHOP_ITEMS, ...COLOR_ITEMS];
export const CLOSET_KINDS = [
  ['hat', 'Hats'],
  ['glasses', 'Glasses'],
  ['ribbon', 'Ribbons'],
  ['place', 'Places'],
  ['friend', 'Friends'],
  ['magic', 'Magic'],
];
export const itemById = (id) => CLOSET_ITEMS.find((i) => i.id === id);

const MASTERED = 0.9;
const MIN_TRIES = 10;
const RECENT_ROUNDS = 10;

export function stickerCount(playerId) {
  return playerStickers(playerId).length + pendingStickers(playerId);
}

// How a color is going: { right, total } over the player's last rounds.
export function colorScore(playerId, color) {
  const rounds = (loadRoundHistory()[playerId] || []).slice(-RECENT_ROUNDS);
  let right = 0;
  let total = 0;
  rounds.forEach((r) => {
    const c = r.colors?.[color];
    if (c) {
      right += c.right;
      total += c.total;
    }
  });
  return { right, total };
}

export function mastered(playerId, color) {
  const { right, total } = colorScore(playerId, color);
  return total >= MIN_TRIES && right / total >= MASTERED;
}

// Shop prizes owned: bought, or tried on before the shop opened (when they
// unlocked by stickers alone; nobody loses one).
const SHOP_IDS = new Set([...STICKER_ITEMS, ...SHOP_ITEMS, ...COLOR_ITEMS].filter((i) => i.price).map((i) => i.id));
export function owned(playerId) {
  const c = closetFor(playerId);
  return new Set([...(c.bought || []), ...(c.seen || []).filter((id) => SHOP_IDS.has(id))]);
}
// Stickers left to spend: all earned, less what's been bought.
export function stickersToSpend(playerId, count = stickerCount(playerId)) {
  const spent = (closetFor(playerId).bought || []).reduce((n, id) => n + (itemById(id)?.price || 0), 0);
  return Math.max(0, count - spent);
}

// Everything is bought with stickers except the two starting things; a
// color's ribbon also comes free with that color heard right 9 of 10.
// eslint-disable-next-line no-unused-vars
export function isUnlocked(playerId, item, count) {
  if (item.color && mastered(playerId, item.color)) return true;
  if (item.price) return owned(playerId).has(item.id);
  return true;
}

// Buys a shop prize with stickers: true if bought.
export function buy(playerId, id) {
  const item = itemById(id);
  if (!item?.price || isUnlocked(playerId, item)) return false;
  if (stickersToSpend(playerId) < item.price) return false;
  const c = closetFor(playerId);
  save(playerId, { ...c, bought: [...new Set([...(c.bought || []), id])] });
  return true;
}

function readAll() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    return saved && typeof saved === 'object' ? saved : {};
  } catch {
    return {};
  }
}

function save(playerId, closet) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...readAll(), [playerId]: closet }));
  } catch {
    /* private mode */
  }
  window.dispatchEvent(new Event('pitchpop-closet-changed'));
  // historySync.js sends it to the family account.
  setTimeout(() => touchSettings(playerId), 0);
}

export function closetFor(playerId) {
  return readAll()[playerId] || { seen: STICKER_ITEMS.filter((i) => i.need === 0).map((i) => i.id), wear: {} };
}

// A prize given, not bought (a new family's first visit): the player's for
// good, and Melo puts it on.
export function giveGift(playerId, id) {
  const c = closetFor(playerId);
  const item = itemById(id);
  if (!item) return;
  save(playerId, { ...c, seen: [...new Set([...c.seen, id])], wear: { ...c.wear, [item.kind]: id } });
}

// Puts an unlocked item on (or takes it off if it's on). The first time,
// it's new: returns { closet, isNew }.
export function tryOn(playerId, id) {
  const c = closetFor(playerId);
  const item = itemById(id);
  if (!item || !isUnlocked(playerId, item)) return { closet: c, isNew: false };
  const isNew = !c.seen.includes(id);
  const wear = { ...c.wear, [item.kind]: c.wear[item.kind] === id && !isNew ? null : id };
  const next = { ...c, wear, seen: isNew ? [...c.seen, id] : c.seen };
  save(playerId, next);
  return { closet: next, isNew };
}

// Unlocked but not tried on yet (the home page's NEW badge).
export function newItems(playerId) {
  const c = closetFor(playerId);
  const n = stickerCount(playerId);
  return CLOSET_ITEMS.filter((i) => isUnlocked(playerId, i, n) && !c.seen.includes(i.id));
}

// The cheapest thing not owned yet that needs more stickers than the
// player has to spend (what they're saving up for).
export function nextItem(playerId) {
  const left = stickersToSpend(playerId);
  const mine = owned(playerId);
  return [...STICKER_ITEMS, ...SHOP_ITEMS].filter((i) => i.price && !mine.has(i.id) && i.price > left).sort((a, b) => a.price - b.price)[0] || null;
}
