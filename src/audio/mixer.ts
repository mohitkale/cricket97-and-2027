import standard from '../../assets/src/audio/cricket-fx.json';
import stadium from '../../assets/src/audio/stadium-crowd.json';
import type { VoiceSegment } from './broadcast-voices';
import { startStadiumBed } from './stadium-bed';
import { acoustics, reflectField } from './stadium-space';

type Bus = 'effects' | 'crowd' | 'commentary' | 'music';
type Effect = Exclude<keyof typeof standard, 'crowd'>;
type Cue = (typeof standard)[Effect];
type AudioSprite = Record<keyof typeof standard, Cue> & {
  theme?: Cue;
  speech?: Readonly<Record<string, Cue>>;
};

export function createGameAudio(
  spriteUrl: string,
  stadiumUrl?: string,
  sprite: AudioSprite = standard,
  venue?: string,
) {
  let context: AudioContext | undefined;
  let buses: Record<Bus, GainNode> | undefined;
  let master: GainNode | undefined;
  let buffer: AudioBuffer | undefined;
  let crowd: AudioBufferSourceNode | undefined;
  let crowdLevel: GainNode | undefined;
  let stadiumBuffer: AudioBuffer | undefined;
  let stadiumLoading: Promise<void> | undefined;
  let stands: ReturnType<typeof startStadiumBed> | undefined;
  let tracks = new Set<AudioBufferSourceNode>();
  let active = false;
  let muted = false;
  let paused = false;
  let hidden = false;
  let disconnectSpace: (() => void) | undefined;
  const crowdGain = venue && stadiumUrl ? acoustics(venue).crowd : 1;
  let voices = 0;
  let voiceRequest = 0;
  let finishAfterSpeech = false;
  let themePlayed = false;
  let nextSting = 0;
  const intimate = !!venue && crowdGain < 0.5;
  let lastReaction: typeof stadium.cheer | undefined;
  const spoken = new Set<AudioBufferSourceNode>();
  const voiceBuffers = new Map<string, Promise<AudioBuffer | undefined>>();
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
    if (venue && stadiumUrl && !disconnectSpace)
      disconnectSpace = reflectField(context, buses.effects, master, venue);
    const audio = context;
    const resumed = audio.resume().catch(() => {});
    const theme = sprite.theme;
    if (theme && buffer && !themePlayed) {
      void resumed.then(() => {
        if (!themePlayed && audio === context && buffer)
          themePlayed = Boolean(
            play(buffer, 'music', theme.start, theme.duration, theme.volume, 0),
          );
      });
    }
    if (stadiumBuffer) {
      if (!stands) {
        if (crowd) crowd.stop();
        crowd = undefined;
        crowdLevel = undefined;
        stands = startStadiumBed(context, buses.crowd, stadiumBuffer);
      }
      return;
    }
    if (!buffer || crowd) return;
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

  function play(
    buffer: AudioBuffer,
    bus: Bus,
    offset: number,
    seconds: number,
    volume: number,
    pan: number,
    outputAt?: number,
    delay = 0,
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
      spoken.delete(source);
      if (tracks.delete(source) && bus === 'commentary') {
        voices--;
        updateDuck();
      }
      source.disconnect();
      level.disconnect();
      position.disconnect();
      if (finishAfterSpeech && spoken.size === 0) endMatch();
    };
    let when = context.currentTime + delay;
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

  function loadStadium() {
    const owner = context;
    if (!owner || !stadiumUrl || stadiumLoading || stadiumBuffer || muted) return;
    stadiumLoading = fetch(stadiumUrl)
      .then(async (response) => {
        if (!response.ok) return;
        const decoded = await owner.decodeAudioData(await response.arrayBuffer());
        if (context !== owner) return;
        stadiumBuffer = decoded;
        sync();
      })
      .catch(() => {})
      .finally(() => {
        if (context === owner) stadiumLoading = undefined;
      });
  }

  function endMatch() {
    active = false;
    finishAfterSpeech = false;
    themePlayed = false;
    nextSting = 0;
    lastReaction = undefined;
    voiceRequest++;
    spoken.clear();
    if (crowd) crowd.stop();
    crowd = undefined;
    crowdLevel = undefined;
    stands?.stop();
    stands = undefined;
    disconnectSpace?.();
    disconnectSpace = undefined;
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
      active = true;
      if (!context) {
        const audio = new AudioContext();
        const output = audio.createGain();
        output.connect(audio.destination);
        function bus(volume = 1) {
          const node = audio.createGain();
          if (volume === 1) node.connect(output);
          else {
            const level = audio.createGain();
            level.gain.value = volume;
            node.connect(level).connect(output);
          }
          return node;
        }
        buses = { effects: bus(), crowd: bus(crowdGain), commentary: bus(), music: bus() };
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
      loadStadium();
      sync();
      return loading ?? Promise.resolve();
    },
    startMatch() {
      finishAfterSpeech = false;
      active = true;
      loadStadium();
      sync();
    },
    endMatch,
    finishMatch() {
      if (sprite.speech && spoken.size > 0) finishAfterSpeech = true;
      else endMatch();
    },
    speakCue(id: string) {
      const cue = sprite.speech?.[id];
      if (!buffer || !cue) return false;
      const source = play(buffer, 'commentary', cue.start, cue.duration, cue.volume, 0);
      if (!source) return false;
      for (const previous of spoken) if (tracks.has(previous)) previous.stop();
      spoken.clear();
      spoken.add(source);
      return true;
    },
    anticipate(strength: number, pan: number) {
      if (stands && !paused && !hidden && !muted && active) stands.follow(strength, pan);
    },
    reaction(excitement = 0.75, bias = 0, event?: 'SIX' | 'FOUR' | 'WICKET') {
      if (stands && stadiumBuffer && !muted && !hidden && !paused && active) {
        stands.react(excitement, bias);
        const big = event === 'WICKET' || event === 'SIX' || excitement >= 0.85;
        let cue = big ? stadium.cheer : stadium.applause;
        if (intimate) {
          const cheer = lastReaction ? lastReaction !== stadium.ropeCheer : big;
          cue = cheer ? stadium.ropeCheer : stadium.ropeClaps;
        } else if (event && big) {
          const highlight = event === 'WICKET' ? stadium.whistle : stadium.roar;
          if (lastReaction !== highlight) cue = highlight;
        } else if (!big && lastReaction === stadium.applause) cue = stadium.ropeClaps;
        lastReaction = cue;
        play(
          stadiumBuffer,
          'crowd',
          cue.start,
          cue.duration,
          0.32 + excitement * 0.58,
          bias * 0.42,
        );
        // Keep the crowd on consecutive big plays, but leave space between musical cues.
        if (
          !intimate &&
          excitement >= 0.9 &&
          context &&
          context.currentTime >= nextSting &&
          play(stadiumBuffer, 'music', stadium.sting.start, stadium.sting.duration, 0.29, 0)
        )
          nextSting = context.currentTime + 24;
        return;
      }
      if (!context || !crowdLevel || paused || hidden || muted || !active) return;
      const now = context.currentTime;
      crowdLevel.gain.cancelScheduledValues(now);
      crowdLevel.gain.setTargetAtTime(sprite.crowd.volume * 2.2, now, 0.16);
      crowdLevel.gain.setTargetAtTime(sprite.crowd.volume, now + 0.65, 0.46);
    },
    gasp(bias: number) {
      if (stadiumBuffer)
        play(stadiumBuffer, 'crowd', stadium.gasp.start, stadium.gasp.duration, 0.52, bias * 0.2);
    },
    setMuted(value: boolean) {
      muted = value;
      loadStadium();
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
    async appeal(url: string, pan: number) {
      const owner = context;
      if (!owner || !active || muted || hidden || paused) return;
      if (stadiumBuffer) {
        play(
          stadiumBuffer,
          'effects',
          stadium.appeal.start,
          stadium.appeal.duration,
          0.93,
          pan * 0.35,
        );
        return;
      }
      let clip = voiceBuffers.get(url);
      if (!clip) {
        clip = fetch(url)
          .then(async (response) =>
            response.ok ? owner.decodeAudioData(await response.arrayBuffer()) : undefined,
          )
          .catch(() => undefined);
        voiceBuffers.set(url, clip);
      }
      const sound = await clip;
      if (sound && owner === context && active && !paused && !muted && !hidden)
        play(sound, 'effects', 0, sound.duration, 0.93, pan * 0.35);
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
    async speak(base: string, clips: readonly VoiceSegment[]) {
      const owner = context;
      if (!owner || !active || muted || hidden || paused) return false;
      const request = ++voiceRequest;
      const decoded = await Promise.all(
        clips.map((clip) => {
          const file = base + clip.file;
          const cached = voiceBuffers.get(file);
          if (cached) return cached;
          const oldest = voiceBuffers.keys().next().value;
          if (oldest && voiceBuffers.size >= 6) voiceBuffers.delete(oldest);
          const buffer = fetch(file)
            .then(async (response) =>
              response.ok ? owner.decodeAudioData(await response.arrayBuffer()) : undefined,
            )
            .catch(() => undefined);
          voiceBuffers.set(file, buffer);
          return buffer;
        }),
      );
      if (voiceRequest !== request || context !== owner || !decoded.at(-1)) return false;
      for (const source of spoken) if (tracks.has(source)) source.stop();
      spoken.clear();
      let delay = 0;
      let audible = false;
      for (const [index, clip] of clips.entries()) {
        const buffer = decoded[index];
        if (!buffer) continue;
        const source = play(
          buffer,
          'commentary',
          clip.offset,
          clip.duration,
          0.69,
          0,
          undefined,
          delay,
        );
        if (!source) continue;
        spoken.add(source);
        delay += clip.duration + 0.1;
        audible = true;
      }
      return audible;
    },
    cancelSpeech() {
      voiceRequest++;
      for (const source of spoken) if (tracks.has(source)) source.stop();
      spoken.clear();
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
      stadiumBuffer = undefined;
      stadiumLoading = undefined;
      voiceBuffers.clear();
    },
  };
}
