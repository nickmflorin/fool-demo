import { lookup } from './lookup.ts';

/**
 * Returns a count with its noun in the right number: `1 comment`, `0 comments`, `3 comments`. The
 * plural form defaults to the noun with an `s`.
 */
export const plural = (count: number, word: string, many = `${word}s`): string =>
  `${count} ${count === 1 ? word : many}`;

/**
 * Defines the plural nouns a log's own text counts with, each with its singular.
 */
const Singular: Readonly<Record<string, string>> = {
  agents: 'agent',
  comments: 'comment',
  duplicates: 'duplicate',
  failures: 'failure',
  files: 'file',
  findings: 'finding',
  issues: 'issue',
  problems: 'problem',
  PRs: 'PR',
  replies: 'reply',
  reviewers: 'reviewer',
  reviews: 'review',
  rules: 'rule',
  threads: 'thread',
};

const OneOfMany = new RegExp(
  `\\b1 ((?:inline |review |pull request |serious )?)(${Object.keys(Singular).join('|')})\\b`,
  'g',
);

/**
 * Returns a log's text with every count of one given its singular noun, so `1 reviews posted` reads
 * `1 review posted` whichever source wrote it.
 */
export const singularCounts = (text: string): string =>
  text.replace(
    OneOfMany,
    (_whole, between: string, noun: string) => `1 ${between}${Singular[noun] ?? noun}`,
  );

/**
 * Returns a pull request's title without the commit type before it, such as `feat(pantry): `,
 * opened on a capital as an issue's title is.
 */
export const plainTitle = (title: string): string => {
  const plain = title.replace(/^\w+(?:\([^)]*\))?!?: /, '');
  return plain.charAt(0).toUpperCase() + plain.slice(1);
};

/**
 * Defines the checks' tools by what each one checks.
 */
const CheckedBy = {
  cspell: 'spelling',
  eslint: 'lint',
  jsdoc: 'doc comments',
  prettier: 'format',
} as const satisfies Record<string, string>;

/**
 * Returns a step of the log in words that need no knowledge of the tools: `cspell at stop: …` reads
 * `spelling: …`, and the gate that let a write through reads as the write it let through.
 */
export const plainStep = (text: string): string =>
  text
    .replace(/^released: (.+)/, 'rules read, writes $1')
    .replace(
      /^(\w+) at [\w-]+: /,
      (_whole, tool: string) =>
        `${lookup<string, string>(CheckedBy, tool.toLowerCase()) ?? tool}: `,
    )
    .replace(/^refute: /, 'challenge: ')
    .replace(/\bJSDoc pass\b/, 'doc comments pass')
    .replace(/\bJSDoc\b/g, 'doc comment');

/**
 * Defines what stands before a path of the repository in a full one: a worktree, or the checkout
 * a live session works in.
 */
const CheckoutPath = /^.*\/(?:worktrees\/[^/]+|live\/[^/]+\/[^/]+)\/(?=.)/;

/**
 * Defines the scratch folder of a run's sessions, whole or cut short with the text it is in.
 */
const ScratchPath =
  /(?<![\w.-])(?:\/private)?\/tmp\/(?:(?:fool[\w-]*\/?)?(?:claude[\w-]*)?…|(?:fool-demo-\w+\/)?(?:claude(?:-\d+)?\/)?)/g;

/**
 * Returns text with no folder of this machine in it: a path under a home folder is told from the
 * repository's root, or by its last name outside one, a scratch file from its own folder, and a git
 * command without the folder it ran in. A film is seen by people who should not learn where its
 * machine keeps things.
 */
export const withoutMachine = (text: string): string =>
  text
    .replaceAll(/\bgit -C \S+\s+/g, 'git ')
    .replaceAll(/\bgit -C \S+$/gm, 'git…')
    .replaceAll(ScratchPath, path => (path.endsWith('…') ? '…' : ''))
    .replaceAll(
      /(?<![\w./-])(?:~|\/(?:Users|home)\/[^\s/`'"(),:;]+)(?:\/[^\s`'"(),:;]*)?/g,
      path => {
        const inCheckout = path.replace(CheckoutPath, '');
        const name = inCheckout === path ? baseName(path.replace(/\/$/, '')) : inCheckout;
        return path.split('/').length < (path.startsWith('~') ? 2 : 4) || name.startsWith('-Users-')
          ? '~'
          : name;
      },
    );

/**
 * Returns the one line an agent's report opens with, or null where it tells a viewer nothing: the
 * commit it read, the top of a table or of a numbered list, or the words it was launched with.
 */
export const plainResult = (summary: string, label: null | string): null | string => {
  const told = summary.replace(/^Head: [0-9a-f]{7,40}\b\.?\s*/, '');
  return told === '' || told === label || /^(?:\||\d+\. |[[{]$)/.test(told)
    ? null
    : told.replaceAll('`', '');
};

/**
 * Returns the name of the rule a check found broken. The formatter has one rule, named as the tool
 * itself, which says nothing beside the tool's name.
 */
export const plainRule = (rule: string): string => (rule === 'prettier' ? 'formatting' : rule);

/**
 * Returns a path's file name.
 */
export const baseName = (path: string): string => path.split('/').pop() ?? path;

/**
 * Returns Markdown a session wrote as a tile can show it: a link as its words or its number, a
 * table's row as its cells, and no code fence or color code. A pictograph is left out, since a
 * terminal draws it two cells wide and moves the rest of its row.
 */
export const readable = (markdown: string): string =>
  markdown
    .split('\n')
    .filter(line => !/^\s*(?:```|\|?(?:\s*:?-{3,}:?\s*\|)+)/.test(line))
    .map(line =>
      line
        .replace(/^\s*\|(.+)\|\s*$/, (_, cells: string) =>
          cells
            .split('|')
            .map(cell => cell.trim())
            .join(' · '),
        )
        .replaceAll(/!?\[([^\]]+)\]\([^)]*\)/g, '$1')
        .replaceAll(/https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/(?:pull|issues)\/(\d+)/g, '#$1')
        .replaceAll(/\^\[\[[\d;]*m/g, '')
        .replaceAll('✅', '✓')
        .replaceAll('❌', '✗')
        .replaceAll(/\p{Emoji_Presentation}\uFE0F?\s?/gu, ''),
    )
    .join('\n');
