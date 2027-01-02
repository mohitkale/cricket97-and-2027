export const ORIGINAL_1997_PATH = 'legacy/?era=97';

export function isRetroPreview(query: URLSearchParams) {
  return import.meta.env.DEV && query.get('preview') === '1997';
}

export interface Edition {
  id: '1997' | '2027';
  year: number;
  name: string;
  line: string;
  /** Query value the prototype under /legacy/ uses for this edition. */
  legacyEra: string;
}

export const EDITIONS: readonly Edition[] = [
  {
    id: '1997',
    year: 1997,
    name: 'Retro Edition',
    line: 'Low-poly, quick, one more match before dinner.',
    legacyEra: '97',
  },
  {
    id: '2027',
    year: 2027,
    name: 'Cricket 2027',
    line: 'Floodlights, broadcast cameras, a bigger stage.',
    legacyEra: '2027',
  },
];
