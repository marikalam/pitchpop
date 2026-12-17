import { noteText } from './i18n.js';
import { audioContext, currentSound, freshAudioContext, isMuted, later, outputFor, playBuffer, soundOutput, wakeContext } from './soundBus.js';
import { freqMidi, loadPianoSamples, pianoSample } from './pianoSamples.js';

// Sharps are for the Piano screen's black keys; everything else uses the
// seven natural letters.
const NOTE_SEMITONE = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
const SAMPLE_RATE = 44100;

function freq(note, octave) {
  const semitone = (octave - 4) * 12 + (NOTE_SEMITONE[note] - 9);
  return 440 * Math.pow(2, semitone / 12);
}

// A note's name for the screen: C# shows as C♯ (in Japanese, ド♯).
export function noteLabel(note) {
  return noteText(note.replace('#', '♯'));
}

export function bassOctave(note) {
  return note === 'A' || note === 'B' ? 3 : 4;
}

export function buildVoicing(notes) {
  const voiced = [];
  let prevAbs = -Infinity;
  notes.forEach((note, i) => {
    let octave = i === 0 ? bassOctave(note) : voiced[voiced.length - 1].octave;
    let abs = (octave - 4) * 12 + NOTE_SEMITONE[note];
    while (abs <= prevAbs) {
      octave += 1;
      abs = (octave - 4) * 12 + NOTE_SEMITONE[note];
    }
    voiced.push({ note, octave });
    prevAbs = abs;
  });
  return voiced;
}

function buildImpulse(ctx, duration, decay) {
  const rate = ctx.sampleRate;
  const length = Math.floor(rate * duration);
  const impulse = ctx.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
    }
  }
  return impulse;
}

function buildNoiseBuffer(ctx, duration) {
  const length = Math.floor(ctx.sampleRate * duration);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  }
  return buffer;
}

function scheduleNote(ctx, compressor, reverbSend, noiseBuffer, startTime, freqHz, duration) {
  const harmonics = [1, 2, 3, 4, 5, 6];
  const amps = [1, 0.55, 0.3, 0.17, 0.1, 0.06];
  const decayScale = [1, 0.8, 0.6, 0.45, 0.34, 0.26];
  const baseGain = 0.16;

  harmonics.forEach((h, idx) => {
    const stretch = 1 + 0.0004 * h * h;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freqHz * h * stretch;

    const env = ctx.createGain();
    const peak = amps[idx] * baseGain;
    const noteDuration = duration * decayScale[idx];
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(peak, startTime + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + noteDuration);

    osc.connect(env);
    env.connect(compressor);
    env.connect(reverbSend);

    osc.start(startTime);
    osc.stop(startTime + noteDuration + 0.05);
  });

  const hammer = ctx.createBufferSource();
  hammer.buffer = noiseBuffer;
  const hammerFilter = ctx.createBiquadFilter();
  hammerFilter.type = 'bandpass';
  hammerFilter.frequency.value = freqHz * 2.2;
  hammerFilter.Q.value = 0.8;
  const hammerGain = ctx.createGain();
  hammerGain.gain.setValueAtTime(0.05, startTime);
  hammerGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.06);
  hammer.connect(hammerFilter).connect(hammerGain).connect(compressor);
  hammer.start(startTime);
}

// Renders a chord to a plain audio buffer offline (not in real time), so
// playback is a single cheap AudioBufferSourceNode instead of ~20 live
// oscillator/convolver nodes per tap. Live synthesis on every play was
// causing audio dropouts over Bluetooth - pre-rendering once and just
// streaming the result out fixes that regardless of output device.
async function renderChordBuffer(notes) {
  const duration = 3.0;
  const OfflineCtx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const offline = new OfflineCtx(2, Math.ceil(SAMPLE_RATE * duration), SAMPLE_RATE);

  const compressor = offline.createDynamicsCompressor();
  compressor.threshold.value = -12;
  compressor.knee.value = 18;
  compressor.ratio.value = 4;
  compressor.attack.value = 0.003;
  compressor.release.value = 0.25;
  compressor.connect(offline.destination);

  const convolver = offline.createConvolver();
  convolver.buffer = buildImpulse(offline, 2.0, 3.0);
  const reverbSend = offline.createGain();
  reverbSend.gain.value = 0.55;
  reverbSend.connect(convolver);
  convolver.connect(compressor);

  const noiseBuffer = buildNoiseBuffer(offline, 0.08);

  buildVoicing(notes).forEach(({ note, octave }) => {
    scheduleNote(offline, compressor, reverbSend, noiseBuffer, 0.02, freq(note, octave), 2.4);
  });

  return offline.startRendering();
}

