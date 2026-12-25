import { type SimPlayer, standardTeam } from '../sim/match/players';
import type { RuleSetId } from '../sim/rules/rule-sets';
import type { BowlingProfile } from './bowling-aim';
import { localXI, type T20Team, TEAM_CHAMPANEER, TEAM_NGP, t20Player } from './t20-rosters';
import { LIGHT_CONDITIONS, type LightCondition, VENUES, type VenueKey } from './venues';

export const MODES = ['male', 'female', 'mixed'] as const;
const RETRO_TEAMS = ['India', 'Australia', 'England'] as const;
export const TEAMS = [
  ...RETRO_TEAMS,
  'South Africa',
  'New Zealand',
  'Pakistan',
  'Sri Lanka',
  'Afghanistan',
  'Zimbabwe',
  'West Indies',
  'Bangladesh',
  'Ireland',
  TEAM_NGP,
  TEAM_CHAMPANEER,
] as const satisfies readonly T20Team[];
export const MATCH_OVERS = [2, 5, 10, 20] as const;
const RETRO_OVERS = [5, 10, 20, 50] as const;
export type MatchEdition = '1997' | '2027';
type MatchOvers = (typeof MATCH_OVERS)[number] | (typeof RETRO_OVERS)[number];
export const MATCH_FORMATS: Record<
  MatchEdition,
  { ruleSet: RuleSetId; label: string; overs: readonly MatchOvers[] }
> = {
  '1997': { ruleSet: '1997-odi', label: 'One-day rules', overs: RETRO_OVERS },
  '2027': { ruleSet: '2027-t20', label: 'Twenty20 rules', overs: MATCH_OVERS },
};
export type RosterMode = (typeof MODES)[number];
export type TeamName = (typeof TEAMS)[number];
export function homeGround(a: TeamName, b: TeamName): VenueKey | undefined {
  if (a === TEAM_CHAMPANEER || b === TEAM_CHAMPANEER) return 'lagaan';
  if (a === TEAM_NGP || b === TEAM_NGP) return 'vca-sadar';
}

export function mittiCup({ batting, fielding }: Pick<MatchSetup, 'batting' | 'fielding'>) {
  return batting !== fielding && localXI(batting) && localXI(fielding);
}
export const teamsForEdition = (edition: MatchEdition): readonly TeamName[] =>
  edition === '1997' ? RETRO_TEAMS : TEAMS;
export interface MatchSetup {
  mode: RosterMode;
  batting: TeamName;
  fielding: TeamName;
  overs: MatchOvers;
  aspect?: '4:3';
  venue: VenueKey;
  surface: PitchChoice;
  lighting: LightCondition;
  assist: 'casual' | 'classic' | 'pro';
}
export const SKIN_TONES = ['Fair', 'Light', 'Medium', 'Tan', 'Brown', 'Deep'] as const;
export type SkinTone = (typeof SKIN_TONES)[number];

