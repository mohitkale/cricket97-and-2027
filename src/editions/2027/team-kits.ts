import { type RosterPlayer, SKIN_TONES, type TeamName } from '../../game/match-setup';
import { TEAM_CHAMPANEER, TEAM_NGP } from '../../game/t20-rosters';
import type { Official } from '../../game/umpire-signals';
import type { LineupPlayer } from './lineup-kit';

interface TeamKit {
  color: number;
  accent: number;
  trousers: number;
  pattern: number;
  sponsorFree?: boolean;
}

const unprinted = { pattern: 0, sponsorFree: true };

/** Original cuts and trims using the teams' international T20 colour palettes. */
export const TEAM_KITS: Record<TeamName, TeamKit> = {
  India: { color: 0x2365bc, accent: 0xf7984b, trousers: 0x174c94, pattern: 1 },
  Australia: { color: 0x174c3c, accent: 0xf5cf4c, trousers: 0x153d35, pattern: 3 },
  England: { color: 0xc23148, accent: 0x17284b, trousers: 0x192640, pattern: 2 },
  'South Africa': { color: 0xe8b737, accent: 0x27664d, trousers: 0x1b4939, pattern: 2 },
  'New Zealand': { color: 0x222832, accent: 0x90b3bd, trousers: 0x171e25, pattern: 1 },
  Pakistan: { color: 0x2d754d, accent: 0x0b352c, trousers: 0x124a34, pattern: 3 },
  'Sri Lanka': { color: 0x253d86, accent: 0xf5bf35, trousers: 0x172858, pattern: 2 },
  Afghanistan: { color: 0x2353a3, accent: 0xc7383e, trousers: 0x192d70, pattern: 2 },
  Zimbabwe: { color: 0xd8333d, accent: 0xf2bf48, trousers: 0xa62833, pattern: 1 },
  'West Indies': { color: 0x802d4c, accent: 0xf5c956, trousers: 0x592239, pattern: 3 },
  Bangladesh: { color: 0x156348, accent: 0xd43e41, trousers: 0x123e32, pattern: 2 },
  Ireland: { color: 0x47a867, accent: 0x18364c, trousers: 0x19324a, pattern: 1 },
  [TEAM_NGP]: { color: 0x5a37a1, accent: 0x82e7d0, trousers: 0x292047, ...unprinted },
  [TEAM_CHAMPANEER]: { color: 0x9e3c28, accent: 0x903521, trousers: 0x4f3229, ...unprinted },
};

// Index by persistent player id so changing the batting order never trades outfits.
const nagpur = [
  [0xe5a42c, 0x233d54, 'tee'],
  [0x125b64, 0xb79364, 'shirt'],
  [0xac4241, 0x222638, 'tee'],
  [0x333859, 0x968460, 'tee'],
  [0x7faabd, 0x423631, 'shirt'],
  [0x298171, 0x43233c, 'tee'],
  [0xa34929, 0x314557, 'shirt'],
  [0xd48063, 0x263633, 'tee'],
  [0x592f3d, 0xaa9469, 'shirt'],
  [0x2d4667, 0x393550, 'tee'],
  [0x8b994c, 0x402c24, 'shirt'],
] as const;
const kurtas = [
  0xb45c34, 0x487373, 0xc49040, 0xd8b779, 0x924033, 0x89704b, 0x527765, 0x9e5430, 0x48617b,
  0x7a3a33, 0xaf784c,
];
const dhotis = [0xd5bb8b, 0xc5a778, 0xe2cca0, 0xc09b69];

// Palette indices are costume choices for individual fictional characters in
// roster order, never inferred from a name. A saved player edit always wins.
const complexion: Record<TeamName, [string, string]> = {
  India: ['3342324433243', '3432432324334'],
  Australia: ['2123123021212', '1022132012203'],
  England: ['1431220132342', '1023202131422'],
  'South Africa': ['2435114520314', '3421154535122'],
  'New Zealand': ['0123312412231', '3122013142231'],
  Pakistan: ['2343223433242', '4323232243314'],
  'Sri Lanka': ['3342434344353', '4233442333434'],
  Afghanistan: ['2323423133432', '3232134242333'],
  Zimbabwe: ['4521544253415', '3544251454235'],
  'West Indies': ['4353452545334', '3452454345543'],
  Bangladesh: ['3434332343342', '4233434333423'],
  Ireland: ['1120132021123', '1223102012310'],
  [TEAM_NGP]: ['32344323243', '32344323243'],
  [TEAM_CHAMPANEER]: ['34343234453', '34343234453'],
};

export function rosterKit(team: TeamName, { id, name, gender, tone }: RosterPlayer): LineupPlayer {
  tone ??= SKIN_TONES[Number(complexion[team][gender === 'male' ? 0 : 1][id])];
  const kit = { ...(tone && { tone }), name, number: id + 1, gender, team, ...TEAM_KITS[team] };
  if (team === TEAM_NGP && nagpur[id]) {
    const [color, trousers, outfit] = nagpur[id];
    return {
      ...kit,
      color,
      trousers,
      outfit,
      checks: [0, 5, 7, 9].includes(id),
      shades: [1, 6, 9].includes(id),
    };
  }
  if (team === TEAM_CHAMPANEER) {
    return {
      ...kit,
      color: kurtas[id] ?? kit.color,
      trousers: dhotis[id % dhotis.length]!,
      outfit: 'kurta',
      pagri: id === 3,
    };
  }
  return kit;
}

export function umpireKit(station: Official): LineupPlayer {
  return {
    name: '',
    number: 0,
    team: 'Official',
    gender: station === 'bowler' ? 'male' : 'female',
    color: 0xedf2f1,
    accent: 0x304358,
    trousers: 0x222839,
    longSleeves: true,
    wearsHat: true,
  };
}
