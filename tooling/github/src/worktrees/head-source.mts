import { spawnSync } from 'node:child_process';

import type {
  HeadCommitAnswer,
  HeadExtractionAnswer,
  HeadExtractionRequest,
  IHeadSourceGit,
} from '../../../monorepo/src/model/claude/types.mts';
import type { SpawnSyncReturns } from 'node:child_process';

const ArchiveByteCeiling = 256 * 1024 * 1024;

/**
 * Defines what a {@link HeadSourceGit} is built from.
 */
export interface HeadSourceGitOptions {
  /**
   * The root of the checkout whose last commit is read.
   */
  readonly root: string;
}

const failureOf = (result: SpawnSyncReturns<Buffer>): null | string => {
  if (result.error !== undefined) {
    return result.error.message;
  }
  if (result.status === 0) {
    return null;
  }
  const stderr = result.stderr.toString().trim();
  if (stderr !== '') {
    return stderr;
  }
  return result.signal === null
    ? `exit status ${String(result.status)}`
    : `ended by signal ${result.signal}`;
};

/**
 * Answers the hook source snapshot's git requests against a checkout.
 *
 * It uses nothing but Node's built-ins, because the file is loaded before an install, where no
 * package resolves.
 */
export class HeadSourceGit implements IHeadSourceGit {
  readonly #root: string;

  private constructor({ root }: HeadSourceGitOptions) {
    this.#root = root;
  }

  public static at(options: HeadSourceGitOptions): HeadSourceGit {
    return new HeadSourceGit(options);
  }

  public extract({ commit, into, paths }: HeadExtractionRequest): HeadExtractionAnswer {
    const archive = spawnSync('git', ['archive', '--format=tar', commit, '--', ...paths], {
      cwd: this.#root,
      maxBuffer: ArchiveByteCeiling,
    });
    const archiveFailure = failureOf(archive);
    if (archiveFailure !== null) {
      return { kind: 'unavailable', reason: `git archive failed: ${archiveFailure}` };
    }
    const unpackFailure = failureOf(
      spawnSync('tar', ['-x', '-f', '-', '-C', into], { input: archive.stdout }),
    );
    return unpackFailure === null
      ? { kind: 'extracted' }
      : { kind: 'unavailable', reason: `tar failed: ${unpackFailure}` };
  }

  public headCommit(): HeadCommitAnswer {
    const head = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: this.#root });
    const failure = failureOf(head);
    return failure === null
      ? { commit: head.stdout.toString().trim(), kind: 'commit' }
      : { kind: 'unavailable', reason: `git rev-parse HEAD failed: ${failure}` };
  }
}
