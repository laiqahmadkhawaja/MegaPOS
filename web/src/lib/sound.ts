let audioCtx: AudioContext | null = null;

function playTone(freq: number, durationMs: number, type: OscillatorType = 'sine', volume = 0.08) {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    if (!audioCtx) audioCtx = new Ctx();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    gain.gain.setValueAtTime(volume, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + durationMs / 1000);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + durationMs / 1000);
  } catch {
    // Ignore autoplay blocks
  }
}

export function playScanBeep() {
  playTone(1320, 65, 'triangle', 0.07);
}

export function playSuccessChime() {
  playTone(880, 90, 'sine', 0.07);
  window.setTimeout(() => playTone(1174, 140, 'sine', 0.07), 85);
}

export function playErrorBuzz() {
  playTone(220, 140, 'sawtooth', 0.05);
}
