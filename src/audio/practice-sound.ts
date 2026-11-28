const CROWD_LEVEL = 0.58;

/** Stereo crowd murmur and contact sounds synthesized locally with Web Audio. */
export function createPracticeSound(toggle: HTMLInputElement) {
  let context: AudioContext | undefined;
  let gain: GainNode | undefined;
  let crowd: GainNode | undefined;
  const unlock = () => {
    if (!toggle.checked || !globalThis.AudioContext) return;
    if (!context) {
      const audio = new AudioContext();
      const volume = audio.createGain();
      const rate = 16000;
      const length = 12 * rate;
      const ambience = audio.createBuffer(2, length, rate);
      const left = ambience.getChannelData(0);
      const right = ambience.getChannelData(1);
      let seed = 19;
      let wind = 0;
      let voices = 0;
      let lower = 0;
      let upper = 0;
      let width = 0;
      for (let i = 0; i < length; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const noise = seed / 0x80000000 - 1;
        wind += (noise - wind) * 0.012;
        voices += (noise - voices) * 0.6;
        lower += (voices - lower) * 0.14;
        upper += (voices - upper) * 0.36;
        width += ((seed & 0xffff) / 0x8000 - 1 - width) * 0.09;
        const phase = (2 * Math.PI * i) / length;
        const murmur = 0.21 + 0.045 * Math.sin(phase * 5) + 0.025 * Math.sin(phase * 23);
        const edge = Math.min(1, i / 120, (length - i - 1) / 120);
        const bed = 0.18 * wind + murmur * (1.8 * (lower - wind) + 0.65 * (upper - lower));
        left[i] = edge * (bed + 0.06 * width);
        right[i] = edge * (bed - 0.06 * width);
      }
      const bed = audio.createBufferSource();
      bed.buffer = ambience;
      bed.loop = true;
      const bedGain = audio.createGain();
      bedGain.gain.value = CROWD_LEVEL;
      bed.connect(bedGain).connect(volume).connect(audio.destination);
      bed.start();
      context = audio;
      gain = volume;
      crowd = bedGain;
    }
    if (gain) gain.gain.setTargetAtTime(1, context.currentTime, 0.03);
    if (context.state === 'suspended') void context.resume().catch(() => {});
  };
  toggle.addEventListener('change', () => {
    if (toggle.checked) unlock();
    else if (context && gain) gain.gain.setTargetAtTime(0, context.currentTime, 0.02);
  });

  return {
    unlock,
    reaction() {
      if (!toggle.checked || !context || !crowd || context.state !== 'running') return;
      const now = context.currentTime;
      crowd.gain.cancelScheduledValues(now);
      crowd.gain.setTargetAtTime(1.28, now, 0.16);
      crowd.gain.setTargetAtTime(CROWD_LEVEL, now + 0.65, 0.46);
    },
    contact(kind: 'bat' | 'pitch') {
      if (!toggle.checked || !context || !gain || context.state !== 'running') return;
      const { currentTime: now, sampleRate } = context;
      const length = Math.round(sampleRate * (kind === 'bat' ? 0.068 : 0.056));
      const buffer = context.createBuffer(1, length, sampleRate);
      const samples = buffer.getChannelData(0);
      let seed = 3;
      for (let i = 0; i < length; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const t = i / sampleRate;
        const tone = kind === 'bat' ? 570 : 102;
        const noise = seed / 0x80000000 - 1;
        samples[i] = (Math.sin(2 * Math.PI * tone * t) * 0.47 + noise * 0.53) * Math.exp(-t * 91);
      }
      const source = context.createBufferSource();
      const level = context.createGain();
      level.gain.value = kind === 'bat' ? 0.18 : 0.09;
      source.buffer = buffer;
      source.connect(level).connect(gain);
      source.start(now);
    },
  };
}
