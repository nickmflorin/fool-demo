import { Buffer } from 'node:buffer';

import { SmallEditLimits } from '@tooling/monorepo/config/rules';
import { AheadByteBudget, DenialByteBudget } from '@tooling/monorepo/config/write-gate';
import type { ILibraryRule, RegenerationCommand } from '@tooling/monorepo/model';

import type { StopNoticeSection } from '../../../sessions/index.mts';

import { appliesWhenLinesOf } from '../../reads/write-hold.mts';

/**
 * Defines the members of a rule a reason lists it by, and the card text its size is priced by.
 */
export type ListedRule = Pick<
  ILibraryRule,
  'appliesWhen' | 'cardBlock' | 'cardPath' | 'hasAppliesWhen' | 'path' | 'stem'
> & { readonly card: Pick<ILibraryRule['card'], 'isComplete'> };

const SmallEditLines = String(SmallEditLimits.lines);

const SmallEditCharacters = String(SmallEditLimits.characters);

const SectionSeparatorBytes = 2;

const ProseOnlyCodeAdvice =
  'A code change, a new file or a page belongs to the dispatching session or a code agent. Make ' +
  'the write again touching only the block or the comment, and report the code change it wanted ' +
  'as a finding.';

const ProseOnlyDirectiveAdvice =
  "Directive comments, their reasons included, are not the prose-writer's to edit. Make the " +
  'write again leaving each directive as it stands, and report the change it wanted as a finding.';

interface ProseOnlyReasonOptions {
  readonly isDirective?: boolean;
}

/**
 * Defines how a denial's held rules divide under the card budget: the rules whose cards it carries,
 * the rules past the budget, and the bytes the carried cards spend.
 */
export interface CardSplit<Rule extends ListedRule = ListedRule> {
  readonly carried: readonly Rule[];
  readonly overBudget: readonly Rule[];
  readonly spent: number;
}

/**
 * Divides held rules, in order, into those whose cards fit within a budget of bytes and those past
 * it.
 */
export const splitByBudget = <Rule extends ListedRule>(
  rules: readonly Rule[],
  budget: number,
): CardSplit<Rule> =>
  rules.reduce<CardSplit<Rule>>(
    (split, rule) => {
      const spent = split.spent + Buffer.byteLength(rule.cardBlock) + SectionSeparatorBytes;
      return spent > budget
        ? { ...split, overBudget: [...split.overBudget, rule] }
        : { ...split, carried: [...split.carried, rule], spent };
    },
    { carried: [], overBudget: [], spent: 0 },
  );

interface CardSectionOptions {
  readonly carried: readonly ListedRule[];
  readonly gated: readonly ListedRule[];
  readonly referenced?: readonly ListedRule[];
}

const cardSectionOf = (
  repoPath: string,
  { carried, gated, referenced = [] }: CardSectionOptions,
): string => {
  const carriedStems = new Set(carried.map(rule => rule.stem));
  const referencedStems = new Set(referenced.map(rule => rule.stem));
  const repeated = gated.filter(rule => referencedStems.has(rule.stem));
  const notRepeated = gated.filter(rule => !referencedStems.has(rule.stem));
  const shown = notRepeated.filter(rule => carriedStems.has(rule.stem));
  const notCarried = notRepeated.filter(rule => !carriedStems.has(rule.stem));
  const thin = [...shown, ...repeated].filter(rule => !rule.card.isComplete);
  const held = `WRITE GATE: this write to ${repoPath} is held on ${String(gated.length)} rule(s)`;
  return [
    shown.length > 0
      ? `${held} whose requirements cards follow. Repeat the same write in line with them. The ` +
        'full rule is at the path each card ends with, and is read in full where a card is not ' +
        'enough.'
      : `${held} whose requirements cards are not shown here. The lists below say where each ` +
        'card is: bring the write into line with every one, reading what a list asks for, then ' +
        'repeat the same write.',
    ...shown.map(rule => rule.cardBlock),
    ...(repeated.length === 0
      ? []
      : [
          [
            'These cards are already in this conversation, carried by the denial of an earlier ' +
              'call, and are not repeated. Bring this write into line with each of them as well, ' +
              'and read a rule in full at its path where its card is no longer in view:',
            ...repeated.map(rule => `- ${rule.path}`),
          ].join('\n'),
        ]),
    ...(thin.length === 0
      ? []
      : [
          [
            'These cards are thin, and release the repeated write only where it is an Edit ' +
              'or MultiEdit of an existing file that changes at most ' +
              `${SmallEditLines} lines and ${SmallEditCharacters} characters. ` +
              'Before any other write, each of these rules is read in full:',
            ...thin.map(rule => `- ${rule.path}`),
          ].join('\n'),
        ]),
    ...(notCarried.length === 0
      ? []
      : [
          [
            "These cards do not fit this denial's size budget and are not carried, so each card " +
              'file is read in full before the write. A card file that is stale releases ' +
              'nothing, so where the write is still held after its card file was read, the full ' +
              'rule beside it is read in full instead:',
            ...notCarried.map(rule => `- ${rule.cardPath} (full rule: ${rule.path})`),
          ].join('\n'),
        ]),
  ].join('\n\n');
};

