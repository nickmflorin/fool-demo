import { resolve } from 'node:path';

import type { ArgumentsError } from '@larder/node-lib/cli';
import { Command, exitStatusOf } from '@larder/node-lib/cli';
import { stdout } from '@larder/node-lib/output/stdout';
import type { Result } from '@tooling/lib/errors';
import type { IReviewProcedureLog } from '@tooling/monorepo/model';
import { ReviewCorpusCoverage } from '@tooling/monorepo/model';

import { pullRequestOptionOf } from '../../../pr-submitting-review/command-options.mts';
import {
  corporaOf,
  CorpusCoverageCommandName,
  CorpusKindList,
  NoCorpus,
} from '../../corpus-option.mts';
import { collectedReaderOptions } from '../../reader-option.mts';

type CoverageRequest = Parameters<typeof ReviewCorpusCoverage.read>[0];

/**
 * Defines the arguments the coverage command is run with.
 */
export interface CorpusCoverageArguments extends Pick<
  CoverageRequest,
  'corpora' | 'directory' | 'readers'
> {
  readonly pullRequest: number;
}

/**
 * Defines what the coverage command reads beyond its arguments.
 */
export interface CorpusCoverageEnvironment {
  /**
   * The root of the checkout each reader's rule-library files are required in.
   */
  readonly checkoutRoot: CoverageRequest['checkoutRoot'];
  /**
   * The review procedure log of a session, which names the sessions whose transcripts are read and
   * records the coverage.
   */
  readonly logOf: (
    sessionId: string,
  ) => Pick<IReviewProcedureLog, 'readerSessionIds' | 'recordCorpusCovered'>;
  /**
   * The directory Claude Code files session transcripts under.
   */
  readonly projectsDirectory: CoverageRequest['projectsDirectory'];
  /**
   * The id of the session running the command, undefined where the environment carries none.
   */
  readonly sessionId: string | undefined;
  /**
   * The directory the command was run from, which a relative `<directory>` resolves against.
   */
  readonly workingDirectory: string;
}

/**
 * Defines the exit statuses the coverage command returns outside an argument error.
 */
export const CorpusCoverageExitStatus = Object.freeze({
  Failed: 1,
  Succeeded: 0,
} as const);

export type CorpusCoverageExitStatus =
  (typeof CorpusCoverageExitStatus)[keyof typeof CorpusCoverageExitStatus];

const CorpusCoverageCommand = Command.named(CorpusCoverageCommandName)
  .argument('<directory>', 'the directory the review wrote its chunk files and plans to')
  .requiredOption('--pull <number>', 'the pull request under review', pullRequestOptionOf)
  .requiredOption(
    '--corpus <list>',
    `the corpora written as chunk files, comma-separated (${CorpusKindList}), or ${NoCorpus}`,
    corporaOf,
  )
  .requiredOption(
    '--reader <name=agentId>',
    'a reader name and the agent that read under it; repeatable',
    collectedReaderOptions,
  );

/**
 * Parses the coverage command's arguments, returning commander's error in place of throwing, a help
 * request included.
 */
export const parseCorpusCoverageArguments = (
  argv: readonly string[],
): Result<CorpusCoverageArguments, ArgumentsError> => {
  const { data, error } = CorpusCoverageCommand.parseArguments(argv);
  if (error !== undefined) {
    return { error };
  }
  return {
    data: {
      corpora: data.options.corpus,
      directory: data.positionals[0],
      pullRequest: data.options.pull,
      readers: data.options.reader,
    },
  };
};

const failed = (message: string): typeof CorpusCoverageExitStatus.Failed => {
  stdout.error(`${CorpusCoverageCommandName}: ${message}`);
  return CorpusCoverageExitStatus.Failed;
};

/**
 * Runs the coverage command over the transcripts of every session the review procedure log names:
 * checks that each reader was launched for the pull request under review after its plan was
 * written, read every chunk file its plan assigns it whole and did not compact, records the
 * coverage in the session's review procedure log only where it is complete, and prints the report.
 *
 * @param {readonly string[]} argv The arguments after the script path.
 * @param {CorpusCoverageEnvironment} environment
 *   The session, the transcripts' directory, the log, the working directory and the checkout root
 *   the run reads.
 *
 * @returns {CorpusCoverageExitStatus | ReturnType<typeof exitStatusOf>}
 *   The exit status: success only where the coverage is complete and recorded.
 */
export const runCorpusCoverageCommand = (
  argv: readonly string[],
  {
    checkoutRoot,
    logOf,
    projectsDirectory,
    sessionId,
    workingDirectory,
  }: CorpusCoverageEnvironment,
): CorpusCoverageExitStatus | ReturnType<typeof exitStatusOf> => {
  const parsed = parseCorpusCoverageArguments(argv);
  if (parsed.error !== undefined) {
    return exitStatusOf(parsed.error, {
      error: text => stdout.error(text),
      out: text => stdout.write(text),
    });
  }
  if (sessionId === undefined || sessionId === '') {
    return failed(
      'CLAUDE_CODE_SESSION_ID is unset, so no coverage could be recorded and none was checked.',
    );
  }
  const log = logOf(sessionId);
  const coverage = ReviewCorpusCoverage.read({
    checkoutRoot,
    corpora: parsed.data.corpora,
    directory: resolve(workingDirectory, parsed.data.directory),
    projectsDirectory,
    pullRequest: parsed.data.pullRequest,
    readers: parsed.data.readers,
    sessionIds: log.readerSessionIds,
  });
  if (coverage.error !== undefined) {
    return failed(coverage.error.message);
  }
  if (!coverage.data.isCovered) {
    stdout.write(coverage.data.report);
    return CorpusCoverageExitStatus.Failed;
  }
  log.recordCorpusCovered({ pullRequest: parsed.data.pullRequest });
  stdout.write(coverage.data.report);
  return CorpusCoverageExitStatus.Succeeded;
};
