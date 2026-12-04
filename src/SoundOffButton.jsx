import { useEffect, useState } from 'react';
import { onSoundOffChange, setSoundOff, soundIsOff } from './muteGuard.js';

// The header's speaker: one tap turns all of the app's sound off (so music
// in the car keeps playing), another turns it back on.
export default function SoundOffButton({ onChange }) {
  const [off, setOff] = useState(soundIsOff);
  useEffect(() => onSoundOffChange(setOff), []);
  return (
    <button
      type="button"
      className={`sound-off-btn${off ? ' sound-off-on' : ''}`}
      aria-pressed={off}
      aria-label={off ? 'Sound is off. Tap to turn sound on' : 'Sound is on. Tap to turn sound off'}
      title={off ? 'Sound off' : 'Sound on'}
      onClick={() => {
        const next = !off;
        if (onChange) onChange(next);
        else setSoundOff(next);
      }}
    >
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
        <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />
        {off ? (
          <path d="M16 9l5 6M21 9l-5 6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        ) : (
          <path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" />
        )}
      </svg>
    </button>
  );
}
