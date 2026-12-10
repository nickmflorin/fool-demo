import type { HookOutcome } from '@tooling/lib/claude-hooks';
import type { RejectedSetting } from '@tooling/monorepo/model/checks';

import type { LocalCheck } from './local-files.mts';
import type { SessionTrigger, ToolOutcome } from '../../run-target.mts';
import type { StopReport } from '../../stop-report.mts';

import { localSection } from './local-files.mts';
import { rewroteSection, section } from './sections.mts';

const describeRejection = ({ file, key, reason }: RejectedSetting): string =>
  `${file}: ${key} ${reason}.`;

/**
 * Defines what {@link CheckRunReport} composes from, beside the trigger that fired.
 */
export interface ComposeOutputOptions {
  /**
   * The outcomes of the checkers over the local files the session wrote, reported after everything
   * else and never holding the turn, and absent where none were checked.
   */
  readonly local?: LocalCheck;
  /**
   * Whether a holding posture may hold the turn, false on a Stop the harness is already continuing,
   * where every finding is reported without a second hold.
   */
  readonly mayHold: boolean;
  /**
   * The outcome of every checker across every checkout.
   */
  readonly outcomes: readonly ToolOutcome[];
  /**
   * The settings the schedule rejected, which ran another value in their place.
   */
  readonly rejected: readonly RejectedSetting[];
  /**
   * The one-line notice of the retired settings the files carry, or absent where none is to be
   * reported.
   */
  readonly retiredNotice?: string | undefined;
}

const tallyOf = (outcomes: readonly ToolOutcome[], where: string): string[] =>
  outcomes
    .filter(entry => entry.outcome.findings.length > 0)
    .map(({ outcome, tool }) => `${tool}: ${outcome.findings.length} finding(s)${where}.`);

const rewroteTally = (outcomes: readonly ToolOutcome[], noun: string): string[] => {
  const count = outcomes.reduce((total, entry) => total + entry.outcome.rewrote.length, 0);
  return count > 0 ? [`check-runner rewrote ${count} ${noun}(s).`] : [];
};

interface Composition {
  /**
   * Everything the run reports without holding the turn, in full.
   */
  readonly context: string;
  readonly held: readonly ToolOutcome[];
  /**
   * The same report as one line per check, with every note in full.
   */
  readonly summary: string;
}

const compositionOf = ({
  local,
  mayHold,
  outcomes,
  rejected,
  retiredNotice,
}: ComposeOutputOptions): Composition => {
  const found = outcomes.filter(entry => entry.outcome.findings.length > 0);
  const held = mayHold ? found.filter(entry => entry.posture !== 'warn') : [];
  const warned = found.filter(entry => !held.includes(entry));
  const notes = [
    ...outcomes.flatMap(entry => entry.outcome.notes),
    ...rejected.map(describeRejection),
    ...(retiredNotice === undefined ? [] : [retiredNotice]),
  ];
  const localOutcomes = local?.outcomes ?? [];
  const context = [
    ...warned.map(entry => section({ ...entry, posture: 'warn' })),
    rewroteSection(outcomes, 'file'),
    notes.join('\n'),
    local === undefined ? '' : localSection(local),
  ]
    .filter(part => part !== '')
    .join('\n\n');
  const summary = [
    ...tallyOf(warned, ''),
    ...rewroteTally(outcomes, 'file'),
    ...tallyOf(localOutcomes, ' in local files'),
    ...rewroteTally(localOutcomes, 'local file'),
    ...notes,
    ...localOutcomes.flatMap(entry => entry.outcome.notes),
  ].join('\n');
  return { context, held, summary };
};

/**
 * Composes what a session run reports from the outcomes of its checkers: the report saved for the
 * agent and the hook's answer at a trigger.
 */
export class CheckRunReport {
  /**
   * The report a Stop pass saves, whether or not it reached the agent.
   *
   * Claude Code shows a Stop hook's `systemMessage` to the developer alone, and the one Stop field
   * the agent reads continues the conversation, so a report that must not hold the turn reaches the
   * agent only through a later event.
   */
  public get stopReport(): StopReport {
    return {
      reachedAgent: this.#composition.held.length > 0,
      text: this.#composition.context,
    };
  }

  readonly #composition: Composition;

  private constructor(composition: Composition) {
    this.#composition = composition;
  }

  public static of(options: ComposeOutputOptions): CheckRunReport {
    return new CheckRunReport(compositionOf(options));
  }

  /**
   * Answers the trigger with a block where a holding checker found something, and otherwise with
   * the report that does not hold the turn.
   *
   * That report goes as `additionalContext` after an edit and as `systemMessage` at Stop, where
   * `additionalContext` would continue the conversation.
   */
  public outcomeAt(trigger: SessionTrigger): HookOutcome {
    if (this.#composition.held.length > 0) {
      const count = this.#composition.held.reduce(
        (total, entry) => total + entry.outcome.findings.length,
        0,
      );
      const reason = [
        `check-runner (${trigger}) holds the turn on ${count} finding(s).`,
        ...this.#composition.held.map(section),
        this.#composition.context,
      ]
        .filter(part => part !== '')
        .join('\n\n');
      return { decision: 'block', reason };
    }
    if (this.#composition.context === '') {
      return null;
    }
    switch (trigger) {
      case 'after-edit':
        return { additionalContext: this.#composition.context, hookEventName: 'PostToolUse' };
      case 'at-stop':
      case 'at-subagent-stop':
        return { systemMessage: this.#composition.summary };
    }
  }
}