const CardsAheadHeading = 'WRITE CARDS AHEAD';

const aheadSectionOf = (ahead: readonly ListedRule[]): string =>
  [
    `${CardsAheadHeading}: ${String(ahead.length)} further rule(s) hold a whole-file write to a ` +
      'file this context has read, and their requirements cards follow so that a later write ' +
      'to one of those files is not denied for them. None of them holds this write, and each ' +
      'card releases a later write as it would if a later denial carried it.',
    ...ahead.map(rule => rule.cardBlock),
  ].join('\n\n');

/**
 * Defines what a deny reason is composed from.
 */
export interface ReminderOptions {
  /**
   * The rules that apply to only some writes, which declare an `applies-when` and hold nothing: a
   * writer reads the ones whose line fits, and each is listed once per file until it has been read.
   */
  readonly advised?: readonly ListedRule[];
  /**
   * The reason the gate names the rules rather than holding, or undefined where it holds.
   */
  readonly advisory?: string;
  /**
   * The rules a whole-file write to a file the context has read would be held on, whose cards a
   * card-carrying denial adds after the held rules' cards; empty where there are none.
   */
  readonly ahead?: readonly ListedRule[];
  /**
   * The held rules whose cards fit the denial, where fewer than every held rule's card fits; every
   * held rule where undefined.
   */
  readonly carried?: readonly ListedRule[];
  /**
   * Whether the held rules are carried as their requirements cards rather than listed by path.
   *
   * @default false
   */
  readonly carriesCards?: boolean;
  /**
   * The rules the write is held on that have not been read this session: every gateless rule the
   * path selects, and every gated rule the text exercises; empty when every one has been read.
   */
  readonly gated: readonly ListedRule[];
  /**
   * The rules named rather than held, not yet named this session: the gated rules the path selects
   * and the text does not exercise, or every rule the path selects where the gate cannot hold.
   */
  readonly named: readonly ListedRule[];
  /**
   * The count of held rules with a read recorded for another session or agent, which releases
   * nothing in this one; zero where none has.
   */
  readonly recordedElsewhere?: number;
  /**
   * The held rules whose cards an earlier call's denial already carried into the conversation,
   * listed by path rather than carried again.
   */
  readonly referenced?: readonly ListedRule[];
}

/**
 * Composes the reason a write is refused because it adds prose its context is outside the audience
 * of.
 *
 * @param {string} repoPath The file's path, relative to its checkout.
 * @param {string} contextName The name of the context that made the write.
 * @param {readonly string[]} declarations The declarations the write documents, where known.
 *
 * @returns {string}
 *   The denial text, headed PROSE DEFERRED, with one line for each declaration named.
 */
export const proseDeferredReason = (
  repoPath: string,
  contextName: string,
  declarations: readonly string[],
): string =>
  [
    `PROSE DEFERRED: this write to ${repoPath} adds a comment or a JSDoc block, and the ` +
      `${contextName} context is outside the audience of the comment and JSDoc rules, so it ` +
      'writes no prose. Leave each declaration without its block (and each comment out), make ' +
      'the same write again without the prose, and put the why of each changed declaration in ' +
      'your report: what a reader could not reconstruct from the code. The dispatching session ' +
      'writes the prose afterwards from that report. A directive comment (an ESLint, TypeScript, ' +
      'coverage, spelling or Prettier instruction) is not prose and stays.',
    ...declarations.map(declaration => `- ${declaration}`),
  ].join('\n');

/**
 * Composes the reason a prose-writer's write is refused because it changes something other than a
 * JSDoc block or a comment.
 *
 * @param {string} repoPath The file's path, relative to its checkout.
 * @param {string} detail What the write did, completing `this write to <path> …`.
 * @param {ProseOnlyReasonOptions} [options]
 *   Whether a directive comment alone caused the refusal, which has the text advise leaving each
 *   directive as it stands rather than retrying on the block or the comment.
 *
 * @returns {string} The denial text, headed `PROSE ONLY`.
 */
