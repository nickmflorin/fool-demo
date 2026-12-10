import { field, stringField } from '@tooling/lib/claude-hooks';

import type { TranscriptLine, TranscriptToolUse, TranscriptWrite } from './transcript-types.mts';

import { ToolResultKey, ToolResultMarker } from './constants.mts';
import { contentOf, failedToolUseIdsIn } from './util.mts';

const WriteTools: ReadonlySet<string> = new Set(['Edit', 'MultiEdit', 'Write']);

export class TranscriptWrites {
  readonly #lines: readonly TranscriptLine[];
  readonly #toolUses: readonly TranscriptToolUse[];

  public constructor(lines: readonly TranscriptLine[], toolUses: readonly TranscriptToolUse[]) {
    this.#lines = lines;
    this.#toolUses = toolUses;
  }

  public get all(): readonly TranscriptWrite[] {
    const originals = this.#originalFiles();
    const denied = failedToolUseIdsIn(this.#lines);
    const resulted = this.#resultedToolUses();
    return this.#toolUses.flatMap(use => {
      const path =
        WriteTools.has(use.name) && resulted.has(use.id)
          ? stringField(use.input, 'file_path')
          : undefined;
      return path === undefined
        ? []
        : [
            {
              before: originals.get(use.id) ?? null,
              input: use.input,
              isDenied: denied.has(use.id),
              line: use.line,
              ...this.#originOf(use.line),
              path,
              resultTimestamp: resulted.get(use.id) ?? null,
              tool: use.name,
            },
          ];
    });
  }

  #originalFiles(): Map<string, string> {
    return new Map(
      this.#lines.flatMap(entry => {
        if (!entry.text.includes('"originalFile"')) {
          return [];
        }
        const value = entry.value.value;
        const original = stringField(field(value, ToolResultKey), 'originalFile');
        return original === undefined
          ? []
          : contentOf(value).flatMap(block => {
              const id = stringField(block, 'tool_use_id');
              return stringField(block, 'type') === 'tool_result' && id !== undefined
                ? [[id, original] as const]
                : [];
            });
      }),
    );
  }

  #originOf(line: number): Pick<TranscriptWrite, 'model' | 'timestamp'> {
    const entry = this.#lines.at(line);
    if (entry === undefined) {
      throw new Error(`The transcript has no line ${String(line)} for a write's tool use`);
    }
    return {
      model: stringField(field(entry.value.value, 'message'), 'model') ?? null,
      timestamp: stringField(entry.value.value, 'timestamp') ?? null,
    };
  }

  #resultedToolUses(): Map<string, null | string> {
    return new Map(
      this.#lines.flatMap(entry => {
        if (!entry.text.includes(ToolResultMarker)) {
          return [];
        }
        const timestamp = stringField(entry.value.value, 'timestamp') ?? null;
        return contentOf(entry.value.value).flatMap(block => {
          const id = stringField(block, 'tool_use_id');
          return stringField(block, 'type') === 'tool_result' && id !== undefined
            ? [[id, timestamp] as const]
            : [];
        });
      }),
    );
  }
}