// Same voicing/instrument as the real chord, broken up and then put back
// together: each note on its own in quick succession (C, E, G), then all of
// them at once, so the player hears how the separate notes make the chord.
async function renderNoteSequenceBuffer(notes) {
  const interval = 0.3;
  const noteDuration = 0.9;
  const chordStart = 0.1 + notes.length * interval + 0.15;
  const chordDuration = 1.6;
  const duration = chordStart + chordDuration + 1.2;
  const OfflineCtx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const offline = new OfflineCtx(2, Math.ceil(SAMPLE_RATE * duration), SAMPLE_RATE);

  const compressor = offline.createDynamicsCompressor();
  compressor.threshold.value = -12;
  compressor.knee.value = 18;
  compressor.ratio.value = 4;
  compressor.attack.value = 0.003;
  compressor.release.value = 0.25;
  compressor.connect(offline.destination);

  const convolver = offline.createConvolver();
  convolver.buffer = buildImpulse(offline, 2.0, 3.0);
  const reverbSend = offline.createGain();
  reverbSend.gain.value = 0.55;
  reverbSend.connect(convolver);
  convolver.connect(compressor);

  const noiseBuffer = buildNoiseBuffer(offline, 0.08);

  const voicing = buildVoicing(notes);
  voicing.forEach(({ note, octave }, i) => {
    scheduleNote(offline, compressor, reverbSend, noiseBuffer, 0.1 + i * interval, freq(note, octave), noteDuration);
  });
  voicing.forEach(({ note, octave }) => {
    scheduleNote(offline, compressor, reverbSend, noiseBuffer, chordStart, freq(note, octave), chordDuration);
  });

  return offline.startRendering();
}

// One note at an exact octave - for NoteSpeller, where the note on the
// staff has a real pitch (the treble C is middle C, not whatever octave
// buildVoicing would pick for a lone letter).
async function renderPitchBuffer(note, octave) {
  return renderToneBuffer(freq(note, octave));
}

// One note at an exact pitch in Hz (also the Scales screen's notes). A
// short one (for fast exercises like Hanon) rings 0.5 s instead of 1.4 s,
// so dozens of quick notes don't pile up into a blur.
async function renderToneBuffer(freqHz, short = false) {
  const noteDuration = short ? 0.5 : 1.4;
  const duration = 0.05 + noteDuration + (short ? 0.5 : 1.2);
  const OfflineCtx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const offline = new OfflineCtx(2, Math.ceil(SAMPLE_RATE * duration), SAMPLE_RATE);

  const compressor = offline.createDynamicsCompressor();
  compressor.threshold.value = -12;
  compressor.knee.value = 18;
  compressor.ratio.value = 4;
  compressor.attack.value = 0.003;
  compressor.release.value = 0.25;
  compressor.connect(offline.destination);

  const convolver = offline.createConvolver();
  convolver.buffer = buildImpulse(offline, 2.0, 3.0);
  const reverbSend = offline.createGain();
  reverbSend.gain.value = 0.55;
  reverbSend.connect(convolver);
  convolver.connect(compressor);

  const noiseBuffer = buildNoiseBuffer(offline, 0.08);
  scheduleNote(offline, compressor, reverbSend, noiseBuffer, 0.05, freqHz, noteDuration);

  return offline.startRendering();
}

