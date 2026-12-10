/**
 * Defines the fields of an ESLint message this classifier reads.
 */
export interface LintMessage {
  readonly column?: number;
  readonly line?: number;
  readonly message: string;
  readonly ruleId: null | string;
  readonly severity: number;
}

/**
 * Defines one file's verdict in the report the local-verifying ledger records.
 */
export interface FileVerdict {
  /**
   * The rules behind every finding that fails the file, sorted and without repeats.
   */
  readonly blockingRules: readonly string[];
  /**
   * The number of findings of any kind, blocking or not, that came from a rule that needs a type
   * program.
   */
  readonly typeAwareMessages: number;
  /**
   * The blocking rules that need a type program, sorted and without repeats.
   */
  readonly typeAwareRules: readonly string[];
}

/**
 * Defines what a message is, once the diff has decided whether the branch is answerable for it.
 *
 * The kinds `untouched` and `layout-only` are intermediates: neither reaches a verdict until the
 * fork-point lint has settled whether its warning predates the branch.
 */
export type MessageKind =
  | 'error'
  | 'exempt'
  | 'introduced'
  | 'layout-only'
  | 'pre-existing'
  | 'touched'
  | 'untouched';

export const KindLabels = {
  error: 'error',
  exempt: 'warning from a rule the changed-lines gate exempts',
  introduced: 'warning the branch introduced',
  'layout-only': 'warning on a line the branch only re-laid out',
  'pre-existing': 'warning that predates the branch',
  touched: 'warning on a line the branch changed',
  untouched: 'warning on a line the branch did not change',
} as const satisfies Record<MessageKind, string>;

/**
 * Defines whether a message of each kind fails a file's verdict.
 */
export const IsBlockingKind = {
  error: true,
  exempt: false,
  introduced: true,
  'layout-only': true,
  'pre-existing': false,
  touched: true,
  untouched: true,
} as const satisfies Record<MessageKind, boolean>;

/**
 * Defines a run of lines in the fork-point file.
 */
export interface BaseRange {
  readonly count: number;
  readonly start: number;
}

/**
 * Defines a message with the diff's verdict attached, and the fork-point line or lines it maps back
 * to.
 */
export interface ClassifiedMessage extends LintMessage {
  readonly baseLine: null | number;
  /**
   * The fork-point lines the message's line replaced, or null when its line is in no layout-only
   * hunk.
   */
  readonly baseRange: BaseRange | null;
  readonly file: string;
  readonly kind: MessageKind;
}

/**
 * Counts the fork-point report's occurrences, keyed as {@link classifyAgainstBaseline} spends them.
 *
 * @param {Record<string, readonly string[]>} baseline
 *   Each file's fork-point messages, as `ruleId:line` keys.
 *
 * @returns {Map<string, number>} The occurrences, by `file|rule:line`.
 */
export const unspentOccurrencesOf = (
  baseline: Record<string, readonly string[]>,
): Map<string, number> =>
  Object.entries(baseline)
    .flatMap(([file, keys]) => keys.map(key => `${file}|${key}`))
    .reduce(
      (counts, key) => counts.set(key, (counts.get(key) ?? 0) + 1),
      new Map<string, number>(),
    );

/**
 * Spends one fork-point occurrence of a rule within a range of fork-point lines, and reports
 * whether there was one.
 *
 * The counter is consumed rather than read, so a layout-only hunk is answerable for a rule only
 * where the fork point had at least as many warnings of it as the hunk now has, and a hunk cannot
 * spend the same fork-point warning twice.
 */
const spendInRange = (
  file: string,
  ruleId: null | string,
  { count, start }: BaseRange,
  remaining: Map<string, number>,
): boolean => {
  const unspent = Array.from({ length: count }, (_, offset) => {
    const key = `${file}|${ruleId}:${start + offset}`;
    return { key, occurrences: remaining.get(key) ?? 0 };
  }).find(candidate => candidate.occurrences > 0);
  if (unspent === undefined) {
    return false;
  }
  remaining.set(unspent.key, unspent.occurrences - 1);
  return true;
};

/**
 * Settles each `untouched` and `layout-only` message against the fork-point report: one that the
 * baseline still has an unspent occurrence of predates the branch, and one it does not is the
 * branch's. A `layout-only` message looks for that occurrence on any line of its base range.
 *
 * The count is spent rather than merely read, which is what makes a second warning of the same rule
 * on the same fork-point line `introduced` while the first stays `pre-existing`. A branch that adds
 * a duplicate of a warning already there is answerable for the one it added and not for the one it
 * found, and only a consuming counter tells those apart, where a membership test would clear both.
 *
 * The parameter `remaining` is mutated for that reason, so a caller passes a map it owns.
 *
 * @param {readonly ClassifiedMessage[]} messages Every message, at whatever kind the diff gave it.
 * @param {Map<string, number>} remaining The unspent fork-point occurrences, by `file|rule:line`.
 *
 * @returns {ClassifiedMessage[]}
 *   The messages, with every `untouched` and `layout-only` one settled.
 */
export const classifyAgainstBaseline = (
  messages: readonly ClassifiedMessage[],
  remaining: Map<string, number>,
): ClassifiedMessage[] =>
  messages.map((message): ClassifiedMessage => {
    if (message.kind === 'layout-only') {
      return {
        ...message,
        kind:
          message.baseRange !== null &&
          spendInRange(message.file, message.ruleId, message.baseRange, remaining)
            ? 'pre-existing'
            : 'introduced',
      };
    }
    if (message.kind !== 'untouched') {
      return message;
    }
    const key = `${message.file}|${message.ruleId}:${message.baseLine}`;
    const count = remaining.get(key) ?? 0;
    remaining.set(key, count - 1);
    return { ...message, kind: count > 0 ? 'pre-existing' : 'introduced' };
  });

/**
 * Builds each linted file's verdict from its classified messages.
 *
 * @param {readonly string[]} files The repository-relative files that were linted.
 * @param {readonly ClassifiedMessage[]} classified Every message, settled against the fork point.
 * @param {(ruleId: null | string) => boolean} isTypeAware Whether a rule needs a type program.
 *
 * @returns {Record<string, FileVerdict>} The verdict per file, every linted file included.
 */
export const verdictsOf = (
  files: readonly string[],
  classified: readonly ClassifiedMessage[],
  isTypeAware: (ruleId: null | string) => boolean,
): Record<string, FileVerdict> =>
  Object.fromEntries(
    files.map(file => {
      const own = classified.filter(message => message.file === file);
      const blocking = own.filter(message => IsBlockingKind[message.kind]);
      const rulesOf = (messages: readonly ClassifiedMessage[]): string[] =>
        [...new Set(messages.map(message => message.ruleId ?? 'eslint'))].sort();
      return [
        file,
        {
          blockingRules: rulesOf(blocking),
          typeAwareMessages: own.filter(message => isTypeAware(message.ruleId)).length,
          typeAwareRules: rulesOf(blocking.filter(message => isTypeAware(message.ruleId))),
        },
      ];
    }),
  );
