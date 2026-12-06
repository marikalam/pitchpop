import { useEffect, useRef, useState } from 'react';
import { freshAudioContext, outputFor, playOutLoud, wakeContext } from './soundBus.js';
import Icon from './Icon.jsx';

// A basic metronome: one click per quarter note, each played the moment
// it's due by a fast timer. The tempo is remembered on this device.
const BPM_KEY = 'pitchpop-metronome-bpm-v1';
const MIN_BPM = 40;
const MAX_BPM = 208;
const DEFAULT_BPM = 80;

// The Italian tempo word musicians use for a speed.
function tempoName(bpm) {
  if (bpm <= 60) return 'Largo';
  if (bpm <= 76) return 'Adagio';
  if (bpm <= 108) return 'Andante';
  if (bpm <= 120) return 'Moderato';
  if (bpm <= 168) return 'Allegro';
  return 'Presto';
}

const clampBpm = (n) => Math.min(MAX_BPM, Math.max(MIN_BPM, Math.round(n)));

function loadBpm() {
  try {
    const saved = Number(localStorage.getItem(BPM_KEY));
    if (saved) return clampBpm(saved);
  } catch {
    /* ignore */
  }
  return DEFAULT_BPM;
}

// One tick, like a mechanical metronome: a very short burst of noise
// through a band-pass filter gives the woody "tok", and a short sine under
// it gives it a clear pitch. Both are kept fairly low (around 1 kHz and
// below) so the click isn't shrill, and die away within about 40 ms.
function noiseBuffer(ctx) {
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.05), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

// Plays through the same output as Pitch Practice's chords (boosted, and
// set to play out loud like a video app).
function scheduleClick(ctx, time, noise) {
  const out = outputFor(ctx);
  const src = ctx.createBufferSource();
  src.buffer = noise;
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = 1100;
  band.Q.value = 4;
  const body = ctx.createGain();
  body.gain.setValueAtTime(0.0001, time);
  body.gain.exponentialRampToValueAtTime(3, time + 0.001);
  body.gain.exponentialRampToValueAtTime(0.0001, time + 0.04);
  src.connect(band).connect(body).connect(out);
  src.start(time);
  src.stop(time + 0.05);

  const edge = ctx.createOscillator();
  edge.type = 'sine';
  edge.frequency.value = 800;
  const edgeGain = ctx.createGain();
  edgeGain.gain.setValueAtTime(0.0001, time);
  edgeGain.gain.exponentialRampToValueAtTime(0.8, time + 0.002);
  edgeGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.035);
  edge.connect(edgeGain).connect(out);
  edge.start(time);
  edge.stop(time + 0.045);
}

export default function Metronome({ engine, hidden = false }) {
  const [bpm, setBpm] = useState(loadBpm);
  const [running, setRunning] = useState(false);
  const [beat, setBeat] = useState(0); // bumps on every click, for the flash
  const ctxRef = useRef(null);
  const noiseRef = useRef(null);
  const bpmRef = useRef(bpm);

  useEffect(() => {
    bpmRef.current = bpm;
    try {
      localStorage.setItem(BPM_KEY, String(bpm));
    } catch {
      /* ignore */
    }
  }, [bpm]);

  // Timed by the page's own clock, not the audio clock (an iPhone can leave
  // that paused, and then nothing ever clicked): each click sounds the
  // moment it's due.
  useEffect(() => {
    if (!running) return undefined;
    let next = performance.now() + 50;
    const id = setInterval(() => {
      let ctx = ctxRef.current;
      // The piano may have started its sound afresh (after the phone was
      // locked, a call...): keep clicking on the new one.
      if (ctx.state === 'closed') {
        ctx = ctxRef.current = engine.ensureAudio();
        noiseRef.current = noiseBuffer(ctx);
      }
      const now = performance.now();
      if (now < next) return;
      // Late by more than a beat (the phone was busy): pick up from now.
      if (now - next > (60 / bpmRef.current) * 1000) next = now;
      scheduleClick(ctx, ctx.currentTime, noiseRef.current);
      setBeat((b) => b + 1);
      // A tempo change takes effect from the next click.
      next += (60 / bpmRef.current) * 1000;
    }, 5);
    return () => clearInterval(id);
  }, [running]);

  async function toggle() {
    if (running) {
      setRunning(false);
      return;
    }
    // The piano's own audio (the one Pitch Practice plays through), woken
    // on the tap itself: phones only allow audio started by a tap.
    playOutLoud();
    freshAudioContext();
    ctxRef.current = engine.ensureAudio();
    await wakeContext(ctxRef.current);
    if (noiseRef.current && noiseRef.current.sampleRate !== ctxRef.current.sampleRate) noiseRef.current = null;
    if (!noiseRef.current) noiseRef.current = noiseBuffer(ctxRef.current);
    setRunning(true);
  }

  const change = (delta) => setBpm((b) => clampBpm(b + delta));

  return (
    <section className="practice-card practice-card-metronome" aria-label="Metronome" hidden={hidden}>
      <div className="practice-card-title"><Icon name="notes" /> Metronome</div>
      {/* Four beat lights, the first of each bar a little bigger. */}
      <div className="metronome-beats" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={`metronome-beat${running && beat > 0 && (beat - 1) % 4 === i ? ' is-on' : ''}${i === 0 ? ' is-first' : ''}`} />
        ))}
      </div>
      <div className="metronome-row">
        <button className="practice-step" onClick={() => change(-1)} disabled={bpm <= MIN_BPM} aria-label="Slower">
          −
        </button>
        <div className="metronome-tempo">
          <span className="metronome-bpm" aria-live="polite">
            {bpm}
          </span>
          <span className="metronome-unit">beats per minute · {tempoName(bpm)}</span>
        </div>
        <button className="practice-step" onClick={() => change(1)} disabled={bpm >= MAX_BPM} aria-label="Faster">
          +
        </button>
      </div>
      <input
        className="metronome-slider"
        type="range"
        min={MIN_BPM}
        max={MAX_BPM}
        value={bpm}
        onChange={(e) => setBpm(clampBpm(Number(e.target.value)))}
        aria-label="Tempo"
      />
      <button className={running ? 'pill-btn-secondary pill-btn-full' : 'pill-btn-primary pill-btn-full metronome-go'} onClick={toggle}>
        {running ? '■ Stop' : '▶\uFE0E Start metronome'}
      </button>
    </section>
  );
}