export class PianoEngine {
  constructor() {
    this.ctx = null;
    this.bufferCache = new Map();
    this.pendingRenders = new Map();
    // The recorded grand piano (pianoSamples.js), decoded ahead of time
    // (no user tap needed for that).
    const OfflineCtx = typeof window !== 'undefined' && (window.OfflineAudioContext || window.webkitOfflineAudioContext);
    if (OfflineCtx) loadPianoSamples(new OfflineCtx(2, 1, SAMPLE_RATE));
  }

  // One note of the recorded grand piano (a MIDI number, may be
  // fractional). False while the recordings aren't loaded, so the caller
  // plays the synthesized piano instead.
  playPianoNote(ctx, midi, { when = 0, volume = 1, releaseAt } = {}) {
    const sample = pianoSample(midi);
    if (!sample) return false;
    playBuffer(ctx, sample.buffer, volume, when, { rate: sample.rate, releaseAt });
    return true;
  }

  ensureAudio() {
    // Inside a tap, a stuck context (after the app was closed and opened
    // again) is swapped for a new one that plays.
    let tap = false;
    try {
      tap = !!navigator.userActivation?.isActive;
    } catch {
      /* ignore */
    }
    this.ctx = tap ? freshAudioContext() : audioContext();
    return this.ctx;
  }

  getChordBuffer(notes) {
    const key = notes.join('');
    if (this.bufferCache.has(key)) return Promise.resolve(this.bufferCache.get(key));
    if (this.pendingRenders.has(key)) return this.pendingRenders.get(key);

    const promise = renderChordBuffer(notes).then((buffer) => {
      this.bufferCache.set(key, buffer);
      this.pendingRenders.delete(key);
      return buffer;
    });
    this.pendingRenders.set(key, promise);
    return promise;
  }

  // Renders every chord (and its note-by-note sequence) ahead of time
  // (offline rendering needs no user gesture) so the very first tap or
  // answer reveal of each color is already cached.
  prewarm(notesLists) {
    notesLists.forEach((notes) => {
      this.getChordBuffer(notes);
      this.getNoteSequenceBuffer(notes);
    });
  }

  async playChord(notes) {
    const ctx = this.ensureAudio();
    await wakeContext(ctx);
    const buffer = await this.getChordBuffer(notes);
    playBuffer(ctx, buffer);
  }

  getNoteSequenceBuffer(notes) {
    const key = `seq:${notes.join('')}`;
    if (this.bufferCache.has(key)) return Promise.resolve(this.bufferCache.get(key));
    if (this.pendingRenders.has(key)) return this.pendingRenders.get(key);

    const promise = renderNoteSequenceBuffer(notes).then((buffer) => {
      this.bufferCache.set(key, buffer);
      this.pendingRenders.delete(key);
      return buffer;
    });
    this.pendingRenders.set(key, promise);
    return promise;
  }

  getPitchBuffer(note, octave) {
    const key = `pitch:${note}${octave}`;
    if (this.bufferCache.has(key)) return Promise.resolve(this.bufferCache.get(key));
    if (this.pendingRenders.has(key)) return this.pendingRenders.get(key);

    const promise = renderPitchBuffer(note, octave).then((buffer) => {
      this.bufferCache.set(key, buffer);
      this.pendingRenders.delete(key);
      return buffer;
    });
    this.pendingRenders.set(key, promise);
    return promise;
  }

  async playPitch(note, octave) {
    const ctx = this.ensureAudio();
    await wakeContext(ctx);
    if (this.playPianoNote(ctx, freqMidi(freq(note, octave)))) return;
    const buffer = await this.getPitchBuffer(note, octave);
    playBuffer(ctx, buffer);
  }

  getToneBuffer(freqHz, short = false) {
    const key = `tone${short ? 's' : ''}:${freqHz.toFixed(2)}`;
    if (this.bufferCache.has(key)) return Promise.resolve(this.bufferCache.get(key));
    if (this.pendingRenders.has(key)) return this.pendingRenders.get(key);
    const promise = renderToneBuffer(freqHz, short).then((buffer) => {
      this.bufferCache.set(key, buffer);
      this.pendingRenders.delete(key);
      return buffer;
    });
    this.pendingRenders.set(key, promise);
    return promise;
  }

