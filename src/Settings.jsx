import { TEACHER_HEARD } from './plan.js';
import { useEffect, useState } from 'react';
import { usesBlackKeys } from './blackKeys.js';
import DeleteAccount from './DeleteAccount.jsx';
import { deleteAccount, requestPasswordReset, signIn, signOut, signUp, updatePassword } from './cloud.js';
import { firstDay, streakFor } from './streak.js';
import { LEARNING_ORDER, READY_PCT, READY_ROUNDS } from './progress.js';
import { setTypesNotes, typesNotes } from './typeNotes.js';
import {
  inSingleNotes,
  inTinyTots,
  setSingleNotes,
  setSingleNotesKeys,
  setSingleNotesStyle,
  setTinyTots,
  singleNotesKeys,
  SINGLE_NOTE_KEYS,
} from './tinyTots.js';
// Single notes' eight white keys, middle C up to high C.
const SN_KEY_NAMES = ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'C'];
import { takeExpiredEmailLink } from './appLink.js';
import {
  CLEF_MODES,
  LETTERS,
  LEVELS,
  readingClef,
  readingLetters,
  readingLevel,
  setReadingClef,
  setReadingLetters,
  setReadingLevel,
} from './noteReading.js';
import Icon from './Icon.jsx';
import { GIVEN, MOST, islandLimited, setIslandLimited } from './islandTime.js';
import { practiceFirstOn, setPracticeFirst } from './practiceGate.js';
import { THEORY_LEVELS } from './theoryGlossary.js';
import { setTheoryLevel, theoryLevel } from './theoryLevel.js';

// The ways Pitch Practice can play, youngest first.
const LEVEL_OPTIONS = [
  {
    id: 'tots',
    icon: 'teddy',
    title: 'Tiny Tots',
    text: 'Tap big colors to hear each chord and its name. No right or wrong.',
  },
  { id: 'colors', icon: 'rainbow', title: 'Chord colors', text: 'Hear a chord, pick its color.' },
  {
    id: 'parts',
    icon: 'keys',
    title: 'Color Chords + Single Notes',
    text: 'Part 1: 20 chords to name by color (black keys too). Part 2, right after: 10 single notes to tap on a keyboard (middle C to high C).',
  },
];

// A password input with an eye button that shows or hides what's typed.
function PasswordField({ label, value, onChange, autoComplete, placeholder }) {
  const [visible, setVisible] = useState(false);
  return (
    <label className="auth-field">
      <span>{label}</span>
      <span className="password-wrap">
        <input
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          minLength={6}
          required
        />
        <button
          type="button"
          className="password-toggle"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
        >
          <svg
            viewBox="0 0 24 24"
            width="22"
            height="22"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
            <circle cx="12" cy="12" r="3" />
            {visible && <path d="M4 4l16 16" />}
          </svg>
        </button>
      </span>
    </label>
  );
}

const PASSWORDS_DIFFER = 'The two passwords don’t match. Please type them again.';

function formatDay(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
}

function PlayerHistory({ days, onSignIn }) {
  if (onSignIn) {
    return (
      <p className="player-history">
        <button className="link-btn" onClick={onSignIn}>
          Sign in
        </button>{' '}
        to keep this player's streaks and history
      </p>
    );
  }
  const since = firstDay(days);
  if (!since) return <p className="player-history">Hasn't finished a round yet</p>;
  const { current, best } = streakFor(days);
  return (
    <p className="player-history">
      Playing since <strong>{formatDay(since)}</strong>
      <span className="player-history-streak">
        {current > 0 ? (
          <>
            <Icon name="flame" /> {current} {current === 1 ? 'day' : 'days'} in a row · best {best}
          </>
        ) : (
          `Best streak: ${best} ${best === 1 ? 'day' : 'days'}`
        )}
      </span>
    </p>
  );
}

const cap = (name) => name.charAt(0).toUpperCase() + name.slice(1);

