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

export const voiceSegments: Record<string, BroadcastSegment> = Object.assign(
  {},
  ...Object.values(
    import.meta.glob<Record<string, BroadcastSegment>>(
      '../../assets/src/audio/2027-voices-*.json',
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

export function broadcastVoice(id: string, name?: string) {
  const segment = voiceSegments[id];
  if (!segment) return;
  const spokenName = name && voiceSegments[`name/${segment.voice}/${name}`];
  return { role: segment.voice, clips: spokenName ? [spokenName, segment] : [segment] };
}
