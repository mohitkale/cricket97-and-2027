import type { CommentaryBank } from './commentary';

export interface VoiceSegment {
  file: string;
  offset: number;
  duration: number;
}
export interface BroadcastSegment extends VoiceSegment {
  voice: 'lead' | 'analyst';
  text: string;
}
export type VoiceBank = Record<string, BroadcastSegment>;

export const voiceSegments: Record<string, BroadcastSegment> = Object.assign(
  {},
  ...Object.values(
    import.meta.glob<Record<string, BroadcastSegment>>(
      '../../assets/src/audio/2027-voices-[0-9][0-9].json',
      { eager: true, import: 'default' },
    ),
  ),
);

export const broadcastLines: CommentaryBank = {
  boundary: [],
  wicket: [],
  extra: [],
  runs: [],
  dot: [],
  regular: [],
};
for (const [id, segment] of Object.entries(voiceSegments)) {
  const [kind, index] = id.split('/');
  if (kind && Object.hasOwn(broadcastLines, kind))
    broadcastLines[kind as keyof CommentaryBank][Number(index)] = segment.text;
}

export function broadcastVoice(id: string, name?: string, matchVoices?: VoiceBank) {
  const segment = voiceSegments[id];
  if (!segment) return;
  const key = `name/${segment.voice}/${name}`;
  const spokenName = name && (matchVoices?.[key] ?? voiceSegments[key]);
  return { role: segment.voice, clips: spokenName ? [spokenName, segment] : [segment] };
}

export const transitionVoice = (bank: VoiceBank, line: string) => {
  const key = line.startsWith('name/') ? line : `transition/${line}`;
  return bank[key] ?? voiceSegments[key];
};

export function loadMatchVoices(index: string): Promise<VoiceBank> {
  return fetch(index)
    .then((response) => (response.ok ? response.json() : {}))
    .catch(() => ({}));
}