// The way through PitchPop, shown at the top of Players & colors.
export function LearningGuide() {
  const [open, setOpen] = useState(false);
  return (
    <section className="learn-guide">
      <button className="learn-guide-head" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span>
          <Icon name="book" /> How to learn, step by step
        </span>
        <span aria-hidden="true">{open ? '▲' : '▼'}</span>
      </button>
      {open && (
        <ol className="learn-steps">
          <li>
            <b>
              <Icon name="teddy" /> Tiny Tots
            </b>
            <span>For little ones. Big colors to tap: each plays its chord and says its name. No right or wrong.</span>
          </li>
          <li>
            <b>
              <Icon name="rainbow" /> Start with 3 colors
            </b>
            <span>When they can play a short game, switch to the color game with Red, Yellow and Blue.</span>
          </li>
          <li>
            <b>
              <Icon name="plus" /> Add one color at a time
            </b>
            <span>
              In this order: {LEARNING_ORDER.slice(3).map(cap).join(', ')}. Add the next color only when they get{' '}
              {READY_PCT}% or more on every color, {READY_ROUNDS} rounds in a row. The Progress page shows when they're
              ready.
            </span>
          </li>
          <li>
            <b>
              <Icon name="keys" /> Type the notes
            </b>
            <span>Once every color is mastered, turn on Type the notes: after the color, they play its letters.</span>
          </li>
          <li>
            <b>
              <Icon name="keys" /> Single notes
            </b>
            <span>
              When they know all the white-key colors (Red to Brown) and their letters, choose{' '}
              <b>Color Chords + Single Notes</b> in Players &amp; colors (How it plays). Color Chords stays the usual 20
              chords, so the black-key colors keep going (add Light Green, then Beige, one at a time), and right below
              it in Today's practice comes <b>Single Notes</b>: 20 single notes from middle C up to high C, tapped on a
              keyboard. Do one after the other, up to 4 times a day. Move on when they get {READY_PCT}% or more,{' '}
              {READY_ROUNDS} rounds in a row.
            </span>
          </li>
        </ol>
      )}
    </section>
  );
}

