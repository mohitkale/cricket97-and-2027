import sound from '../../assets/src/audio/stadium-sound.json';

const layers = [
  { slice: sound.bed, gain: 0.43, rise: 0.22, pan: -0.58 },
  { slice: sound.swell, gain: 0.12, rise: 0.43, pan: 0.56 },
  { slice: sound.chant, gain: 0.045, rise: 0.23, pan: 0.08 },
] as const;

export function loopCrowdBuffer(
  context: BaseAudioContext,
  bus: AudioNode,
  buffer: AudioBuffer,
  slice = { start: 0, duration: buffer.duration },
) {
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  source.loopStart = slice.start;
  source.loopEnd = slice.start + slice.duration;
  source.connect(bus);
  source.onended = () => source.disconnect();
  source.start(context.currentTime, slice.start);
  return source;
}

export function startStadiumBed(context: BaseAudioContext, bus: AudioNode, buffer: AudioBuffer) {
  const playing = layers.map(({ slice, pan, gain }) => {
    const source = context.createBufferSource();
    const level = context.createGain();
    const position = context.createStereoPanner();
    source.buffer = buffer;
    source.loop = true;
    source.loopStart = slice.start;
    source.loopEnd = slice.start + slice.duration;
    level.gain.value = gain;
    position.pan.value = pan;
    source.connect(level).connect(position).connect(bus);
    source.onended = () => {
      source.disconnect();
      level.disconnect();
      position.disconnect();
    };
    source.start(context.currentTime, slice.start);
    return { source, level, position };
  });
  return {
    react(excitement: number, bias: number) {
      const now = context.currentTime;
      const strength = Math.max(0, Math.min(1, excitement));
      for (const [index, { level, position }] of playing.entries()) {
        const layer = layers[index];
        if (!layer) continue;
        position.pan.setTargetAtTime(Math.max(-1, Math.min(1, layer.pan + bias * 0.24)), now, 0.19);
        level.gain.cancelScheduledValues(now);
        level.gain.setTargetAtTime(layer.gain + strength * layer.rise, now, 0.13);
        level.gain.setTargetAtTime(layer.gain, now + 0.48 + strength * 0.35, 0.52);
      }
    },
    stop() {
      for (const { source } of playing) source.stop();
    },
  };
}
