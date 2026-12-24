import { useEffect, useRef, useState } from 'react';
import Avatar from './Avatar.jsx';
import Icon from './Icon.jsx';

// "Playing as": the player pill in the header, next to the account button,
// picks which player is playing. Signed in, it also leads to the family's
// Players & colors settings. The rest of the app lives in the ☰ menu
// (MainMenu).
export default function ProfileSwitcher({ profile, profiles, colors, onChange, onOpenSettings }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const current = profiles.find((p) => p.id === profile) || profiles[0];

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
    <div className="profile-switcher" ref={ref}>
      <button
        className="profile-pill"
        onClick={() => {
          // On iPhones the tap that picks something in another header menu
          // (the language menu) could also land here and open this one:
          // ignore taps right after a menu choice.
          if (Date.now() - (window.__pitchpopMenuPickedAt || 0) < 600) return;
          setOpen((o) => !o);
        }}
        aria-expanded={open}
        aria-label={`Playing as ${current.name}. Change player.`}
      >
        <Avatar profile={profile} size={26} />
        <span className="profile-pill-name">{current.name}</span>
        <span className="profile-pill-chevron" aria-hidden="true">▾</span>
      </button>
      {open && (
        <div className="profile-menu">
          {profiles.map((p) => (
            <button
              key={p.id}
              className={`profile-menu-item${p.id === profile ? ' profile-menu-item-active' : ''}`}
              onClick={() => {
                onChange(p.id);
                setOpen(false);
              }}
            >
              <Avatar profile={p.id} size={24} />
              <span>{p.name}</span>
              <span className="profile-level" aria-label={`Learning ${p.colors.join(', ')}`}>
                {/* In the flags' order: black, blue, red, yellow... */}
                {colors
                  .filter((c) => p.colors.includes(c.name))
                  .map((color) => (
                    <span key={color.name} className="profile-level-bar" style={{ background: color.hex }} />
                  ))}
              </span>
            </button>
          ))}
          <div className="profile-menu-section">
            <button
              className="profile-settings-item"
              onClick={() => {
                onOpenSettings();
                setOpen(false);
              }}
            >
              <Icon name="gear" /> <span>Settings</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
