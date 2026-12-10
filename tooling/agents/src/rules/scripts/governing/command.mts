import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { stdout } from '@larder/node-lib/output/stdout';
import { isDesignDocument } from '@tooling/monorepo/journal';
import type { ILibraryRule } from '@tooling/monorepo/model';
import { heldRulesFor, Repository, writeScopedRulesFor } from '@tooling/monorepo/model';

import { isLocalDesignDocument } from '../../design-documents/hooks/design-document-rules/local-settings.mts';
import { designDocumentSelection } from '../../design-documents/hooks/design-document-rules/selection.mts';
import { selectionScopeOf } from '../../design-documents/hooks/design-document-rules/signals.mts';

/**
 * Defines one run of the command, as the command line spells it.
 */
export interface RulesGoverningOptions {
  /**
   * The agent type the rules are listed for, or `undefined` for the main thread.
   *
   * A rule whose `audience` leaves the agent out is neither held nor advised on it.
   */
  readonly agent?: string;
  /**
   * Whether the write creates the files rather than changing ones already there.
   */
  readonly creating: boolean;
  /**
   * The files the write would touch, as paths from the repository root.
   */
  readonly files: readonly string[];
  /**
   * Whether each file on disk is listed only under the rules a write that leaves it as it is would
   * be held on, by the write gate and, for a design document, by the design-document hook.
   *
   * A file not on disk keeps the path selection, because the gates judge a created file on text the
   * command does not have yet.
   */
  readonly held: boolean;
  readonly repoRoot: string;
}

/**
 * Reads the command's options off the command line.
 *
 * @throws {RangeError} If a flag is unknown or no file is named.
 */
export const rulesGoverningOptionsOf = (
  args: readonly string[],
  repoRoot: string,
): RulesGoverningOptions => {
  const agentAt = args.indexOf('--agent');
  const agent = agentAt === -1 ? undefined : args[agentAt + 1];
  if (agentAt !== -1 && (agent === undefined || agent.startsWith('-'))) {
    throw new RangeError('--agent takes the agent type to list the rules for.');
  }
  const rest = agentAt === -1 ? args : args.filter((_, index) => index !== agentAt + 1);
  const unknown = rest.find(
    arg => arg.startsWith('-') && !['--agent', '--create', '--held'].includes(arg),
  );
  if (unknown !== undefined) {
    throw new RangeError(`${unknown} is not a flag this command takes.`);
  }
  const files = rest.filter(arg => !arg.startsWith('-')).map(arg => arg.replace(/^\.\//, ''));
  if (files.length === 0) {
    throw new RangeError('Name at least one file, such as `docs/wiki/practices/index.md`.');
  }
  return {
    agent,
    creating: rest.includes('--create'),
    files,
    held: rest.includes('--held'),
    repoRoot,
  };
};

const textOnDisk = (path: string): string => (existsSync(path) ? readFileSync(path, 'utf8') : '');

interface DesignDocumentRulesOptions {
  readonly root: string;
}

const designDocumentRulesFor = (
  text: string,
  { root }: DesignDocumentRulesOptions,
): ILibraryRule[] =>
  designDocumentSelection(text, {
    root,
    scope: selectionScopeOf(text, { repository: Repository.at(root), treePaths: [] }),
  }).groups.flatMap(group => group.rules);

const rulesFor = (
  file: string,
  { agent, creating, held, repoRoot }: Omit<RulesGoverningOptions, 'files'>,
): readonly ILibraryRule[] => {
  const absolutePath = join(repoRoot, file);
  const options = {
    contextName: agent,
    creating,
    root: repoRoot,
    text: textOnDisk(absolutePath),
  };
  if (!held || !existsSync(absolutePath)) {
    return writeScopedRulesFor(file, options);
  }
  return [
    ...heldRulesFor(file, options),
    ...(isDesignDocument(file) || isLocalDesignDocument(absolutePath, { checkoutRoot: repoRoot })
      ? designDocumentRulesFor(options.text, { root: repoRoot })
      : []),
  ];
};

/**
 * Lists the path of every rule a write to any of the files is held on, each once, in the order the
 * first file to reach it names it.
 */
export const governingRulePaths = (options: RulesGoverningOptions): string[] =>
  governingRules(options).map(rule => rule.path);

/**
 * Lists every rule a write to any of the files is held on or advised on, each once, in the order
 * the first file to reach it names it.
 */
export const governingRules = ({ files, ...options }: RulesGoverningOptions): ILibraryRule[] => [
  ...new Map(
    files.flatMap(file => rulesFor(file, options)).map(rule => [rule.path, rule]),
  ).values(),
];

/**
 * Renders a rule as the command prints it: its path first, and for a rule that holds no write but
 * applies to only some, the line a session judges it by, so a change as a whole is judged once
 * before the first write.
 */
const lineOf = (rule: ILibraryRule): string =>
  rule.hasAppliesWhen ? `${rule.path} — Applies when: ${rule.appliesWhen}` : rule.path;

/**
 * Runs the command from its arguments and returns the process's exit code: zero once it has printed
 * the rules, and one for input it cannot act on, which it explains on stderr.
 */
export const rulesGoverningExitCode = (args: readonly string[], repoRoot: string): number => {
  try {
    for (const rule of governingRules(rulesGoverningOptionsOf(args, repoRoot))) {
      stdout.log(lineOf(rule));
    }
    return 0;
  } catch (error) {
    if (error instanceof RangeError) {
      stdout.error(error.message);
      return 1;
    }
    throw error;
  }
};