export const proseOnlyReason = (
  repoPath: string,
  detail: string,
  { isDirective = false }: ProseOnlyReasonOptions = {},
): string => {
  const advice = isDirective ? ProseOnlyDirectiveAdvice : ProseOnlyCodeAdvice;
  return (
    `PROSE ONLY: this write to ${repoPath} ${detail}, and the prose-writer context writes JSDoc ` +
    `blocks and comments and nothing else. ${advice}`
  );
};

interface RegeneratedReasonOptions {
  readonly command: RegenerationCommand;
}

/**
 * Composes the reason a hand write to a generated file is refused, naming the command that
 * regenerates it.
 *
 * @param {string} repoPath The file's path, relative to its checkout.
 * @param {RegeneratedReasonOptions} options The command that regenerates the file.
 *
 * @returns {string} The denial text, headed `GENERATED FILE`.
 */
export const regeneratedReason = (
  repoPath: string,
  { command }: RegeneratedReasonOptions,
): string =>
  `GENERATED FILE: ${repoPath} is generated, so the gate refuses a hand write to it. Change its ` +
  `source and run \`${command}\` to regenerate it.`;

/**
 * Composes the text the gate answers a write listed on rules with: the rules that hold it, the
 * cards carried ahead for later writes, and the rules named or advised beside them.
 *
 * @param {string} repoPath The file's path, relative to its checkout.
 * @param {ReminderOptions} options
 *   The held, carried-ahead, named and advised rules, and why the gate degraded where it has.
 */
export const reminderFor = (
  repoPath: string,
  {
    advised = [],
    advisory,
    ahead = [],
    carried,
    carriesCards = false,
    gated,
    named,
    recordedElsewhere = 0,
    referenced,
  }: ReminderOptions,
): string => {
  const sections: string[] = [];
  if (gated.length > 0 && carriesCards) {
    sections.push(
      cardSectionOf(repoPath, { carried: carried ?? gated, gated, referenced }),
      ...(ahead.length === 0 ? [] : [aheadSectionOf(ahead)]),
    );
  } else if (gated.length > 0) {
    sections.push(
      [
        `WRITE GATE: this write to ${repoPath} is held on ${String(gated.length)} rule(s) that ` +
          `have not been read this session. ISSUE ALL ${String(gated.length)} READ CALLS IN ONE ` +
          'MESSAGE, never one rule per message: the reads then run in parallel, where one at a ' +
          'time costs a round trip per rule. Read each in full with the Read tool, no offset and ' +
          'no limit, then make the same write again. A retry before the read is held again, and ' +
          'so is one after a subagent was sent to read the rules: only a Read in this context ' +
          'releases the hold.' +
          (recordedElsewhere > 0
            ? ` Reads of ${String(recordedElsewhere)} of these rules are recorded for other ` +
              'contexts, and a read releases only the context that made it, so each is read here.'
            : ''),
        ...gated.map(rule => `- ${rule.path}`),
      ].join('\n'),
    );
  }
  if (named.length > 0) {
    const count = String(named.length);
    sections.push(
      [
        advisory === undefined
          ? `WRITE SCOPE: ${count} further rule(s) attach on write for ${repoPath}, and the part ` +
            'of the file this write changes carries none of the constructs they govern, so it ' +
            'cannot break them and they do not hold it. Each one holds the first later write ' +
            'whose change carries its construct.'
          : `WRITE SCOPE: ${count} rule(s) attach on write for ${repoPath} and govern this ` +
            'write, and the gate cannot hold it, for the reason below. Read every one in full ' +
            'before writing.',
        ...(advisory === undefined ? [] : named.map(rule => `- ${rule.path}`)),
      ].join('\n'),
    );
  }
  if (advised.length > 0) {
    sections.push(
      [
        `WRITE ADVISORY: ${String(advised.length)} rule(s) attach on write for ${repoPath} and ` +
          'apply to only some writes, so none of them holds this one. Where the "Applies when" ' +
          'line of one fits what you are writing, read it in full and bring the write into line ' +
          'with it; one that does not fit needs no read. A rule listed here is listed once for ' +
          'each file it governs, and one that governed a file the main context wrote and was ' +
          'never read is raised once more when the turn ends.',
        ...advised.flatMap(rule => [`- ${rule.path}`, ...appliesWhenLinesOf(rule)]),
      ].join('\n'),
    );
  }
  if (advisory !== undefined) {
    sections.push(`WRITE GATE DEGRADED: ${advisory}`);
  }
  return sections.join('\n\n');
};

/**
 * Defines what a denial fitted to {@link DenialByteBudget} is composed from.
 */
