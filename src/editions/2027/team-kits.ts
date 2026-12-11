import type { RosterPlayer, TeamName } from '../../game/match-setup';
import type { Official } from '../../game/umpire-signals';
import type { LineupPlayer } from './lineup-kit';

interface TeamKit {
  color: number;
  accent: number;
  trousers: number;
  pattern: number;
}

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
  'Team NGP': { color: 0x5a37a1, accent: 0x82e7d0, trousers: 0x292047, pattern: 2 },
};

export function rosterKit(team: TeamName, { id, name, gender, tone }: RosterPlayer): LineupPlayer {
  return { ...(tone && { tone }), name, number: id + 1, gender, team, ...TEAM_KITS[team] };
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
