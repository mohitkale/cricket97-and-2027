import type { RunStatus } from '../../sim/agents/play';
import type { ContactResult } from '../../sim/contact/contact';
import type { BallOutcome, BallSummary } from '../../sim/rules/match';

export function shotTiming(error: number, played: boolean, tooLate: boolean) {
  if (tooLate) return 'Too late';
  if (!played) return 'No shot';
  if (Math.abs(error) <= 0.055) return 'On time';
  return error > 0 ? 'Late' : 'Early';
}

// The sim's 'mistimed' is a quality band. It combines swing phase with blade
// position, so it cannot tell us whether the player pressed early or late.
export function contactLabel(
  contact: Pick<ContactResult, 'kind' | 'offset'> | null,
  batting = true,
) {
  if (!contact || contact.kind === 'miss') return 'Miss';
  if (contact.kind === 'middled') return 'Clean hit';
  if (contact.kind === 'edge') return 'Edge';
  const { along, across } = contact.offset;
  if (along > 0.13) return 'Off the toe';
  if (!batting) return 'Mistimed hit';
  return Math.abs(along) < 0.035 && Math.abs(across) < 0.015 ? 'Soft contact' : 'Off-centre';
}

export function sentenceCase(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function battingResult(
  outcome: BallOutcome,
  { runs, wicket, noBallForBouncers }: Pick<BallSummary, 'runs' | 'wicket' | 'noBallForBouncers'>,
  catchLabel?: string | null,
) {
  const illegal = noBallForBouncers ? 'no-ball' : outcome.illegal;
  const dismissal = wicket === 'caught' && catchLabel ? catchLabel : wicket;
  const parts: string[] = [];
  if (illegal) parts.push(sentenceCase(illegal));
  if (dismissal)
    parts.push(dismissal === 'lbw' ? 'LBW' : sentenceCase(dismissal.replace('-', ' ')));
  const extras = outcome.credit === 'byes' || outcome.credit === 'leg-byes';
  if (runs && outcome.boundary && !extras && illegal !== 'wide') {
    parts.push(outcome.boundary === 6 ? 'SIX' : 'FOUR');
  } else if (runs && !illegal && extras) {
    const unit = outcome.credit === 'byes' ? 'bye' : 'leg bye';
    parts.push(`${runs} ${unit}${runs === 1 ? '' : 's'}`);
  } else if (runs) parts.push(`${runs} run${runs === 1 ? '' : 's'}`);
  return parts.join(' · ') || 'Dot ball';
}

export function runAdvice(run: RunStatus, holding: boolean, retro = false) {
  if (run.returning) return { text: 'Turning back' };
  if (run.queued) return { text: 'Next run called' };
  if (holding) return { text: run.active ? 'Stopping at the crease' : 'Holding' };
  const next = !retro && run.active;
  const margin = next ? run.nextMargin : run.margin;
  if (margin === undefined) return { text: 'Finish run' };
  if (margin <= 0) return { text: next ? 'Next · High risk' : 'High risk', risk: 'high' };
  if (margin <= 0.35) return { text: next ? 'Next · Tight' : 'Tight run', risk: 'tight' };
  return { text: next ? 'Next · Safe' : 'Safe run', risk: 'safe' };
}