  // Plays exact pitches (Hz) one after another, 0.3 s apart, each note the
  // way the Piano screen plays a key. Resolves once the notes are ready and
  // the first one has started; newSound() cancels the rest.
  async playMelody(freqs) {
    const ctx = this.ensureAudio();
    await wakeContext(ctx);
    if (pianoSample(60)) {
      // Each note let go as the next one sounds (legato), the last left
      // to ring.
      const start = ctx.currentTime + 0.05;
      freqs.forEach((f, i) => {
        const when = start + i * 0.3;
        this.playPianoNote(ctx, freqMidi(f), { when, releaseAt: i < freqs.length - 1 ? when + 0.36 : undefined });
      });
      return;
    }
    const soundId = currentSound();
    const buffers = await Promise.all(freqs.map((f) => this.getToneBuffer(f)));
    if (soundId !== currentSound()) return;
    buffers.forEach((buffer, i) => {
      if (i === 0) playBuffer(ctx, buffer);
      else later(() => playBuffer(ctx, buffer), i * 300);
    });
  }

  // Plays chords of exact pitches (each a list of Hz) one after another,
  // gapMs apart; like playMelody, resolves once the first has started.
  async playChords(chords, gapMs) {
    const ctx = this.ensureAudio();
    await wakeContext(ctx);
    if (pianoSample(60)) {
      const start = ctx.currentTime + 0.05;
      const gap = gapMs / 1000;
      chords.forEach((chord, i) => {
        const when = start + i * gap;
        const releaseAt = i < chords.length - 1 ? when + gap * 0.95 : undefined;
        chord.forEach((f) => this.playPianoNote(ctx, freqMidi(f), { when, volume: 0.4, releaseAt }));
      });
      return;
    }
    const soundId = currentSound();
    const buffers = await Promise.all(chords.map((chord) => Promise.all(chord.map((f) => this.getToneBuffer(f)))));
    if (soundId !== currentSound()) return;
    buffers.forEach((chord, i) => {
      // Quieter per note, so six notes together don't distort.
      const playChord = () => chord.forEach((buffer) => playBuffer(ctx, buffer, 0.4));
      if (i === 0) playChord();
      else later(playChord, i * gapMs);
    });
  }

  // Plays short notes at exact times on the audio clock: events are
  // { at: seconds from the start, freqs: [Hz, ...] }. For long, quick
  // passages (Hanon), where timers would drift. Resolves once it has
  // started; newSound() stops the rest.
  async playTimed(events, volume = 0.5) {
    const ctx = this.ensureAudio();
    await wakeContext(ctx);
    if (pianoSample(60)) {
      // Each note held until the next one starts, like fingers on keys;
      // the last rings on.
      const start = ctx.currentTime + 0.08;
      const loud = Math.min(1, volume * 2);
      events.forEach((e, i) => {
        const next = events[i + 1];
        const releaseAt = next ? start + next.at + 0.03 : undefined;
        e.freqs.forEach((f) => this.playPianoNote(ctx, freqMidi(f), { when: start + e.at, volume: loud, releaseAt }));
      });
      return;
    }
    const soundId = currentSound();
    const freqs = [...new Set(events.flatMap((e) => e.freqs))];
    const buffers = new Map(await Promise.all(freqs.map(async (f) => [f, await this.getToneBuffer(f, true)])));
    if (soundId !== currentSound()) return;
    const start = ctx.currentTime + 0.08;
    events.forEach((e) => e.freqs.forEach((f) => playBuffer(ctx, buffers.get(f), volume, start + e.at)));
  }

  async playNoteSequence(notes) {
    const ctx = this.ensureAudio();
    await wakeContext(ctx);
    const buffer = await this.getNoteSequenceBuffer(notes);
    playBuffer(ctx, buffer);
  }
}

const ensureChimeAudio = audioContext;

