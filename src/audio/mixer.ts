import standard from '../../assets/src/audio/cricket-fx.json';

type Bus = 'effects' | 'crowd' | 'commentary' | 'music';
type Effect = Exclude<keyof typeof standard, 'crowd'>;
type Cue = (typeof standard)[Effect];
type AudioProfile = Record<keyof typeof standard, Cue> & {
  theme?: Cue;
  speech?: Readonly<Record<string, Cue>>;
};

export function createGameAudio(spriteUrl: string, sprite: AudioProfile = standard) {
  let context: AudioContext | undefined;
  let buses: Record<Bus, GainNode> | undefined;
  let master: GainNode | undefined;
  let buffer: AudioBuffer | undefined;
  let crowd: AudioBufferSourceNode | undefined;
  let crowdLevel: GainNode | undefined;
  let tracks = new Set<AudioBufferSourceNode>();
  let active = false;
  let muted = false;
  let paused = false;
  let hidden = false;
  let voices = 0;
  let speechTrack: AudioBufferSourceNode | undefined;
  let pendingTheme = false;
  let finishing = false;
  let loading: Promise<void> | undefined;
  const sourceBytes = fetch(spriteUrl)
    .then((response) => {
      if (!response.ok) throw new Error('Could not load cricket audio');
      return response.arrayBuffer();
    })
    .catch(() => undefined);

  function updateDuck() {
    if (!context || !buses) return;
    const now = context.currentTime;
    for (const bus of [buses.crowd, buses.music]) {
      bus.gain.cancelScheduledValues(now);
      bus.gain.setTargetAtTime(voices ? 0.32 : 1, now, voices ? 0.028 : 0.17);
    }
  }

  function sync() {
    if (!context || !buses || !master) return;
    const audible = active && !paused && !hidden && !muted;
    master.gain.value = audible ? 0.85 : 0;
    if (!audible) {
      void context.suspend().catch(() => {});
      return;
    }
    const audio = context;
    const resumed = audio.resume().catch(() => {});
    if (!buffer) return;
    if (!crowd) {
      const loop = context.createBufferSource();
      const level = context.createGain();
      level.gain.value = sprite.crowd.volume;
      loop.buffer = buffer;
      loop.loop = true;
      loop.loopStart = sprite.crowd.start;
      loop.loopEnd = sprite.crowd.start + sprite.crowd.duration;
      loop.connect(level).connect(buses.crowd);
      loop.onended = () => {
        loop.disconnect();
        level.disconnect();
      };
      loop.start(context.currentTime, sprite.crowd.start);
      crowd = loop;
      crowdLevel = level;
    }
    const theme = sprite.theme;
    if (!pendingTheme || !theme) return;
    const playTheme = () => {
      if (pendingTheme && buffer && context === audio) {
        pendingTheme = !play(buffer, 'music', theme.start, theme.duration, theme.volume, 0);
      }
    };
    if (audio.state === 'running') playTheme();
    else void resumed.then(playTheme);
  }

  function play(
    buffer: AudioBuffer,
    bus: Bus,
    offset: number,
    seconds: number,
    volume: number,
    pan: number,
    outputAt?: number,
  ) {
    if (!context || !buses || !active || muted || paused || hidden || context.state !== 'running')
      return undefined;
    const source = context.createBufferSource();
    const level = context.createGain();
    const position = context.createStereoPanner();
    source.buffer = buffer;
    level.gain.value = volume;
    position.pan.value = Math.max(-1, Math.min(1, pan));
    source.connect(level).connect(position).connect(buses[bus]);
    tracks.add(source);
    if (bus === 'commentary') {
      voices++;
      updateDuck();
    }
    source.onended = () => {
      if (tracks.delete(source) && bus === 'commentary') {
        voices--;
        updateDuck();
      }
      source.disconnect();
      level.disconnect();
      position.disconnect();
      if (speechTrack === source) {
        speechTrack = undefined;
        if (finishing) endMatch();
      }
    };
    let when = context.currentTime;
    if (outputAt !== undefined) {
      const timestamp = context.getOutputTimestamp?.();
      when =
        timestamp?.performanceTime && timestamp.contextTime !== undefined
          ? timestamp.contextTime + (outputAt - timestamp.performanceTime) / 1000
          : when +
            (outputAt - performance.now()) / 1000 -
            (context.baseLatency || 0) -
            (context.outputLatency || 0);
    }
    source.start(Math.max(context.currentTime, when), offset, seconds);
    return source;
  }

  function endMatch() {
    active = false;
    speechTrack = undefined;
    pendingTheme = false;
    finishing = false;
    if (crowd) crowd.stop();
    crowd = undefined;
    crowdLevel = undefined;
    const previous = tracks;
    tracks = new Set();
    for (const source of previous) source.stop();
    voices = 0;
    updateDuck();
    sync();
  }

  return {
    /** Must be called from a trusted click, tap or keypress. */
    unlock() {
      if (!globalThis.AudioContext) return Promise.resolve();
      pendingTheme ||= !active && Boolean(sprite.theme);
      active = true;
      if (!context) {
        const audio = new AudioContext();
        const output = audio.createGain();
        output.connect(audio.destination);
        function bus() {
          const node = audio.createGain();
          node.connect(output);
          return node;
        }
        buses = { effects: bus(), crowd: bus(), commentary: bus(), music: bus() };
        master = output;
        context = audio;
        loading = sourceBytes
          .then(async (bytes) => {
            const decoded = bytes && (await audio.decodeAudioData(bytes));
            if (context !== audio) return;
            buffer = decoded;
            sync();
          })
          .catch(() => {});
      }
      sync();
      return loading ?? Promise.resolve();
    },
    startMatch() {
      finishing = false;
      active = true;
      sync();
    },
    endMatch,
    finishMatch() {
      if (speechTrack) finishing = true;
      else endMatch();
    },
    speak(id: string) {
      const cue = sprite.speech?.[id];
      if (!buffer || !cue) return;
      const next = play(buffer, 'commentary', cue.start, cue.duration, cue.volume, 0);
      if (!next) return;
      speechTrack?.stop();
      speechTrack = next;
    },
    reaction() {
      if (!context || !crowdLevel || paused || hidden || muted || !active) return;
      const now = context.currentTime;
      crowdLevel.gain.cancelScheduledValues(now);
      crowdLevel.gain.setTargetAtTime(sprite.crowd.volume * 2.2, now, 0.16);
      crowdLevel.gain.setTargetAtTime(sprite.crowd.volume, now + 0.65, 0.46);
    },
    setMuted(value: boolean) {
      muted = value;
      sync();
    },
    setPaused(value: boolean) {
      paused = value;
      sync();
    },
    setHidden(value: boolean) {
      hidden = value;
      sync();
    },
    effect(kind: Effect, pan: number) {
      const sound = sprite[kind];
      return Boolean(
        buffer && play(buffer, 'effects', sound.start, sound.duration, sound.volume, pan),
      );
    },
    scheduleEffect(kind: Effect, pan: number, outputAt: number) {
      const sound = sprite[kind];
      const source =
        buffer && play(buffer, 'effects', sound.start, sound.duration, sound.volume, pan, outputAt);
      if (!source) return undefined;
      return () => {
        if (tracks.has(source)) source.stop();
      };
    },
    playClip(clip: AudioBuffer, bus: 'commentary' | 'music') {
      return Boolean(play(clip, bus, 0, clip.duration, 1, 0));
    },
    dispose() {
      endMatch();
      for (const bus of Object.values(buses ?? {})) bus.disconnect();
      master?.disconnect();
      if (context) void context.close().catch(() => {});
      context = undefined;
      buses = undefined;
      master = undefined;
      buffer = undefined;
      loading = undefined;
    },
  };
}