export function PlayerSettingsCard({
  profile,
  colors,
  onUpdate,
  onRemove,
  canRemove,
  playDays,
  onSignIn,
  freeColors,
  onLocked,
}) {
  // The notes level is kept on this device, and changes straight away.
  const [notesOn, setNotesOn] = useState(() => typesNotes(profile.id));
  function toggleNotes(on) {
    setNotesOn(on);
    setTypesNotes(profile.id, on);
  }
  // How Pitch Practice plays (LEVEL_OPTIONS): Tiny Tots, chord colors, or
  // single notes - after a round of chords, or with only the black-key
  // colors as chords.
  const [level, setLevel] = useState(() =>
    inTinyTots(profile.id) ? 'tots' : inSingleNotes(profile.id) ? 'parts' : 'colors',
  );
  const totsOn = level === 'tots';
  const [theory, setTheory] = useState(() => theoryLevel(profile.id));
  function chooseLevel(next) {
    setLevel(next);
    setTinyTots(profile.id, next === 'tots');
    setSingleNotes(profile.id, next === 'parts');
    setSingleNotesStyle(profile.id, 'parts');
  }
  const [readLetters, setReadLetters] = useState(() => readingLetters(profile.id));
  const [readClef, setReadClef] = useState(() => readingClef(profile.id));
  const [readLevel, setReadLevel] = useState(() => readingLevel(profile.id));
  // Melo's Island: open any time, or 5 minutes after each finished activity.
  const [islandLimit, setIslandLimit] = useState(() => islandLimited(profile.id));
  const [practiceFirst, setPracticeFirstOn] = useState(() => practiceFirstOn(profile.id));
  // Which section is open: one at a time, Pitch Practice to start.
  const [open, setOpen] = useState('pitch');
  const section = (id, icon, title, summary, body) => (
    <div className={`ps-fold${open === id ? ' ps-fold-open' : ''}`}>
      <button className="ps-fold-head" onClick={() => setOpen(open === id ? null : id)} aria-expanded={open === id}>
        <span className="ps-fold-icon" aria-hidden="true">
          <Icon name={icon} />
        </span>
        <span className="ps-fold-text">
          <b>{title}</b>
          <span>{summary}</span>
        </span>
        <span className="ps-fold-arrow" aria-hidden="true">
          ▾
        </span>
      </button>
      {open === id && <div className="ps-fold-body">{body}</div>}
    </div>
  );

  // Which keys Single notes plays for this player (at least two stay on).
  const [snKeys, setSnKeys] = useState(() => singleNotesKeys(profile.id));
  function toggleSnKey(k) {
    const on = snKeys.includes(k);
    if (on && snKeys.length <= 2) return;
    const next = [...Array(SINGLE_NOTE_KEYS).keys()].filter((i) => (i === k ? !on : snKeys.includes(i)));
    setSnKeys(next);
    setSingleNotesKeys(profile.id, next);
  }
  const snKeysText =
    snKeys.length === SINGLE_NOTE_KEYS
      ? 'All 8 notes, middle C to high C. Tap a note to leave it out.'
      : `Only ${snKeys.map((k) => (k === 0 ? 'middle C' : k === 7 ? 'high C' : SN_KEY_NAMES[k])).join(', ')}`;

  // NoteSpeller's letters for this player (at least two stay on).
  function toggleReadLetter(letter) {
    const on = readLetters.includes(letter);
    if (on && readLetters.length <= 2) return;
    const next = LETTERS.filter((l) => (l === letter ? !on : readLetters.includes(l)));
    setReadLetters(next);
    setReadingLetters(profile.id, next);
  }

  function toggleColor(name) {
    // More than the free colors needs PitchPop Family (plan.js).
    if (freeColors && !profile.colors.includes(name) && profile.colors.length >= freeColors) {
      onLocked?.();
      return;
    }
    const next = profile.colors.includes(name) ? profile.colors.filter((c) => c !== name) : [...profile.colors, name];
    onUpdate({ colors: next.length ? next : ['red'] });
  }

  return (
    <section className="settings-card">
      <div className="settings-card-header">
        <input
          className="profile-name-input"
          value={profile.name}
          onChange={(e) => onUpdate({ name: e.target.value })}
          aria-label={`${profile.name} name`}
        />
      </div>
      <PlayerHistory days={playDays} onSignIn={onSignIn} />

      {/* Pitch Practice: which colors, and how the player plays them. */}
      {section(
        'pitch',
        'rainbow',
        'Pitch Practice',
        `${profile.colors.length} ${profile.colors.length === 1 ? 'color' : 'colors'} · ${
          `${LEVEL_OPTIONS.find((o) => o.id === level).title}${notesOn && level !== 'tots' ? ' · Type the notes' : ''}`
        }`,
        <>
          <div className="ps-row ps-row-top">
            <span className="ps-label">Colors</span>
            <div>
              {[
                ['White keys', colors.filter((c) => !usesBlackKeys(c))],
                ['Black keys', colors.filter(usesBlackKeys)],
              ]
                .filter(([, group]) => group.length)
                .map(([label, group]) => (
                  <div key={label} className="color-settings-group">
                    <div className="color-settings-group-label">{label}</div>
                    <div className="color-settings-grid">
                      {/* In the flags' order: black, blue, red, yellow... */}
                      {group.map((color) => (
                          <button
                            key={color.name}
                            className={`color-setting${profile.colors.includes(color.name) ? ' color-setting-active' : ''}${
                              color.name === LEARNING_ORDER.find((n) => !profile.colors.includes(n))
                                ? ' color-setting-next'
                                : ''
                            }`}
                            style={{ background: color.hex, color: color.text }}
                            onClick={() => toggleColor(color.name)}
                            aria-pressed={profile.colors.includes(color.name)}
                          >
                            {/* The color's own name here (lavender, not E G♯ B). */}
                            {color.name}
                          </button>
                        ))}
                    </div>
                  </div>
                ))}
              <p className="ps-hint">
                {/* In the flags' order. */}
                Colors: {colors.filter((c) => profile.colors.includes(c.name)).map((c) => c.name[0].toUpperCase() + c.name.slice(1)).join(', ')}
              </p>
            </div>
          </div>
          {/* How Pitch Practice plays: one list, from the youngest to the
              most advanced, each with what it does. */}
          <div className="ps-levels" role="radiogroup" aria-label="How Pitch Practice plays">
            <span className="ps-levels-title">How it plays</span>
            {LEVEL_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                role="radio"
                aria-checked={level === opt.id}
                className={`ps-level${level === opt.id ? ' ps-level-on' : ''}`}
                onClick={() => chooseLevel(opt.id)}
              >
                <span className="ps-level-dot" aria-hidden="true" />
                <Icon name={opt.icon} size="28px" />
                <span className="ps-level-text">
                  <b>{opt.title}</b>
                  <span>{opt.text}</span>
                </span>
              </button>
            ))}
          </div>
          {/* Single notes: which keys this player hears. */}
          {level === 'parts' && (
            <>
              <div className="ps-row">
                <span className="ps-label">Single notes</span>
                <div className="ns-letter-picks sn-key-picks" role="group" aria-label="Single notes">
                  {SN_KEY_NAMES.map((l, k) => (
                    <button
                      key={k}
                      aria-pressed={snKeys.includes(k)}
                      aria-label={k === 0 ? 'middle C' : k === 7 ? 'high C' : l}
                      className={`ns-letter-pick ns-key-${l}${snKeys.includes(k) ? ' ns-letter-pick-on' : ''}`}
                      onClick={() => toggleSnKey(k)}
                    >
                      {l}
                      {k === 7 && <sup>↑</sup>}
                    </button>
                  ))}
                </div>
              </div>
              <p className="ps-hint ps-hint-indent">{snKeysText}</p>
            </>
          )}
          {/* With chord colors, or with Single Notes as Part 2. */}
          {level !== 'tots' && (
            <label className="ps-switch-row">
              <span className="ps-switch-text">
                <b>
                  <Icon name="keys" /> Type the notes
                </b>
                <span>After the color, play its letters (red: C, E, G)</span>
              </span>
              <input
                type="checkbox"
                className="ps-switch"
                checked={notesOn}
                onChange={(e) => toggleNotes(e.target.checked)}
              />
            </label>
          )}
        </>,
      )}

      {/* NoteSpeller: what this player reads. */}
      {section(
        'notes',
        'staff',
        'NoteSpeller',
        `${CLEF_MODES.find((m) => m.id === readClef).label.replace(' clef', '')} · ${
          LEVELS.find((l) => l.id === readLevel).label
        } · ${readLetters.length === LETTERS.length ? 'All notes' : `Only ${readLetters.join(', ')}`}`,
        <>
          <div className="ps-row">
            <span className="ps-label">Clef</span>
            <div className="ns-segmented" role="radiogroup" aria-label="Clef">
              {CLEF_MODES.map((m) => (
                <button
                  key={m.id}
                  role="radio"
                  aria-checked={readClef === m.id}
                  className={`ns-segment${readClef === m.id ? ' ns-segment-active' : ''}`}
                  onClick={() => {
                    setReadClef(m.id);
                    setReadingClef(profile.id, m.id);
                  }}
                >
                  {m.label.replace(' clef', '')}
                </button>
              ))}
            </div>
          </div>
          <div className="ps-row">
            <span className="ps-label">Staff</span>
            <div className="ns-segmented" role="radiogroup" aria-label="Which part of the staff">
              {LEVELS.map((l) => (
                <button
                  key={l.id}
                  role="radio"
                  aria-checked={readLevel === l.id}
                  className={`ns-segment${readLevel === l.id ? ' ns-segment-active' : ''}`}
                  onClick={() => {
                    setReadLevel(l.id);
                    setReadingLevel(profile.id, l.id);
                  }}
                >
                  {l.label}
                </button>
              ))}
            </div>
          </div>
          <p className="ps-hint ps-hint-indent">{LEVELS.find((l) => l.id === readLevel).hint}</p>
          <div className="ps-row">
            <span className="ps-label">Notes</span>
            <div className="ns-letter-picks" role="group" aria-label="NoteSpeller notes">
              {LETTERS.map((l) => (
                <button
                  key={l}
                  aria-pressed={readLetters.includes(l)}
                  className={`ns-letter-pick${readLetters.includes(l) ? ' ns-letter-pick-on' : ''}`}
                  onClick={() => toggleReadLetter(l)}
                >
                  {l}
                </button>
              ))}
            </div>
          </div>
          <p className="ps-hint ps-hint-indent">
            {readLetters.length === LETTERS.length
              ? 'All notes. Tap a letter to leave it out.'
              : `Only ${readLetters.join(', ')}`}
          </p>
        </>,
      )}

      {/* Music Theory: how basic the quiz's terms are. */}
      {section(
        'theory',
        'book',
        'Music Theory quiz',
        `Level ${theory} · ${THEORY_LEVELS.find((l) => l.id === theory).label}`,
        <>
          <div className="ps-row">
            <span className="ps-label">Level</span>
            <div className="ns-segmented" role="radiogroup" aria-label="Theory quiz level">
              {THEORY_LEVELS.map((l) => (
                <button
                  key={l.id}
                  role="radio"
                  aria-checked={theory === l.id}
                  className={`ns-segment${theory === l.id ? ' ns-segment-active' : ''}`}
                  onClick={() => {
                    setTheory(l.id);
                    setTheoryLevel(profile.id, l.id);
                  }}
                >
                  {l.id} · {l.label}
                </button>
              ))}
            </div>
          </div>
          <p className="ps-hint ps-hint-indent">{THEORY_LEVELS.find((l) => l.id === theory).hint}</p>
        </>,
      )}
      {/* Melo's Island: a limit for players who'd build all day. */}
      {section(
        'island',
        'timer',
        "Melo's Island",
        [practiceFirst && 'After practice', islandLimit && `${GIVEN / 60} minutes after each activity`].filter(Boolean).join(' · ') || 'Open any time',
        <>
          <label className="ps-switch-row">
            <span className="ps-switch-text">
              <b>
                <Icon name="timer" /> Limit island time
              </b>
              <span>
                Each finished round or practice gives {GIVEN / 60} minutes on Melo's Island (up to {MOST / 60} saved).
                The minutes count down only while the island is open.
              </span>
            </span>
            <input
              type="checkbox"
              className="ps-switch"
              checked={islandLimit}
              onChange={(e) => {
                setIslandLimit(e.target.checked);
                setIslandLimited(profile.id, e.target.checked);
              }}
            />
          </label>
          <label className="ps-switch-row">
            <span className="ps-switch-text">
              <b>
                <Icon name="keys" /> Practice first
              </b>
              <span>
                Melo's Island and Melo's Closet open each day only after piano practice (Practice Mode), a round of
                flags (Pitch Practice) and a round of Note Speller.
              </span>
            </span>
            <input
              type="checkbox"
              className="ps-switch"
              checked={practiceFirst}
              onChange={(e) => {
                setPracticeFirstOn(e.target.checked);
                setPracticeFirst(profile.id, e.target.checked);
              }}
            />
          </label>
        </>,
      )}
      {canRemove && (
        <button className="remove-player-link" type="button" onClick={onRemove}>
          Remove player
        </button>
      )}
    </section>
  );
}

