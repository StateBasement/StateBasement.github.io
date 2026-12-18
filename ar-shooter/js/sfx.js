// ===== 효과음 (WebAudio로 직접 합성, 음원 파일 없음) =====
let ac = null;

export function initAudio() {
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume();
  } catch { ac = null; }
}

function tone(type, f0, f1, dur, vol) {
  if (!ac) return;
  const t = ac.currentTime;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(ac.destination);
  o.start(t); o.stop(t + dur);
}

function noise(dur, vol) {
  if (!ac) return;
  const n = Math.floor(ac.sampleRate * dur);
  const buf = ac.createBuffer(1, n, ac.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = ac.createBufferSource(), g = ac.createGain();
  s.buffer = buf; g.gain.value = vol;
  s.connect(g).connect(ac.destination);
  s.start();
}

export const sfx = {
  shot() { noise(0.08, 0.35); tone('square', 900, 120, 0.09, 0.12); },
  hit() { tone('sine', 1400, 1100, 0.06, 0.25); },
  head() { tone('triangle', 2200, 1800, 0.15, 0.3); },
  kill() { tone('sawtooth', 300, 80, 0.35, 0.2); },
};