export interface RosterPlayer {
  tone?: SkinTone;
  id: number;
  name: string;
  gender: 'male' | 'female';
  batting: number;
  fielding: number;
  /** Keep v1 custom rosters on their saved abilities. */
  t20?: true;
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
const setupKey = (edition: MatchEdition) => (edition === '1997' ? `${SETUP_KEY}:1997` : SETUP_KEY);
const RETRO_SETUP: MatchSetup = { ...DEFAULT_SETUP, overs: 5, venue: 'oval' };
const surnames: Record<(typeof RETRO_TEAMS)[number], string[]> = {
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
const squadSize = (team: TeamName) => (localXI(team) ? 11 : 13);
const battingTemperament = [-0.11, 0.1, -0.03, 0.05, -0.07, 0.15] as const;
const read = (key: string): unknown => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
};

export function defaultRoster(
  team: TeamName,
  mode: RosterMode,
  edition: MatchEdition = '2027',
): RosterPlayer[] {
  const base = getBase(team);
  const legacyNames = surnames[team as keyof typeof surnames] ?? surnames.India;
  return Array.from({ length: squadSize(team) }, (_, id) => {
    const gender = localXI(team)
      ? 'male'
      : mode === 'mixed'
        ? id % 2 === 0
          ? 'female'
          : 'male'
        : mode;
    const profile = edition === '2027' ? t20Player(team, gender, id) : undefined;
    if (profile)
      return {
        id,
        name: profile.name,
        gender,
        batting: profile.batting,
        fielding: profile.hands,
        t20: true,
      };
    const player = base[id % 11];
    return {
      id,
      name: `${firstNames[gender][Math.floor(id / 2)]} ${legacyNames[id]}`,
      gender,
      batting: Math.round((player?.batting ?? 0.5) * 100),
      fielding: Math.round((player?.fielding.hands ?? 0.5) * 100),
    };
  });
}

const previousVillageName = 'Team Lagaan';

/** Upgrade only the two team fields. A ground or custom player can keep any name. */
export function restoreTeamNames(setup: { batting?: string; fielding?: string }) {
  if (setup.batting === previousVillageName) setup.batting = TEAM_CHAMPANEER;
  if (setup.fielding === previousVillageName) setup.fielding = TEAM_CHAMPANEER;
}

export function readMatchSetup(edition: MatchEdition = '2027'): MatchSetup {
  const saved = read(setupKey(edition)) as Partial<MatchSetup> | null;
  if (saved) restoreTeamNames(saved);
  const teams = teamsForEdition(edition);
  if (
    !saved ||
    !saved.mode ||
    !MODES.includes(saved.mode) ||
    !saved.batting ||
    !teams.includes(saved.batting) ||
    !saved.fielding ||
    !teams.includes(saved.fielding) ||
    saved.batting === saved.fielding ||
    !saved.overs ||
    !MATCH_FORMATS[edition].overs.includes(saved.overs) ||
    !saved.venue ||
    !Object.hasOwn(VENUES, saved.venue) ||
    !saved.lighting ||
    !LIGHT_CONDITIONS.includes(saved.lighting) ||
    (saved.assist !== 'casual' && saved.assist !== 'classic' && saved.assist !== 'pro')
  )
    return edition === '1997' ? RETRO_SETUP : DEFAULT_SETUP;
  const surface =
    saved.surface && Object.hasOwn(PITCH_CHOICES, saved.surface) ? saved.surface : 'standard';
  const { aspect, ...settings } = saved;
  return {
    ...settings,
    surface,
    ...(edition === '1997' && aspect === '4:3' && { aspect }),
  } as MatchSetup;
}

export function saveMatchSetup(setup: MatchSetup, edition: MatchEdition = '2027') {
  localStorage.setItem(setupKey(edition), JSON.stringify(setup));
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
    (player.tone === undefined || SKIN_TONES.includes(player.tone)) &&
    (player.t20 === undefined || player.t20 === true) &&
    rating(player.batting) &&
    rating(player.fielding)
  );
}

// Upgrade the former default aliases without overwriting edits or changing player IDs.
export function rosterNames(team: TeamName, players: RosterPlayer[]) {
  return players.map((player) => {
    const profile = player.t20 && t20Player(team, player.gender, player.id);
    return profile && player.name === profile.alias ? { ...player, name: profile.name } : player;
  });
}

export function parseRoster(value: unknown, team: TeamName, mode: RosterMode): RosterPlayer[] {
  const size = squadSize(team);
  if (
    !Array.isArray(value) ||
    value.length !== size ||
    !value.every((player) => isRosterPlayer(player) && player.id < size) ||
    new Set(value.map(({ id }) => id)).size !== size
  ) {
    throw new Error(
      `A roster needs ${size} distinct players with names and ratings from 0 to 100.`,
    );
  }
  if (!localXI(team) && mode !== 'mixed' && value.some(({ gender }) => gender !== mode))
    throw new Error('The roster must match the selected player mode.');
  const eleven = value.slice(0, 11);
  if (!localXI(team) && mode === 'mixed' && new Set(eleven.map(({ gender }) => gender)).size !== 2)
    throw new Error('The Mixed XI needs both male and female players.');
  const players = lineupAbilities(team, eleven);
  if (!players.some(({ keeper }) => keeper) || players.filter(({ bowling }) => bowling).length < 5)
    throw new Error('The XI needs its wicketkeeper and at least five bowlers.');
  return rosterNames(team, value);
}

