import type { PullRequestReference } from '@tooling/github/pull-requests';
import { PullUrlPattern, referenceOfArguments } from '@tooling/github/pull-requests';
import { stringField } from '@tooling/lib/claude-hooks';
import { statementsOf } from '@tooling/lib/shell';

import { PullRequestDiffReadSchema } from './schemas.mts';

/**
 * Defines the shape of a command that moves the shell to another directory, opening a subshell or
 * not.
 *
 * A `gh pr diff` that names no repository reads the pull request of whatever checkout the shell is
 * in when it runs, which after one of these is not the checkout the hook resolves against.
 */
const DirectoryChange = /^\(*(?:cd|pushd)(?:\s|$)/;

const bashReferenceOf = (input: unknown): null | PullRequestReference => {
  const commands = statementsOf(stringField(input, 'command') ?? '').map(segment =>
    segment.trim().split(/\s+/),
  );
  const diff = commands.find(words => words.slice(0, 3).join(' ') === 'gh pr diff');
  if (diff === undefined) {
    return null;
  }
  const reference = referenceOfArguments(diff.slice(3));
  const isRepositoryNamed =
    reference.repo !== null || PullUrlPattern.test(reference.selector ?? '');
  const movesDirectory = commands
    .slice(0, commands.indexOf(diff))
    .some(words => DirectoryChange.test(words.join(' ')));
  return movesDirectory && !isRepositoryNamed ? null : reference;
};

const pullRequestReadReferenceOf = (input: unknown): null | PullRequestReference => {
  const parsed = PullRequestDiffReadSchema.safeParse(input);
  return parsed.success
    ? { repo: `${parsed.data.owner}/${parsed.data.repo}`, selector: String(parsed.data.pullNumber) }
    : null;
};

/**
 * Defines the reader that parses a tool call's input into the pull request it reads the diff of,
 * keyed by the name of each tool a review fetches a diff through.
 */
export const ReferenceReaders: Partial<
  Record<string, (input: unknown) => null | PullRequestReference>
> = {
  Bash: bashReferenceOf,
  mcp__github__pull_request_read: pullRequestReadReferenceOf,
};

/**
 * Resolves the reader for a tool a review fetches a diff through, or undefined for any other tool,
 * one named after an `Object.prototype` key included.
 */
export const referenceReaderFor = (
  toolName: string,
): ((input: unknown) => null | PullRequestReference) | undefined =>
  Object.hasOwn(ReferenceReaders, toolName) ? ReferenceReaders[toolName] : undefined;