export function AddPlayerForm({ onAdd }) {
  const [name, setName] = useState('');
  return (
    <form
      className="add-profile"
      onSubmit={(e) => {
        e.preventDefault();
        onAdd(name);
        setName('');
      }}
    >
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="New player name"
        aria-label="New player name"
      />
      <button className="pill-btn-primary" type="submit">
        Add player
      </button>
    </form>
  );
}

function initialFor(user) {
  return (user?.email || '?').trim().charAt(0).toUpperCase();
}

function memberSince(user) {
  if (!user?.created_at) return null;
  const created = new Date(user.created_at);
  if (Number.isNaN(created.getTime())) return null;
  const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const days = Math.round((startOfDay(new Date()) - startOfDay(created)) / 86400000);
  return {
    date: created.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }),
    ago: days <= 0 ? 'Joined today' : days === 1 ? 'Joined yesterday' : `${days.toLocaleString()} days with PitchPop`,
  };
}

export function AccountButton({ user, onClick }) {
  if (user) {
    return (
      <button className="account-btn account-btn-signed-in" onClick={onClick} aria-label={`Account: ${user.email}`}>
        {initialFor(user)}
      </button>
    );
  }
  return (
    <button className="account-btn account-btn-signed-out" onClick={onClick} aria-label="Sign in or create account">
      <span className="account-btn-line1">Sign in</span>
      <span className="account-btn-line2">or create account</span>
    </button>
  );
}

