import type { ToolOutcome } from '../../run-target.mts';

const FindingsShown = 5;

export const section = ({ outcome, posture, tool }: ToolOutcome): string => {
  const hidden = outcome.findings.length - FindingsShown;
  return [
    `${tool}: ${outcome.findings.length} finding(s)` +
      (posture === 'warn' ? '.' : ' to resolve before the turn ends.'),
    ...outcome.findings.slice(0, FindingsShown),
    hidden > 0 ? `...and ${hidden} more, which the next pass lists once these are resolved.` : '',
    outcome.guidance,
  ]
    .filter(line => line !== '')
    .join('\n');
};

export const rewroteSection = (outcomes: readonly ToolOutcome[], noun: string): string => {
  const rewrote = outcomes.flatMap(entry =>
    entry.outcome.rewrote.map(path => `${entry.tool}: ${path}`),
  );
  return rewrote.length > 0
    ? `check-runner rewrote ${rewrote.length} ${noun}(s):\n${rewrote.join('\n')}`
    : '';
};