function chimeTone(ctx, out, freqHz, startTime, duration, peak) {
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.value = freqHz;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.linearRampToValueAtTime(peak, startTime + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
  osc.connect(gain).connect(out);
  osc.start(startTime);
  osc.stop(startTime + duration + 0.02);
  return osc;
}

export function playCorrectChime() {
  const ctx = ensureChimeAudio();
  const now = ctx.currentTime + 0.01;
  const oscs = [];
  const out = soundOutput(ctx, oscs, now + 0.5);
  oscs.push(chimeTone(ctx, out, 523.25, now, 0.16, 0.18));
  oscs.push(chimeTone(ctx, out, 659.25, now + 0.09, 0.22, 0.18));
  oscs.push(chimeTone(ctx, out, 783.99, now + 0.18, 0.3, 0.18));
}

// Tapping the PitchPop logo: a bubbly "pop", a quick run up a rainbow of
// notes and a bright chord to end on - about a second and a half, loud
// enough to be sure the sound is on. Waits for the sound to wake first
// (after the lock screen it may be paused), so the start isn't lost. It
// isn't one of the sounds a new sound stops: tapping the logo also leaves
// the screen, which would otherwise cut it off.
export async function playLogoPop() {
  if (isMuted()) return;
  const ctx = ensureChimeAudio();
  await wakeContext(ctx);
  const now = ctx.currentTime + 0.02;
  const oscs = [];
  const out = ctx.createGain();
  out.connect(outputFor(ctx));
  const pop = ctx.createOscillator();
  pop.type = 'sine';
  pop.frequency.setValueAtTime(260, now);
  pop.frequency.exponentialRampToValueAtTime(980, now + 0.1);
  const popGain = ctx.createGain();
  popGain.gain.setValueAtTime(0.0001, now);
  popGain.gain.linearRampToValueAtTime(0.45, now + 0.012);
  popGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
  pop.connect(popGain).connect(out);
  pop.start(now);
  pop.stop(now + 0.18);
  oscs.push(pop);
  // C E G C E G, then C E G C together.
  [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98].forEach((hz, i) => {
    oscs.push(chimeTone(ctx, out, hz, now + 0.16 + i * 0.08, 0.4, 0.22));
  });
  [523.25, 659.25, 783.99, 1046.5].forEach((hz) => {
    oscs.push(chimeTone(ctx, out, hz, now + 0.7, 0.9, 0.16));
  });
}

export function playWrongBuzz() {
  const ctx = ensureChimeAudio();
  const now = ctx.currentTime + 0.01;
  const osc = ctx.createOscillator();
  osc.type = 'square';
  osc.frequency.setValueAtTime(190, now);
  osc.frequency.exponentialRampToValueAtTime(95, now + 0.26);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(0.1, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
  osc.connect(gain).connect(soundOutput(ctx, [osc], now + 0.32));
  osc.start(now);
  osc.stop(now + 0.32);
}

// Stickers: a bubbly "bloop" when one is tapped or picked...
export function playStickerPick() {
  const ctx = ensureChimeAudio();
  const now = ctx.currentTime + 0.01;
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(520, now);
  osc.frequency.exponentialRampToValueAtTime(1250, now + 0.11);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(0.2, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
  const out = soundOutput(ctx, [osc], now + 0.4);
  osc.connect(gain).connect(out);
  osc.start(now);
  osc.stop(now + 0.18);
  chimeTone(ctx, out, 1567.98, now + 0.1, 0.18, 0.07);
}

// ...and a soft "pat" and a little twinkle when it's stuck in the book.
export function playStickerStick() {
  const ctx = ensureChimeAudio();
  const now = ctx.currentTime + 0.01;
  const pat = ctx.createOscillator();
  pat.type = 'sine';
  pat.frequency.setValueAtTime(260, now);
  pat.frequency.exponentialRampToValueAtTime(120, now + 0.09);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(0.28, now + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
  const out = soundOutput(ctx, [pat], now + 0.8);
  pat.connect(gain).connect(out);
  pat.start(now);
  pat.stop(now + 0.14);
  [1046.5, 1318.51, 1567.98, 2093].forEach((f, i) => chimeTone(ctx, out, f, now + 0.1 + i * 0.07, 0.22, 0.08));
}
