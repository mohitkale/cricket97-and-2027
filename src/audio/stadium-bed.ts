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

  let previous = 0;
  let lastSide = 0;
  return {
    // The ball is still live. A close save or catch settles the murmur without
    // starting the applause or cheer cue reserved for the official call.
    follow(strength: number, pan: number) {
      const target = Math.min(1, Math.max(0, strength));
      const side = target * Math.max(-1, Math.min(1, pan)) * 0.38;
      if (!target && !previous) return;
      if (target && Math.abs(target - previous) < 0.04 && Math.abs(side - lastSide) < 0.04) return;
      previous = target;
      lastSide = side;
      const now = context.currentTime;
      position.pan.cancelScheduledValues(now);
      position.pan.setTargetAtTime(side, now, 0.14);
      level.gain.cancelScheduledValues(now);
      level.gain.setTargetAtTime(normal + target * 0.22, now, target ? 0.12 : 0.28);
    },
    react(excitement: number, bias: number) {
      const now = context.currentTime;
      const strength = Math.max(0, Math.min(1, excitement));
      previous = lastSide = 0;
      position.pan.cancelScheduledValues(now);
      position.pan.setTargetAtTime(Math.max(-1, Math.min(1, bias * 0.19)), now, 0.19);
      position.pan.setTargetAtTime(0, now + 1.25, 0.6);
      level.gain.cancelScheduledValues(now);
      level.gain.setTargetAtTime(normal + strength * 0.24, now, 0.15);
      level.gain.setTargetAtTime(normal, now + 0.6 + strength * 0.4, 0.55);
    },
    stop() {
      source.stop();
    },
  };
}
