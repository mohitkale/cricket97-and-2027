import { type SimTeam, standardTeam } from '../sim/match/players';
import { LIGHT_CONDITIONS, type LightCondition, VENUES, type VenueKey } from './venues';

export const MODES = ['male', 'female', 'mixed'] as const;
export const TEAMS = ['India', 'Australia', 'England'] as const;
export const MATCH_OVERS = [2, 5, 10, 20] as const;
export type RosterMode = (typeof MODES)[number];
export type TeamName = (typeof TEAMS)[number];
export interface MatchSetup {
  mode: RosterMode;
  batting: TeamName;
  fielding: TeamName;
  overs: (typeof MATCH_OVERS)[number];
  venue: VenueKey;
  surface: PitchChoice;
  lighting: LightCondition;
  assist: 'casual' | 'classic' | 'pro';
}
export interface RosterPlayer {
  id: number;
  name: string;
  gender: 'male' | 'female';
  batting: number;
  fielding: number;
}

export const DEFAULT_SETUP: MatchSetup = {
  mode: 'mixed',
  batting: 'India',
  fielding: 'Australia',
  overs: 2,
  venue: 'stadium',
  surface: 'standard',
  lighting: 'day',
  assist: 'casual',
};

export const PITCH_CHOICES = {
  standard: 'Standard',
  hard: 'Hard',
  dry: 'Dry',
  green: 'Green',
} as const;
export type PitchChoice = keyof typeof PITCH_CHOICES;

const SETUP_KEY = 'cricket:match-setup';
const surnames: Record<TeamName, string[]> = {
  India: [
    'Joshi',
    'Dev',
    'Shah',
    'Singh',
    'Rao',
    'Kumar',
    'Patel',
    'Nair',
    'Jain',
    'Das',
    'Basu',
    'Sethi',
    'Amin',
  ],
  Australia: [
    'Taylor',
    'Mitchell',
    'Lloyd',
    'Bailey',
    'Clark',
    'Flynn',
    'Martin',
    'Riley',
    'Ellis',
    'Brannigan',
    'Morgan',
    'Ross',
    'King',
  ],
  England: [
    'Reed',
    'Nash',
    'Ward',
    'Chapman',
    'Clarke',
    'Marsh',
    'Page',
    'Stone',
    'Cook',
    'Wells',
    'Andrews',
    'Green',
    'Lowe',
  ],
};
const firstNames = {
  male: ['Neel', 'Sam', 'Arun', 'Jai', 'Nikhil', 'Alex', 'Luke'],
  female: ['Avani', 'Kim', 'Priya', 'Tara', 'Maya', 'Adele', 'Ellie'],
};
const getBase = (team: TeamName) => standardTeam(TEAMS.indexOf(team) + 1);
const battingTemperament = [-0.11, 0.1, -0.03, 0.05, -0.07, 0.15] as const;
const read = (key: string): unknown => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
};

export function defaultRoster(team: TeamName, mode: RosterMode): RosterPlayer[] {
  const base = getBase(team);
  return surnames[team].map((surname, id) => {
    const gender = mode === 'mixed' ? (id % 2 === 0 ? 'female' : 'male') : mode;
    const player = base[id % 11];
    return {
      id,
      name: `${firstNames[gender][Math.floor(id / 2)]} ${surname}`,
      gender,
      batting: Math.round((player?.batting ?? 0.5) * 100),
      fielding: Math.round((player?.fielding.hands ?? 0.5) * 100),
    };
  });
}

export function readMatchSetup(): MatchSetup {
  const saved = read(SETUP_KEY) as Partial<MatchSetup> | null;
  if (
    !saved ||
    !saved.mode ||
    !MODES.includes(saved.mode) ||
    !saved.batting ||
    !TEAMS.includes(saved.batting) ||
    !saved.fielding ||
    !TEAMS.includes(saved.fielding) ||
    saved.batting === saved.fielding ||
    !saved.overs ||
    !MATCH_OVERS.includes(saved.overs) ||
    !saved.venue ||
    !Object.hasOwn(VENUES, saved.venue) ||
    !saved.lighting ||
    !LIGHT_CONDITIONS.includes(saved.lighting) ||
    (saved.assist !== 'casual' && saved.assist !== 'classic' && saved.assist !== 'pro')
  )
    return DEFAULT_SETUP;
  const surface =
    saved.surface && Object.hasOwn(PITCH_CHOICES, saved.surface) ? saved.surface : 'standard';
  return { ...saved, surface } as MatchSetup;
}

export function saveMatchSetup(setup: MatchSetup) {
  localStorage.setItem(SETUP_KEY, JSON.stringify(setup));
}

function isRosterPlayer(value: unknown): value is RosterPlayer {
  if (typeof value !== 'object' || !value) return false;
  const player = value as Partial<RosterPlayer>;
  const rating = (n: unknown) => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 100;
  return (
    typeof player.id === 'number' &&
    Number.isInteger(player.id) &&
    player.id >= 0 &&
    player.id < 13 &&
    typeof player.name === 'string' &&
    !!player.name.trim() &&
    player.name.length <= 40 &&
    (player.gender === 'male' || player.gender === 'female') &&
    rating(player.batting) &&
    rating(player.fielding)
  );
}

export function parseRoster(value: unknown, team: TeamName, mode: RosterMode): RosterPlayer[] {
  if (
    !Array.isArray(value) ||
    value.length !== 13 ||
    !value.every(isRosterPlayer) ||
    new Set(value.map(({ id }) => id)).size !== 13
  ) {
    throw new Error('A roster needs 13 distinct players with names and ratings from 0 to 100.');
  }
  if (mode !== 'mixed' && value.some(({ gender }) => gender !== mode))
    throw new Error('The roster must match the selected player mode.');
  const eleven = value.slice(0, 11);
  if (mode === 'mixed' && new Set(eleven.map(({ gender }) => gender)).size !== 2)
    throw new Error('The Mixed XI needs both male and female players.');
  const players = lineupAbilities(team, eleven);
  if (!players.some(({ keeper }) => keeper) || players.filter(({ bowling }) => bowling).length < 5)
    throw new Error('The XI needs its wicketkeeper and at least five bowlers.');
  return value;
}

const rosterKey = (team: TeamName, mode: RosterMode) => `cricket:roster:${team}:${mode}`;
export function readRoster(team: TeamName, mode: RosterMode) {
  try {
    return parseRoster(read(rosterKey(team, mode)), team, mode);
  } catch {
    return defaultRoster(team, mode);
  }
}
export function saveRoster(team: TeamName, mode: RosterMode, value: unknown) {
  const roster = parseRoster(value, team, mode);
  localStorage.setItem(rosterKey(team, mode), JSON.stringify(roster));
  return roster;
}

export function lineupAbilities(team: TeamName, lineup: readonly RosterPlayer[]): SimTeam {
  const base = getBase(team);
  return lineup.map(({ id, batting, fielding }) => {
    const player = base[id % 11];
    if (!player) throw new Error('Missing player abilities');
    const bowling = player.bowling;
    return {
      ...player,
      batting: batting / 100,
      temperament: battingTemperament[(id + TEAMS.indexOf(team)) % battingTemperament.length] ?? 0,
      bowling: bowling && {
        ...bowling,
        hand: id === 2 || id === 7 || id === 10 ? ('left' as const) : bowling.hand,
      },
      fielding: {
        ...player.fielding,
        hands: fielding / 100,
        pace: Math.min(1, player.fielding.pace + 0.28),
        agility: Math.min(1, player.fielding.agility + 0.36),
      },
    };
  });
}
