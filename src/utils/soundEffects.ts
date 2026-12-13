let audioCtx: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  frequency: number,
  duration: number,
  type: OscillatorType,
  startOffset = 0,
  volume = 0.08,
): void {
  const ctx = getContext();
  if (!ctx) return;

  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(frequency, now);

  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + duration);
}

export function playCorrectSound(): void {
  playTone(587.33, 0.11, 'triangle', 0, 0.1);
  playTone(880, 0.18, 'triangle', 0.09, 0.1);
}

export function playWrongSound(): void {
  playTone(220, 0.14, 'sawtooth', 0, 0.07);
  playTone(165, 0.22, 'sawtooth', 0.11, 0.07);
}

export function playPassSound(): void {
  playTone(440, 0.09, 'sine', 0, 0.07);
  playTone(523.25, 0.1, 'sine', 0.07, 0.06);
}

export function playFinishSound(): void {
  playTone(523.25, 0.12, 'triangle', 0, 0.09);
  playTone(659.25, 0.12, 'triangle', 0.1, 0.09);
  playTone(783.99, 0.12, 'triangle', 0.2, 0.09);
  playTone(1046.5, 0.28, 'triangle', 0.3, 0.1);
}