const rosterKey = (team: TeamName | typeof previousVillageName, mode: RosterMode) =>
  `cricket:roster:${team}:${team === previousVillageName || localXI(team) ? 'xi' : mode}`;
export function readRoster(team: TeamName, mode: RosterMode, edition: MatchEdition = '2027') {
  const key = rosterKey(team, mode);
  try {
    const lookup = (name: string) =>
      edition === '2027' ? (read(`${name}:2027`) ?? read(name)) : read(name);
    const saved =
      lookup(key) ??
      (team === TEAM_CHAMPANEER ? lookup(rosterKey(previousVillageName, mode)) : undefined);
    return parseRoster(saved, team, mode);
  } catch {
    return defaultRoster(team, mode, edition);
  }
}
export function saveRoster(
  team: TeamName,
  mode: RosterMode,
  value: unknown,
  edition: MatchEdition = '2027',
) {
  const roster = parseRoster(value, team, mode);
  const key = rosterKey(team, mode);
  localStorage.setItem(edition === '2027' ? `${key}:2027` : key, JSON.stringify(roster));
  return roster;
}

type MatchPlayer = SimPlayer & { bowling: BowlingProfile | null };

export function bowlingOrder(
  team: TeamName,
  lineup: readonly RosterPlayer[],
  players: readonly MatchPlayer[],
) {
  const bowlers = players.flatMap(({ bowling }, index) => (bowling ? [index] : []));
  // Pick the opening spell by identity even when the batting order has changed.
  const opening = team === TEAM_CHAMPANEER ? [1, 10] : [9];
  const rank = (i: number) => {
    const slot = opening.indexOf(lineup[i]!.id);
    return slot < 0 ? opening.length : slot;
  };
  return bowlers.sort((a, b) => rank(a) - rank(b));
}

export function lineupAbilities(team: TeamName, lineup: readonly RosterPlayer[]) {
  const base = getBase(team);
  return lineup.map(({ id, gender, batting, fielding, t20 }): MatchPlayer => {
    const profile = (t20 || localXI(team)) && t20Player(team, gender, id);
    if (profile) {
      const { arm, keeper, left, pace, spin, alternateSpin, spinSpeed } = profile.traits;
      const hands = fielding / 100;
      const power = profile.power / 100;
      const skill = profile.bowling / 100;
      const paceBonus = 55 * Math.max(0, skill - 0.76);
      const paceKmh = pace
        ? Math.min(158, pace + paceBonus - (gender === 'female' ? 12 : 0))
        : undefined;
      const striking = Math.max(0, (batting - 70) / 30) * Math.max(0, (power - 0.74) / 0.26);
      return {
        hand: left ? 'left' : 'right',
        batting: batting / 100,
        battingPower: 0.55 + 0.42 * power + 0.82 * striking,
        temperament: (power - 0.76) * 0.52,
        keeper: keeper ?? false,
        bowling:
          paceKmh || spin
            ? {
                kind: spin ? 'spin' : 'pace',
                hand: arm ?? 'right',
                kmh: spin
                  ? (spinSpeed ?? (gender === 'female' ? 82 : 90)) + paceBonus * 0.32
                  : (paceKmh ?? 0),
                turn: spin ?? null,
                skill,
                ...(spin && paceKmh && { paceKmh }),
                ...(alternateSpin && { alternateSpin }),
              }
            : null,
        fielding: {
          hands,
          arm: 0.46 + hands * 0.44,
          agility: 0.5 + hands * 0.44,
          pace: 0.48 + hands * 0.42,
        },
      };
    }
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
