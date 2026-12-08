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

export function firstNameForVoice(displayName: string) {
  return displayName.trim().split(/\s+/, 1)[0] ?? '';
}

export function playerVoiceKey(voice: BroadcastSegment['voice'], displayName = '') {
  return `name/${voice}/${firstNameForVoice(displayName)}`;
}

export function broadcastLines(bank: VoiceBank): CommentaryBank | undefined {
  if (!bank['dot/0']) return undefined;
  const lines: CommentaryBank = {
    boundary: [],
    wicket: [],
    extra: [],
    runs: [],
    dot: [],
    regular: [],
  };
  for (const [id, segment] of Object.entries(bank)) {
    const [kind, index] = id.split('/');
    if (kind && Object.hasOwn(lines, kind))
      lines[kind as keyof CommentaryBank][Number(index)] = segment.text;
  }
  return lines;
}

export function broadcastVoice(bank: VoiceBank, id: string, name?: string) {
  const segment = bank[id];
  if (!segment) return;
  const spokenName = name && bank[playerVoiceKey(segment.voice, name)];
  return { role: segment.voice, clips: spokenName ? [spokenName, segment] : [segment] };
}

export const transitionVoice = (bank: VoiceBank, line: string) => {
  const key = line.startsWith('name/') ? line : `transition/${line}`;
  return bank[key];
};

export function loadMatchVoices(index: string): Promise<VoiceBank> {
  return fetch(index)
    .then((response) => (response.ok ? response.json() : {}))
    .catch(() => ({}));
}
