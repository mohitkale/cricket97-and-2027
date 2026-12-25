import { isSeasonal } from '../game/special-grounds';

/** Designed microphone perspectives. Distances are extra path lengths in metres,
 * not surveyed geometry. Only field effects feed these short, damped reflections. */
export function acoustics(venue: string) {
  if (venue === 'dome') return { crowd: 1, returnGain: 0.19, paths: [56, 77, 111, 154] };
  if (venue === 'gully') return { crowd: 0.45, returnGain: 0.14, paths: [94, 129] };
  if (isSeasonal(venue) || ['beach', 'lagaan', 'rooftop', 'offshore'].includes(venue))
    return { crowd: 0.38, returnGain: 0, paths: [] };
  if (['coastal', 'riverside', 'dharamshala', 'lords'].includes(venue))
    return { crowd: 0.72, returnGain: 0.055, paths: [123, 146] };
  return { crowd: 0.94, returnGain: 0.11, paths: [111, 137, 159] };
}

// Every return has a leading edge and a spreading tail from nearby surfaces.
// Different paths favour alternate channels. Fix the seed so replay sounds the same.
export function reflectionChannel(venue: string, rate: number, channel: number) {
  const { paths, returnGain } = acoustics(venue);
  const response = new Float32Array(Math.ceil(rate * 0.69));
  const length = Math.round(rate * 0.2);
  const scale = Math.sqrt(15 / length);
  let seed = 31 + channel;
  for (const [index, metres] of paths.entries()) {
    const first = Math.round((metres / 343) * rate);
    const gain = returnGain * 0.78 ** index * (index % 2 === channel ? 1 : 0.59);
    response[first] = response[first]! + 0.37 * gain;
    for (let i = 1; i < length; i++) {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      const noise = seed / 2147483648 - 1;
      response[first + i] = response[first + i]! + noise * gain * scale * (1 - i / length) ** 2;
    }
  }
  return response;
}

export function reflectField(
  context: BaseAudioContext,
  effects: AudioNode,
  master: AudioNode,
  venue: string,
) {
  if (!acoustics(venue).paths.length) return;
  const filter = context.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 2900;
  const room = context.createConvolver();
  const rate = context.sampleRate;
  const left = reflectionChannel(venue, rate, 0);
  const impulse = context.createBuffer(2, left.length, rate);
  impulse.copyToChannel(left, 0);
  impulse.copyToChannel(reflectionChannel(venue, rate, 1), 1);
  room.normalize = false;
  room.buffer = impulse;
  effects.connect(filter).connect(room).connect(master);
  return () => {
    effects.disconnect(filter);
    filter.disconnect();
    room.disconnect();
  };
}
