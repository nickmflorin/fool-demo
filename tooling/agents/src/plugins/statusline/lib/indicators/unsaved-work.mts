import type { gitOrNull } from '@tooling/github/git/runner';

import { parseGitStatus } from './readings.mts';

/**
 * Defines the function that runs a git command in a directory and returns its output, or null when
 * the command fails.
 */
export type GitRunner = typeof gitOrNull;

/**
 * Measures the work in a checkout that is not yet saved: its changed files and its commits that no
 * remote holds.
 *
 * A git read that fails or returns a count that is not a number leaves the state unknown, and an
 * unknown state is never safe, because a status line that showed it as saved would tell the user
 * their work is safe when it may not be.
 */
export class UnsavedWork {
  public readonly changedFiles: number;
  public readonly hasUpstream: boolean;
  public readonly isKnown: boolean;
  public readonly unpushedCommits: number;

  public get isSafe(): boolean {
    return this.isKnown && this.changedFiles === 0 && this.unpushedCommits === 0;
  }

  constructor(directory: string, runGit: GitRunner) {
    const status = runGit(['status', '--porcelain=v2', '--branch'], { cwd: directory });
    if (status === null) {
      this.changedFiles = 0;
      this.hasUpstream = false;
      this.isKnown = false;
      this.unpushedCommits = 0;
      return;
    }
    const { aheadOfUpstream, changedFiles, hasUpstream } = parseGitStatus(status);
    const unpushedCommits = aheadOfUpstream ?? UnsavedWork.commitsAheadOfRemotes(directory, runGit);
    this.changedFiles = changedFiles;
    this.hasUpstream = hasUpstream;
    this.isKnown = unpushedCommits !== null;
    this.unpushedCommits = unpushedCommits ?? 0;
  }

  private static commitsAheadOfRemotes(directory: string, runGit: GitRunner): null | number {
    const count = runGit(['rev-list', '--count', 'HEAD', '--not', '--remotes'], {
      cwd: directory,
    });
    const parsed = count === null ? Number.NaN : Number.parseInt(count, 10);
    return Number.isNaN(parsed) ? null : parsed;
  }
}
