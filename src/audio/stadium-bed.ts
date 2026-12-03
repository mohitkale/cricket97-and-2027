import sound from '../../assets/src/audio/stadium-crowd.json';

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
  const normal = 0.78;
  const level = context.createGain();
  const position = context.createStereoPanner();
  level.gain.value = 0;
  level.gain.setTargetAtTime(normal, context.currentTime, 0.18);
  level.connect(position).connect(bus);
  const source = loopCrowdBuffer(context, level, buffer, sound.bed);
  source.onended = () => {
    source.disconnect();
    level.disconnect();
    position.disconnect();
  };

  return {
    react(excitement: number, bias: number) {
      const now = context.currentTime;
      const strength = Math.max(0, Math.min(1, excitement));
      position.pan.setTargetAtTime(Math.max(-1, Math.min(1, bias * 0.19)), now, 0.19);
      level.gain.cancelScheduledValues(now);
      level.gain.setTargetAtTime(normal + strength * 0.24, now, 0.15);
      level.gain.setTargetAtTime(normal, now + 0.6 + strength * 0.4, 0.55);
    },
    stop() {
      source.stop();
    },
  };
}
