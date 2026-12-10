import { basename } from 'node:path';

import type { ShellRun } from '@tooling/lib/shell';
import { GitHubApiRequest } from '@tooling/monorepo/model/github/tool-calls';

const GhProseCommands = new Set(['issue comment', 'issue create', 'issue new', 'pr comment']);

const GhBodyEditCommands = new Set(['issue edit', 'pr edit', 'pr review']);

const GhIssueCreateCommands = new Set(['issue create', 'issue new']);

const GhBodyFlags = new Set(['--body', '--body-file', '-F', '-b']);

const GhBodyFlagAssignment = /^--body(?:-file)?=/;

const ghSubcommandOf = (words: readonly string[]): string =>
  words.slice(0, 1).some(word => basename(word) === 'gh')
    ? `${words.at(1) ?? ''} ${words.at(2) ?? ''}`
    : '';

const isGhBodyFlag = (word: string): boolean =>
  GhBodyFlags.has(word) || GhBodyFlagAssignment.test(word);

/**
 * Reports whether a shell run writes a body GitHub renders.
 *
 * Creating a comment or an issue always writes a body. An edit or a review writes one only when a
 * body flag carries it, and a raw `gh api` call only when it sets a body field, so a label-only
 * edit, a bare approval and a read-only API call write none.
 *
 * @param {ShellRun} run The run, read for its words.
 * @param {string} command The whole command the run belongs to, which a `gh api` call is read from.
 */
export const writesGitHubBody = (run: ShellRun, command: string): boolean => {
  const subcommand = ghSubcommandOf(run.words);
  if (GhProseCommands.has(subcommand)) {
    return true;
  }
  if (GhBodyEditCommands.has(subcommand)) {
    return run.words.slice(3).some(isGhBodyFlag);
  }
  return GitHubApiRequest.of(run, { command })?.field('body') !== undefined;
};

/**
 * Reports whether a shell run is a `gh` call that creates an issue.
 */
export const createsGitHubIssue = (run: ShellRun): boolean =>
  GhIssueCreateCommands.has(ghSubcommandOf(run.words));
