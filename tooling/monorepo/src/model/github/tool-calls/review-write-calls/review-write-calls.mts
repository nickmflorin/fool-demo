import { field, stringField } from '@tooling/lib/claude-hooks';
import type { ShellRun } from '@tooling/lib/shell';
import { ShellCommand } from '@tooling/lib/shell';

import type { LedgerKey } from '../../reviews/ledger/types/key.mts';
import type { GitHubRepository } from '../../types.mts';
import type { ReviewWriteCallData } from '../review-write-call.mts';
import type { BashCall } from './types.mts';

import { BashTool } from '../constants.mts';
import { GitHubApiRequest } from '../request.mts';
import { ReviewWriteCall } from '../review-write-call.mts';

import { ApiRequestReader } from './gh-api.mts';
import { GhRunReader } from './gh.mts';
import { isReviewWriteTool, ReviewWriteToolReaders } from './mcp.mts';

/**
 * Collects the review writes that one tool call makes.
 */
export class ReviewWriteCalls {
  readonly #members: readonly ReviewWriteCall[];

  private constructor(members: readonly ReviewWriteCall[]) {
    this.#members = members;
  }

  public get isEmpty(): boolean {
    return this.#members.length === 0;
  }

  public get members(): readonly ReviewWriteCall[] {
    return this.#members;
  }

  static #commandDataOf({ command, cwd }: BashCall): ReviewWriteCallData[] {
    return ShellCommand.parse(command)
      .runs({ cwd })
      .flatMap(run => ReviewWriteCalls.#runDataOf(run, command));
  }

  static #dataOf(payload: unknown): ReviewWriteCallData[] {
    const toolName = stringField(payload, 'tool_name') ?? '';
    const toolInput = field(payload, 'tool_input');
    if (isReviewWriteTool(toolName)) {
      return ReviewWriteToolReaders[toolName](toolInput);
    }
    return toolName === BashTool
      ? ReviewWriteCalls.#commandDataOf({
          command: stringField(toolInput, 'command') ?? '',
          cwd: stringField(payload, 'cwd') ?? process.cwd(),
        })
      : [];
  }

  static #runDataOf(run: ShellRun, command: string): ReviewWriteCallData[] {
    const { calls } = GhRunReader.of(run);
    if (calls.length > 0) {
      return calls;
    }
    const request = GitHubApiRequest.of(run, { command });
    return request === null ? [] : ApiRequestReader.of(request).calls;
  }

  /**
   * Reads the review writes that the tool call a hook payload carries makes.
   *
   * One Bash command line can run several commands, so a single tool call can make more than one
   * write.
   */
  public static in(payload: unknown): ReviewWriteCalls {
    return new ReviewWriteCalls(
      ReviewWriteCalls.#dataOf(payload).map(data => ReviewWriteCall.of(data)),
    );
  }

  /**
   * Lists the ledger key of each write located in the given repository, leaving out a write that
   * names no ledger.
   */
  public ledgerKeysIn(repository: GitHubRepository): LedgerKey[] {
    return this.#members.flatMap(call => call.locatedIn(repository).ledgerKey ?? []);
  }
}