// Whether the phone has an internet connection right now.
function useOnline() {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine !== false));
  useEffect(() => {
    const update = () => setOnline(navigator.onLine !== false);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  return online;
}

export function SyncStatus({ user, onOpenAccount }) {
  const online = useOnline();
  if (user && !online) {
    return (
      <div className="sync-status sync-status-offline">
        <span className="sync-dot sync-dot-offline" aria-hidden="true" />
        <span>
          Offline: changes are saved on this phone and sync to <strong>{user.email}</strong> when you’re back online
        </span>
      </div>
    );
  }
  if (user) {
    return (
      <div className="sync-status sync-status-on">
        <span className="sync-dot" aria-hidden="true" />
        <span>
          Synced to <strong>{user.email}</strong>
        </span>
      </div>
    );
  }
  return (
    <button className="sync-status sync-status-off" onClick={onOpenAccount}>
      <span>Saved on this device only</span>
      <span className="sync-link">Sign in to sync →</span>
    </button>
  );
}

// Choices for "How did you hear about us?" on sign-up.
const HEARD = ['Friend or family', TEACHER_HEARD, 'App Store search', 'Instagram', 'Google search', 'Other'];

// While signing in (checking the password, then getting the family's
// players), a card over the page with a spinner, so it's clear PitchPop is
// working; after a few seconds it says it can take a moment.
function SigningIn({ signUp }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setSlow(true), 4000);
    return () => clearTimeout(id);
  }, []);
  return (
    <div className="signing-in" role="status" aria-live="polite">
      <div className="signing-in-card">
        <span className="spinner spinner-big" aria-hidden="true" />
        <p className="signing-in-title">{signUp ? 'Making your account…' : 'Signing in…'}</p>
        <p className="signing-in-sub">{slow ? 'Still working. This can take a few seconds on a slow connection.' : 'Getting your family’s players'}</p>
      </div>
    </div>
  );
}