export interface FittedDenialOptions<Rule extends ListedRule = ListedRule> extends Omit<
  ReminderOptions,
  'ahead' | 'carried' | 'carriesCards' | 'gated'
> {
  /**
   * The rules whose cards the denial may carry ahead for later writes, in order of priority.
   */
  readonly aheadCandidates: readonly Rule[];
  readonly gated: readonly Rule[];
}

/**
 * Defines a denial fitted to {@link DenialByteBudget}, with the rules whose cards its text carries.
 */
export interface FittedDenial<Rule extends ListedRule = ListedRule> {
  /**
   * The rules carried ahead whose cards fit the denial.
   */
  readonly carriedAhead: readonly Rule[];
  /**
   * The held rules whose cards fit the denial.
   */
  readonly carriedHeld: readonly Rule[];
  readonly reason: string;
}

interface TrimOptions<Rule extends ListedRule> {
  readonly cards: Omit<FittedDenial<Rule>, 'reason'>;
  readonly reminder: Omit<FittedDenialOptions<Rule>, 'aheadCandidates'>;
}

const trimmedDenialOf = <Rule extends ListedRule>(
  repoPath: string,
  { cards, reminder }: TrimOptions<Rule>,
): FittedDenial<Rule> => {
  const reason = reminderFor(repoPath, {
    ...reminder,
    ahead: cards.carriedAhead,
    carried: cards.carriedHeld,
    carriesCards: true,
  });
  if (
    Buffer.byteLength(reason) <= DenialByteBudget ||
    cards.carriedAhead.length + cards.carriedHeld.length === 0
  ) {
    return { ...cards, reason };
  }
  return trimmedDenialOf(repoPath, {
    cards:
      cards.carriedAhead.length > 0
        ? { ...cards, carriedAhead: cards.carriedAhead.slice(0, -1) }
        : { ...cards, carriedHeld: cards.carriedHeld.slice(0, -1) },
    reminder,
  });
};

/**
 * Composes the denial of a held write within {@link DenialByteBudget}, carrying as many held cards
 * and cards ahead as fit, and names the rules whose cards it carries.
 */
export const fittedDenialOf = <Rule extends ListedRule>(
  repoPath: string,
  { aheadCandidates, ...reminder }: FittedDenialOptions<Rule>,
): FittedDenial<Rule> => {
  const referencedStems = new Set(reminder.referenced?.map(rule => rule.stem));
  const held = splitByBudget(
    reminder.gated.filter(rule => !referencedStems.has(rule.stem)),
    DenialByteBudget,
  );
  return trimmedDenialOf(repoPath, {
    cards: {
      carriedAhead:
        reminder.gated.length === 0
          ? []
          : splitByBudget(aheadCandidates, Math.min(AheadByteBudget, DenialByteBudget - held.spent))
              .carried,
      carriedHeld: held.carried,
    },
    reminder,
  });
};

/**
 * Defines one unread advised rule as the reason that holds the end of a turn lists it.
 */
export interface AdvisoryStopRule {
  /**
   * The rule's "Applies when" line, or undefined where the rule declares none.
   */
  readonly appliesWhen: string | undefined;
  readonly path: string;
  /**
   * The files the turn wrote that the rule governs.
   */
  readonly written: readonly string[];
}

/**
 * Composes the section that holds the end of a turn on the advised rules it never read, each listed
 * under the files it governed, with a summary counting the rules and the files.
 *
 * @param {readonly AdvisoryStopRule[]} rules The unread advised rules.
 *
 * @returns {StopNoticeSection} The section, whose text is headed `WRITE ADVISORY`.
 */
export const advisoryStopNotice = (rules: readonly AdvisoryStopRule[]): StopNoticeSection => ({
  summary:
    `WRITE ADVISORY (${String(rules.length)} rule(s) over ` +
    `${String(new Set(rules.flatMap(rule => rule.written)).size)} file(s))`,
  text: [
    `WRITE ADVISORY: ${String(rules.length)} unread rule(s) may apply to what this turn wrote. ` +
      'Read each one whose "Applies when" line fits and bring the files into line with it. For ' +
      'the rest, end the turn with one line, `Ignored N advisory rules (not applicable): <file ' +
      'names>. Say "explain" for reasoning.`, and give the reasoning only if asked.',
    ...[...Map.groupBy(rules, rule => rule.written.join(', '))].flatMap(([written, members]) => [
      `Written: ${written}`,
      ...members.flatMap(({ appliesWhen, path }) => [
        `- ${path}`,
        ...(appliesWhen === undefined ? [] : [`    Applies when: ${appliesWhen}`]),
      ]),
    ]),
  ].join('\n'),
});
