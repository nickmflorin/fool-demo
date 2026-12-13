import type { FindingTool } from '../mission-control/src/events.ts';

/**
 * Describes one problem a check of the repository reports, where it says it is.
 */
export interface ReportedFinding {
  file: string;
  /**
   * The line it is on, or null where the check names the file alone.
   */
  line: null | number;
  message: string;
  rule: string;
  tool: FindingTool;
}

/**
 * Describes a write the write gate holds.
 */
export interface HeldWrite {
  /**
   * How many of the rules are met by a card, and how many have to be read in full.
   */
  cards: number;
  count: number;
  reads: number;
  /**
   * The rules whose cards the refusal carries or names, as the library's paths.
   */
  rules: string[];
  text: string;
}

/**
 * Describes what a commit came to, as its hooks and git print it.
 */
export interface CommitOutcome {
  findings: ReportedFinding[];
  /**
   * What refused it, in the words it opened on, or null where it went through.
   */
  refusal: null | string;
  /**
   * The files the hook rewrote and staged again.
   */
  restaged: string[];
  sha: null | string;
}

const Held = /WRITE GATE: this write to \S+ is held on (\d+) rule\(s\)[^.]*\./;
const CarriedCard = /^Card: \.rule-library\/(\S+)\.md$/gm;
const ListedRule = /^- \.rule-(?:library|cards)\/(\S+)\.md(?: \(full rule: \S+\))?$/gm;
const ReadInFull = /\bread in full(?: instead)?:\n((?:- .+\n?)+)/g;
const NotHolding = /^(?:WRITE (?:ADVISORY|CARDS AHEAD|SCOPE)|SCOPE):/m;
const Deferred = /PROSE DEFERRED: this write to \S+ adds a comment or a JSDoc block/;
const StopHold = /check-runner \((at-(?:subagent-)?stop)\) (?:still )?holds the turn on[^.\n]*\./;
const CommitRefusal = /check-runner \(at-commit\) refuses the commit on[^.\n]*\./;
const DebtRefusal = /DOC DEBT: this commit carries \d+ file\(s\) that code agents left owing prose/;
const OwedLine = /^- (\S+): .+ \(.+\)$/gm;
const Committed = /^\[[^\]\n]*?\b([0-9a-f]{7,40})\] /m;
const Located = /^(\S+?\.\w+):(\d+)(?::\d+)? (?:- )?(.+?) \(([^()]+)\)$/gm;
const Judged = /^(\S+?\.\w+): ([\w-]+(?:\/[\w-]+)+): (.+?)(?: \(requirement: .*\))?$/gm;

const listed = (pattern: RegExp, text: string): string[] =>
  [...text.matchAll(pattern)].map(match => match.at(1) ?? '');

/**
 * Returns the files a check runner lists under a line it opens, each after the tool that wrote it.
 */
const filesUnder = (opening: RegExp, text: string): string[] => {
  const [, list = ''] = opening.exec(text) ?? [];
  return [...new Set(listed(/^[\w-]+: (\S+\.\w+)$/gm, list))];
};

/**
 * Reads the write gate's refusal of a write, or null where a text is none.
 */
export const heldWriteIn = (refusal: string): HeldWrite | null => {
  // The rules named past the first of these hold nothing of this write.
  const text = refusal.slice(refusal.indexOf('WRITE GATE:')).split(NotHolding, 1).join('');
  const held = Held.exec(text);
  if (held === null) {
    return null;
  }
  const count = Number(held.at(1));
  const reads = listed(ReadInFull, text)
    .map(list => listed(ListedRule, list).length)
    .reduce((sum, rules) => sum + rules, 0);
  return {
    cards: Math.max(0, count - reads),
    count,
    reads,
    rules: [...new Set([...listed(CarriedCard, text), ...listed(ListedRule, text)])],
    text: held[0],
  };
};

/**
 * Returns the words a write was refused in for the comment or doc block it added, or null.
 */
export const deferredProseIn = (text: string): null | string => Deferred.exec(text)?.[0] ?? null;

/**
 * Returns the words a stop was held in, or null where a text holds none.
 */
export const stopHoldIn = (text: string): null | string => StopHold.exec(text)?.[0] ?? null;

/**
 * Returns the file of each declaration an agent was told it left owing prose, one entry for each,
 * or null where it was told of none.
 */
export const owedFilesIn = (text: string): null | string[] =>
  text.includes('DOC DEBT: your writes left these declarations owing prose')
    ? listed(OwedLine, text)
    : null;

/**
 * Returns the files the formatter rewrote after a write.
 */
export const formattedIn = (text: string): string[] =>
  filesUnder(/check-runner rewrote \d+ file\(s\):\n((?:[\w-]+: \S+\n?)+)/, text);

const toolOf = (rule: string): FindingTool => (rule.startsWith('jsdoc/') ? 'jsdoc' : 'eslint');

/**
 * Lists the problems the checks of a stop or a commit report: the linter's and the spelling
 * checker's by their line, and the rule judge's by file and rule.
 */
export const findingsIn = (text: string): ReportedFinding[] => [
  ...[...text.matchAll(Located)].map(([, file = '', line = '', message = '', rule = '']) => {
    const isSpelling = message === 'Unknown word';
    return {
      file,
      line: Number(line),
      message: isSpelling ? `Unknown word: "${rule}"` : message,
      rule: isSpelling ? 'unknown-word' : rule,
      tool: isSpelling ? ('cspell' as const) : toolOf(rule),
    };
  }),
  ...[...text.matchAll(Judged)].map(([, file = '', rule = '', message = '']) => ({
    file,
    line: null,
    message,
    rule,
    tool: 'rules' as const,
  })),
];

/**
 * Reads what a `git commit` came to from what it printed, or from what refused to run it.
 */
export const commitOutcomeIn = (text: string): CommitOutcome => ({
  findings: CommitRefusal.test(text) ? findingsIn(text) : [],
  refusal: CommitRefusal.exec(text)?.[0] ?? DebtRefusal.exec(text)?.[0] ?? null,
  restaged: filesUnder(
    /check-runner rewrote and re-staged \d+ file\(s\):\n((?:[\w-]+: \S+\n?)+)/,
    text,
  ),
  sha: Committed.exec(text)?.at(1)?.slice(0, 7) ?? null,
});
