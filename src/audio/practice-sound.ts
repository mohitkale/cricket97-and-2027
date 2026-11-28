/** Quiet ground ambience and contact sounds generated locally with Web Audio. */
export function createPracticeSound(toggle: HTMLInputElement) {
  let context: AudioContext | undefined;
  let gain: GainNode | undefined;
  const unlock = () => {
    if (!toggle.checked || !globalThis.AudioContext) return;
    if (!context) {
      const audio = new AudioContext();
      const volume = audio.createGain();
      const length = 8 * audio.sampleRate;
      const ambience = audio.createBuffer(1, length, audio.sampleRate);
      const samples = ambience.getChannelData(0);
      let seed = 19;
      let wind = 0;
      let rustle = 0;
      for (let i = 0; i < length; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const noise = seed / 0x80000000 - 1;
        wind += (noise - wind) * 0.016;
        rustle += (noise - rustle) * 0.12;
        const phase = (2 * Math.PI * i) / length;
        const edge = Math.min(1, i / 1600, (length - i - 1) / 1600);
        samples[i] =
          edge * (0.66 * wind + 0.14 * (rustle - wind)) * (0.8 + 0.2 * Math.sin(phase * 2));
      }
      const bed = audio.createBufferSource();
      bed.buffer = ambience;
      bed.loop = true;
      const bedGain = audio.createGain();
      bedGain.gain.value = 0.24;
      bed.connect(bedGain).connect(volume).connect(audio.destination);
      bed.start();
      context = audio;
      gain = volume;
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
