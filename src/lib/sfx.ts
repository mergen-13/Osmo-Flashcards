/**
 * Short sound effects, made on the spot with the browser's sound engine (no audio files,
 * nothing to download, nothing borrowed). Off switch: Settings → Sound effects.
 */
import { getPrefs } from './prefs';

export type Sfx = 'good' | 'bad' | 'done';

let ctx: AudioContext | null = null;

function engine(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx ??= new Ctor();
    // Phones keep sound asleep until the first tap; answers are taps, so this wakes it
    if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
    return ctx;
  } catch {
    return null;
  }
}

/** One soft note: quick attack, gentle fade. */
function note(ac: AudioContext, freq: number, start: number, length: number, volume: number, type: OscillatorType = 'sine') {
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
  osc.connect(gain).connect(ac.destination);
  osc.start(start);
  osc.stop(start + length + 0.02);
}

export function playSfx(kind: Sfx): void {
  if (!getPrefs().sounds) return;
  const ac = engine();
  if (!ac) return;
  try {
    const t0 = ac.currentTime + 0.005;
    if (kind === 'good') {
      // two bright notes going up
      note(ac, 659.25, t0, 0.14, 0.11, 'triangle');
      note(ac, 987.77, t0 + 0.085, 0.2, 0.11, 'triangle');
    } else if (kind === 'bad') {
      // one low, soft note going down: clear, not a punishment
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(233.08, t0);
      osc.frequency.exponentialRampToValueAtTime(174.61, t0 + 0.22);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(0.13, t0 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.26);
      osc.connect(gain).connect(ac.destination);
      osc.start(t0);
      osc.stop(t0 + 0.3);
    } else {
      // session finished: a small rising chord
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => note(ac, f, t0 + i * 0.09, 0.32, 0.1, 'triangle'));
    }
  } catch {
    // sound is a nicety; never let it break an answer
  }
}
