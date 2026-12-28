// Sound off (the speaker button in the header): when it's off, nothing in
// the app makes a sound, so it never takes the phone's audio (or the car's
// Bluetooth) from whatever is playing, like music in the car. Blocked at
// the source, for every sound in the app: speech, Web Audio (chimes, the
// opening sound, notes) and audio elements. The iPhone's audio session is
// set to "ambient", which mixes with other apps instead of stopping them.
// Remembered on this device. Loaded first (main.jsx), before any sound.
const KEY = 'pitchpop-sound-off-v1';
let off = false;
try {
  off = localStorage.getItem(KEY) === '1';
} catch {
  /* private mode */
}
const listeners = new Set();
const contexts = new Set();

export const soundIsOff = () => off;
export function onSoundOffChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function ambient() {
  try {
    if (navigator.audioSession) navigator.audioSession.type = 'ambient';
  } catch {
    /* ignore */
  }
}
export function setSoundOff(on) {
  if (on === off) return;
  off = on;
  try {
    localStorage.setItem(KEY, on ? '1' : '0');
  } catch {
    /* private mode */
  }
  if (on) {
    try {
      origCancel?.call(window.speechSynthesis);
    } catch {
      /* ignore */
    }
    contexts.forEach((c) => {
      if (c.state === 'running') origSuspend.call(c).catch(() => {});
    });
    document.querySelectorAll('audio, video').forEach((m) => m.pause());
    ambient();
  }
  listeners.forEach((fn) => fn(on));
}

let origCancel = null;
let origSuspend = null;
if (typeof window !== 'undefined') {
  // Speech
  const synth = window.speechSynthesis;
  if (synth) {
    const speak = synth.speak.bind(synth);
    origCancel = synth.cancel;
    try {
      synth.speak = (u) => (off ? undefined : speak(u));
    } catch {
      /* read-only on some browsers */
    }
  }
  // Web Audio: every context is kept quiet while sound is off.
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (Ctx) {
    const proto = Ctx.prototype;
    const resume = proto.resume;
    origSuspend = proto.suspend;
    proto.resume = function (...args) {
      if (off) return Promise.resolve();
      return resume.apply(this, args);
    };
    // While sound is off, the app gets a silent stand-in that never
    // touches the phone's audio at all: even a paused real one can make
    // iPhone switch audio on and grab the car's Bluetooth from Spotify.
    const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const Wrapped = function (...args) {
      if (off && Offline) {
        const quiet = new Offline(1, 2205, 22050);
        Object.defineProperty(quiet, 'state', { get: () => 'suspended' });
        quiet.__silent = true;
        quiet.resume = () => Promise.resolve();
        quiet.suspend = () => Promise.resolve();
        quiet.close = () => Promise.resolve();
        return quiet;
      }
      const ctx = new Ctx(...args);
      contexts.add(ctx);
      // Some browsers start a context running on their own a moment later.
      const hush = () => {
        if (off && ctx.state === 'running') origSuspend.call(ctx).catch(() => {});
      };
      hush();
      ctx.addEventListener?.('statechange', hush);
      return ctx;
    };
    Wrapped.prototype = proto;
    if (window.AudioContext) window.AudioContext = Wrapped;
    if (window.webkitAudioContext) window.webkitAudioContext = Wrapped;
  }
  // Audio and video elements
  if (window.HTMLMediaElement) {
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (...args) {
      if (off) return Promise.resolve();
      return play.apply(this, args);
    };
  }
  // The app's own code sets "playback" when a sound starts; keep it
  // "ambient" while sound is off.
  try {
    const as = navigator.audioSession;
    if (as) {
      const desc = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(as), 'type');
      if (desc && desc.set && desc.get) {
        Object.defineProperty(as, 'type', {
          configurable: true,
          get() {
            return desc.get.call(as);
          },
          set(v) {
            desc.set.call(as, off ? 'ambient' : v);
          },
        });
      }
      if (off) ambient();
    }
  } catch {
    /* ignore */
  }
}

// Leaving the app (home screen, another app, the screen locked): every
// sound stops right away (speech, chords, chimes, the metronome, audio),
// instead of playing on in the background. Sounds start again with the
// next one the app plays.
if (typeof document !== 'undefined') {
  const stopAll = () => {
    try {
      (origCancel || window.speechSynthesis?.cancel)?.call(window.speechSynthesis);
    } catch {
      /* ignore */
    }
    contexts.forEach((c) => {
      if (c.state === 'running') (origSuspend || c.suspend).call(c).catch(() => {});
    });
    document.querySelectorAll('audio, video').forEach((m) => {
      try {
        m.pause();
      } catch {
        /* ignore */
      }
    });
    window.dispatchEvent(new Event('app-left'));
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') stopAll();
  });
  window.addEventListener('pagehide', stopAll);
  // The iPhone app's own "going to the background" signal (Capacitor).
  document.addEventListener('pause', stopAll);
}