export function AccountScreen({
  user,
  playerCount,
  onSignedIn,
  onAccountDeleted,
  onOpenPlayers,
  onOpenStats,
  recoveryMode,
  onPasswordUpdated,
  startMode = 'sign-in',
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  // Sign-up asks for the grown-up's first and last name (kept on the
  // account, so the owner can see who each family is).
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  // "How did you hear about us?" (asked at sign-up; (kept on the account, for the
  // owner's Families list).
  const [heard, setHeard] = useState('');
  const [heardOther, setHeardOther] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  // Opened from an expired email link: straight to "send a new link".
  const [expiredLink] = useState(() => !user && !recoveryMode && takeExpiredEmailLink());
  const [mode, setMode] = useState(expiredLink ? 'reset-request' : startMode);
  const [error, setError] = useState(
    expiredLink ? 'That email link has expired (links work for 1 hour). Enter your email to get a new one.' : '',
  );
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    if (mode === 'sign-up' && (!firstName.trim() || !lastName.trim())) {
      setError('Please enter your first and last name.');
      return;
    }
    if (mode === 'sign-up' && (!heard || (heard === 'Other' && !heardOther.trim()))) {
      setError(heard ? 'Please say where you heard about us.' : 'Please choose how you heard about us.');
      return;
    }
    if (mode === 'sign-up' && password !== confirmPassword) {
      setError(PASSWORDS_DIFFER);
      return;
    }
    setBusy(true);
    try {
      if (mode === 'reset-request') {
        await requestPasswordReset(email);
        setNotice(`We sent a password reset link to ${email}. Open it on this device to set a new password.`);
        return;
      }
      const signedIn = mode === 'sign-in' ? await signIn(email, password) : await signUp(email, password, { firstName: firstName.trim(), lastName: lastName.trim(), heard: heard === 'Other' ? (heardOther.trim() ? `Other: ${heardOther.trim()}` : 'Other') : heard });
      if (signedIn) {
        await onSignedIn(signedIn);
        setPassword('');
        setConfirmPassword('');
      } else {
        setNotice(
          mode === 'sign-up'
            ? `Check ${email} for a link to confirm your account, then sign in here. Already have an account? Just sign in.`
            : `We sent a confirmation link to ${email}. Open it, then sign in here.`,
        );
        setMode('sign-in');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleResetPassword(e) {
    e.preventDefault();
    setError('');
    if (newPassword !== confirmNewPassword) {
      setError(PASSWORDS_DIFFER);
      return;
    }
    setBusy(true);
    try {
      await updatePassword(newPassword);
      setNewPassword('');
      setConfirmNewPassword('');
      onPasswordUpdated();
      setNotice('Your password has been updated.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSignOut() {
    await signOut();
    onSignedIn(null);
  }

  async function handleDeleteAccount() {
    setBusy(true);
    setError('');
    try {
      await deleteAccount();
      onAccountDeleted();
      setNotice('Your account and its players have been deleted.');
    } catch (err) {
      setError(`Couldn’t delete your account: ${err.message}`);
    } finally {
      setBusy(false);
    }
  }

  if (recoveryMode) {
    return (
      <div className="account-screen">
        <div className="auth-card">
          <h2 className="auth-title">Choose a new password</h2>
          <p className="auth-sub">Enter a new password for {user?.email || 'your account'}.</p>
          <form className="auth-form" onSubmit={handleResetPassword}>
            <PasswordField
              label="New password"
              autoComplete="new-password"
              value={newPassword}
              onChange={setNewPassword}
              placeholder="At least 6 characters"
            />
            <PasswordField
              label="Confirm new password"
              autoComplete="new-password"
              value={confirmNewPassword}
              onChange={setConfirmNewPassword}
              placeholder="Type it again"
            />
            {error && <div className="auth-error">{error}</div>}
            {notice && <div className="auth-notice">{notice}</div>}
            <button className="pill-btn-primary pill-btn-full" type="submit" disabled={busy}>
              {busy ? 'Please wait…' : 'Save new password'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (user) {
    const since = memberSince(user);
    return (
      <div className="account-screen">
        <div className="account-profile">
          <div className="account-avatar">{initialFor(user)}</div>
          <div className="account-email">{user.email}</div>
          <div className="account-badge">
            <span className="sync-dot" aria-hidden="true" />
            Signed in
          </div>
        </div>

        {since && (
          <div className="account-section">
            <div className="account-row">
              <span className="account-row-label">Member since</span>
              <span className="account-row-value">{since.date}</span>
            </div>
            <p className="account-row-help">{since.ago}</p>
          </div>
        )}

        <div className="account-section">
          <button className="account-row account-row-button" onClick={onOpenPlayers}>
            <span className="account-row-label">Players &amp; colors</span>
            <span className="account-row-value">
              {playerCount} {playerCount === 1 ? 'player' : 'players'} ›
            </span>
          </button>
        </div>

        {/* The owner's own stats, in a card of their own (only the owner sees it), like MathPop. */}
        {onOpenStats && (
          <div className="account-section">
            <p className="account-section-title">Only you see this</p>
            <button className="account-row account-row-button" onClick={onOpenStats}>
              <span className="account-row-label">
                <Icon name="stats" /> PitchPop stats
              </span>
              <span className="account-row-value">›</span>
            </button>
          </div>
        )}

        <button className="account-signout" onClick={handleSignOut}>
          Sign out
        </button>
        {error && <div className="auth-error">{error}</div>}
        <DeleteAccount email={user.email} lost="All its players and their progress in PitchPop and MathPop will be deleted." busy={busy} onDelete={handleDeleteAccount} />
      </div>
    );
  }

  if (mode === 'reset-request') {
    return (
      <div className="account-screen">
        <div className="auth-card">
          <h2 className="auth-title">Reset your password</h2>
          <p className="auth-sub">Enter your email and we'll send you a link to set a new password.</p>
          <form className="auth-form" onSubmit={handleSubmit}>
            <label className="auth-field">
              <span>Email</span>
              <input
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                required
              />
            </label>
            {error && <div className="auth-error">{error}</div>}
            {notice && <div className="auth-notice">{notice}</div>}
            <button className="pill-btn-primary pill-btn-full" type="submit" disabled={busy}>
              {busy ? 'Please wait…' : 'Send reset link'}
            </button>
          </form>
        </div>

        <button
          className="back-link back-link-center"
          onClick={() => {
            setMode('sign-in');
            setError('');
            setNotice('');
          }}
        >
          Back to sign in
        </button>
      </div>
    );
  }

  return (
    <div className="account-screen">
      <div className="auth-card">
        <h2 className="auth-title">{mode === 'sign-in' ? 'Sign in to PitchPop' : 'Create your family account'}</h2>
        <p className="auth-sub">Keep your players and colors in sync across all your devices.</p>

        <div className="auth-tabs" role="tablist">
          <button
            role="tab"
            aria-selected={mode === 'sign-in'}
            className={`auth-tab${mode === 'sign-in' ? ' auth-tab-active' : ''}`}
            onClick={() => {
              setMode('sign-in');
              setError('');
            }}
          >
            Sign in
          </button>
          <button
            role="tab"
            aria-selected={mode === 'sign-up'}
            className={`auth-tab${mode === 'sign-up' ? ' auth-tab-active' : ''}`}
            onClick={() => {
              setMode('sign-up');
              setError('');
            }}
          >
            Create account
          </button>
        </div>

        <form className="auth-form" onSubmit={handleSubmit}>
          {mode === 'sign-up' && (
            <div className="auth-name-row">
              <label className="auth-field">
                <span>First name</span>
                <input
                  type="text"
                  autoComplete="given-name"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  maxLength={60}
                  required
                />
              </label>
              <label className="auth-field">
                <span>Last name</span>
                <input
                  type="text"
                  autoComplete="family-name"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  maxLength={60}
                  required
                />
              </label>
            </div>
          )}
          {mode === 'sign-up' && (
            <label className="auth-field">
              <span>How did you hear about us?</span>
              <select className="auth-select" value={heard} onChange={(e) => setHeard(e.target.value)}>
                <option value="">Choose one</option>
                {HEARD.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
              {heard === 'Other' && (
                <input type="text" value={heardOther} onChange={(e) => setHeardOther(e.target.value)} maxLength={60} placeholder="Where?" aria-label="Where did you hear about us?" />
              )}
            </label>
          )}
          <label className="auth-field">
            <span>Email</span>
            <input
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              required
            />
          </label>
          <PasswordField
            label="Password"
            autoComplete={mode === 'sign-in' ? 'current-password' : 'new-password'}
            value={password}
            onChange={setPassword}
            placeholder={mode === 'sign-in' ? 'Your password' : 'At least 6 characters'}
          />
          {mode === 'sign-up' && (
            <PasswordField
              label="Confirm password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={setConfirmPassword}
              placeholder="Type it again"
            />
          )}
          {mode === 'sign-in' && (
            <button
              type="button"
              className="auth-forgot-link"
              onClick={() => {
                setMode('reset-request');
                setError('');
                setNotice('');
              }}
            >
              Forgot password?
            </button>
          )}
          {error && <div className="auth-error">{error}</div>}
          {notice && <div className="auth-notice">{notice}</div>}
          <button className="pill-btn-primary pill-btn-full" type="submit" disabled={busy}>
            {busy ? (
              <span className="auth-busy">
                <span className="spinner" aria-hidden="true" />
                {mode === 'sign-in' ? 'Signing in…' : mode === 'sign-up' ? 'Making your account…' : 'Please wait…'}
              </span>
            ) : mode === 'sign-in' ? (
              'Sign in'
            ) : (
              'Create account'
            )}
          </button>
        </form>
        {busy && (mode === 'sign-in' || mode === 'sign-up') && <SigningIn signUp={mode === 'sign-up'} />}
      </div>
    </div>
  );
}
