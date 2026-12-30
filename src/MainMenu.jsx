import { t } from './i18n.js';
import { useEffect, useRef, useState } from 'react';
import Icon from './Icon.jsx';

// The ☰ menu: every part of the app besides picking a player, grouped like
// the home page - Home first (a way back from anywhere), then the Perfect
// Pitch training (the color game, Explore and the method behind them),
// the piano tools, and Learn (which needs an account).
const MENU_SECTIONS = [
  {
    id: 'home',
    items: [{ id: 'home', icon: 'home', label: 'Home' }, { id: 'plan', icon: 'star', label: 'PitchPop Family' }],
  },
  {
    id: 'pitch',
    title: 'Perfect Pitch',
    items: [
      { id: 'color-test', icon: 'rainbow', label: 'Pitch Practice' },
      { id: 'explore', icon: 'notes', label: 'Explore sounds' },
      { id: 'stickers', icon: 'notebook', label: 'Sticker book' },
      { id: 'closet', icon: 'star', label: "Melo's Closet" },
      { id: 'progress', icon: 'chart', label: 'Progress' },
      { id: 'method', icon: 'cap', label: 'The Eguchi method' },
    ],
  },
  {
    id: 'piano',
    title: 'Piano tools',
    items: [
      { id: 'piano', icon: 'keys', label: 'Piano' },
      { id: 'scales', icon: 'scales', label: 'Scales' },
      { id: 'hanon', icon: 'dumbbell', label: 'Hanon' },
      { id: 'practice', icon: 'timer', label: 'Practice Mode' },
    ],
  },
  {
    id: 'learn',
    title: 'Learn',
    items: [
      { id: 'notespeller', icon: 'staff', label: 'NoteSpeller' },
      { id: 'noterush', icon: 'flame', label: 'Note Rush' },
      { id: 'theory', icon: 'book', label: 'Music Theory' },
    ],
  },
];

// The owner's stats (only for accounts allowed to see them; App sets this
// on every render).
let statsInMenu = false;
export function setStatsInMenu(on) {
  statsInMenu = !!on;
}
// PitchPop Family, when it's sold here and not to families who have it
// free (App sets this on every render).
let planInMenu = false;
export function setPlanInMenu(on) {
  planInMenu = !!on;
}
// Single Notes, under Pitch Practice, for a player on Color Chords +
// Single Notes (App sets this on every render).
let singleNotesInMenu = false;
export function setSingleNotesInMenu(on) {
  singleNotesInMenu = !!on;
}
const SINGLE_NOTES_ITEM = { id: 'single-notes', icon: 'keys', label: 'Single Notes' };
const sections = () =>
  MENU_SECTIONS.map((section) =>
    section.id === 'pitch' && singleNotesInMenu
      ? { ...section, items: [section.items[0], SINGLE_NOTES_ITEM, ...section.items.slice(1)] }
      : section.id === 'home' && !planInMenu
        ? { ...section, items: section.items.filter((item) => item.id !== 'plan') }
        : section,
  );

const OWNER_SECTION = {
  id: 'owner',
  title: 'Owner',
  items: [
    { id: 'stats', icon: 'chart', label: 'PitchPop stats' },
    { id: 'sheets', icon: 'notebook', label: 'Sheet Music' },
  ],
};

export default function MainMenu({ onOpen }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  // Tapping anywhere outside the menu closes it.
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => {
      if (!ref.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);

  return (
    <div className="main-menu" ref={ref}>
      <button
        className="main-menu-btn"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={open ? 'Close menu' : 'Open menu'}
      >
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
          {open ? (
            <path d="M6 6l12 12M18 6L6 18" />
          ) : (
            <path d="M4 7h16M4 12h16M4 17h16" />
          )}
        </svg>
      </button>
      {open && (
        <div className="profile-menu main-menu-panel">
          {(statsInMenu ? [...sections(), OWNER_SECTION] : sections()).map((section, i) => (
            <div key={section.id} className={i === 0 ? 'main-menu-section-first' : 'profile-menu-section'}>
              {section.title && <div className="profile-menu-heading">{t(section.title)}</div>}
              {section.items.map((item) => (
                <button
                  key={item.id}
                  className="profile-settings-item"
                  onClick={() => {
                    onOpen(item.id);
                    setOpen(false);
                  }}
                >
                  <Icon name={item.icon} /> <span>{t(item.label)}</span>
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
