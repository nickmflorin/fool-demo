import { field, stringField } from '@tooling/lib/claude-hooks';

import type {
  TranscriptLine,
  TranscriptRuleRead,
  TranscriptToolCallsSource,
  TranscriptToolUse,
} from './transcript-types.mts';

import { Lazy } from '../base/index.mts';
import { RuleStem } from '../rules/library-rule/index.mts';

import {
  ContentBlockType,
  MovedRuleLibraryInfix,
  RuleLibraryInfix,
  ToolResultKey,
  ToolResultMarker,
  TranscriptRecordType,
  TranscriptToolName,
  WorktreeToolName,
} from './constants.mts';
import { contentOf } from './util.mts';

/**
 * Reads the tool calls a transcript's assistant messages made, the rule files among the ones read,
 * and the directory the session works in.
 *
 * The directory follows the `worktreePath` and `restoredCwd` fields of the EnterWorktree and
 * ExitWorktree results, as observed transcripts carry them. A failed call carries neither field,
 * so it changes nothing.
 */
export class TranscriptToolCalls {
  readonly #lines: readonly TranscriptLine[];
  readonly #all = new Lazy((): readonly TranscriptToolUse[] =>
    this.#lines.flatMap((entry, line) => {
      if (!entry.text.includes('"tool_use"')) {
        return [];
      }
      const value = entry.value.value;
      if (stringField(value, 'type') !== TranscriptRecordType.Assistant) {
        return [];
      }
      return contentOf(value).flatMap(block =>
        stringField(block, 'type') === ContentBlockType.ToolUse
          ? [
              {
                id: stringField(block, 'id') ?? '',
                input: field(block, 'input'),
                line,
                name: stringField(block, 'name') ?? '',
              },
            ]
          : [],
      );
    }),
  );
  readonly #startDirectory: null | string;
  readonly #workingDirectory = new Lazy((): null | string => {
    const worktreeToolById = new Map(
      this.all.flatMap(({ id, name }) =>
        TranscriptToolCalls.#isWorktreeToolName(name) ? [[id, name] as const] : [],
      ),
    );
    return this.#lines.reduce<null | string>((directory, entry) => {
      if (!entry.text.includes(ToolResultMarker)) {
        return directory;
      }
      const value = entry.value.value;
      const toolName = contentOf(value)
        .flatMap(block => {
          const id = stringField(block, 'tool_use_id');
          const name = id === undefined ? undefined : worktreeToolById.get(id);
          return stringField(block, 'type') === ContentBlockType.ToolResult && name !== undefined
            ? [name]
            : [];
        })
        .at(0);
      return toolName === undefined
        ? directory
        : this.#directoryAfter(toolName, field(value, ToolResultKey), directory);
    }, this.#startDirectory);
  });

  private constructor({ lines, startDirectory }: TranscriptToolCallsSource) {
    this.#lines = lines;
    this.#startDirectory = startDirectory;
  }

  public get all(): readonly TranscriptToolUse[] {
    return this.#all.value;
  }

  public get ruleReads(): readonly TranscriptRuleRead[] {
    return this.all.flatMap(use => {
      if (use.name !== TranscriptToolName.Read) {
        return [];
      }
      const path = stringField(use.input, 'file_path');
      if (path === undefined) {
        return [];
      }
      const stem = RuleStem.ofTreePath(path.replace(MovedRuleLibraryInfix, RuleLibraryInfix));
      return stem === null
        ? []
        : [
            {
              isFull:
                field(use.input, 'offset') === undefined && field(use.input, 'limit') === undefined,
              line: use.line,
              stem,
            },
          ];
    });
  }

  public get workingDirectory(): null | string {
    return this.#workingDirectory.value;
  }

  static #isWorktreeToolName(name: string): name is WorktreeToolName {
    return Object.values(WorktreeToolName).includes(name as WorktreeToolName);
  }

  #directoryAfter(
    name: WorktreeToolName,
    result: unknown,
    directory: null | string,
  ): null | string {
    switch (name) {
      case WorktreeToolName.Enter:
        return stringField(result, 'worktreePath') ?? directory;
      case WorktreeToolName.Exit:
        return stringField(result, 'restoredCwd') === undefined ? directory : this.#startDirectory;
    }
  }

  public static of(source: TranscriptToolCallsSource): TranscriptToolCalls {
    return new TranscriptToolCalls(source);
  }

  public directoryAt({ line }: TranscriptToolUse): null | string {
    return stringField(this.#lines.at(line)?.value.value, 'cwd') ?? this.workingDirectory;
  }
}
