import fs from 'node:fs';

import { z } from 'zod';
import { stdout } from '@larder/node-lib/output/stdout';

const RuleFilePattern = /\/\.rule-library\/|\/\.claude\/rules\//u;
const ChunkSize = 65_536;
const Newline = 0x0a;

const InstructionsAttachmentSchema = z.object({
  files: z.array(z.object({ content: z.unknown(), path: z.string() })),
  type: z.literal('instructions'),
});

const NestedMemoryAttachmentSchema = z.object({
  content: z.unknown(),
  path: z.string(),
  type: z.literal('nested_memory'),
});

const AttachmentRecordSchema = z.object({
  attachment: z.discriminatedUnion('type', [
    InstructionsAttachmentSchema,
    NestedMemoryAttachmentSchema,
  ]),
  type: z.literal('attachment'),
});

const AssistantRecordSchema = z.object({
  message: z.object({ content: z.array(z.unknown()) }),
  type: z.literal('assistant'),
});

const TranscriptRecordSchema = z.discriminatedUnion('type', [
  AttachmentRecordSchema,
  AssistantRecordSchema,
]);

const NestedContentSchema = z.object({ content: z.unknown() });

const ReadToolUseSchema = z.object({
  input: z.object({ file_path: z.string() }),
  name: z.literal('Read'),
  type: z.literal('tool_use'),
});

const TranscriptRuleSchema = z.object({
  characters: z.number().int().nonnegative(),
  path: z.string(),
});

/**
 * Defines the rule files found in a transcript up to a byte offset, as the usage cache stores them.
 */
export const TranscriptRulesSchema = z.object({
  loaded: z.array(TranscriptRuleSchema),
  offset: z.number().int().nonnegative(),
  reads: z.array(TranscriptRuleSchema),
});

export type TranscriptRules = Readonly<z.infer<typeof TranscriptRulesSchema>>;

type TranscriptRule = Readonly<z.infer<typeof TranscriptRuleSchema>>;

type TranscriptRecord = z.infer<typeof TranscriptRecordSchema>;

interface RecordRules {
  readonly loaded: readonly TranscriptRule[];
  readonly reads: readonly TranscriptRule[];
}

interface TranscriptLine {
  readonly end: number;
  readonly text: string;
}

export const reportRulesUsageFailure = (message: string, error: unknown): void => {
  stdout.warn(message, { cause: error });
};

const addRule = (rules: Map<string, TranscriptRule>, rule: TranscriptRule): void => {
  if (RuleFilePattern.test(rule.path) && !rules.has(rule.path)) {
    rules.set(rule.path, rule);
  }
};

/**
 * Reads the rule files a session's transcript records as loaded into the session or read by it.
 *
 * Claude Code appends to the transcript on every message and may still be writing its final line,
 * so a final line with no trailing newline is left unconsumed.
 */
export class TranscriptFile {
  private readonly file: string;

  constructor(file: string) {
    this.file = file;
  }

  private static attachmentRulesOf(
    attachment: z.infer<typeof AttachmentRecordSchema>['attachment'],
  ): readonly TranscriptRule[] {
    switch (attachment.type) {
      case 'instructions':
        return attachment.files.map(file => ({
          characters: TranscriptFile.characterCountOf(file.content),
          path: file.path,
        }));
      case 'nested_memory':
        return [
          {
            characters: TranscriptFile.characterCountOf(
              TranscriptFile.nestedContentOf(attachment.content),
            ),
            path: attachment.path,
          },
        ];
    }
  }

  private static characterCountOf(content: unknown): number {
    const text = typeof content === 'string' ? content : JSON.stringify(content ?? null);
    return [...text].length;
  }

  private static nestedContentOf(content: unknown): unknown {
    const nested = NestedContentSchema.safeParse(content);
    if (
      nested.success &&
      nested.data.content !== null &&
      nested.data.content !== undefined &&
      nested.data.content !== false
    ) {
      return nested.data.content;
    }
    return content;
  }

  private static recordRulesOf(record: TranscriptRecord): RecordRules {
    switch (record.type) {
      case 'assistant':
        return {
          loaded: [],
          reads: record.message.content.flatMap(block => {
            const toolUse = ReadToolUseSchema.safeParse(block);
            return toolUse.success
              ? [
                  {
                    characters: TranscriptFile.sizeOf(toolUse.data.input.file_path),
                    path: toolUse.data.input.file_path,
                  },
                ]
              : [];
          }),
        };
      case 'attachment':
        return { loaded: TranscriptFile.attachmentRulesOf(record.attachment), reads: [] };
    }
  }

  private static sizeOf(file: string): number {
    return fs.statSync(file, { throwIfNoEntry: false })?.size ?? 0;
  }

  public isMissingOrEmpty(): boolean {
    return TranscriptFile.sizeOf(this.file) === 0;
  }

  public rulesAfter(previous: null | TranscriptRules): TranscriptRules {
    const size = TranscriptFile.sizeOf(this.file);
    const start = previous !== null && previous.offset <= size ? previous : null;
    if (start !== null && start.offset === size) {
      return start;
    }
    const loaded = new Map<string, TranscriptRule>(start?.loaded.map(rule => [rule.path, rule]));
    const reads = new Map<string, TranscriptRule>(start?.reads.map(rule => [rule.path, rule]));
    let offset = start?.offset ?? 0;
    for (const line of this.linesFrom(offset)) {
      offset = line.end;
      const record = this.recordOf(line.text);
      if (record !== null) {
        const rules = TranscriptFile.recordRulesOf(record);
        for (const rule of rules.loaded) {
          addRule(loaded, rule);
        }
        for (const rule of rules.reads) {
          addRule(reads, rule);
        }
      }
    }
    if (start !== null && start.offset === offset) {
      return start;
    }
    return { loaded: [...loaded.values()], offset, reads: [...reads.values()] };
  }

  private *linesFrom(offset: number): Generator<TranscriptLine> {
    const descriptor = fs.openSync(this.file, 'r');
    try {
      const chunk = Buffer.alloc(ChunkSize);
      let pending = Buffer.alloc(0);
      let pendingStart = offset;
      let position = offset;
      let bytesRead = fs.readSync(descriptor, chunk, 0, ChunkSize, position);
      while (bytesRead > 0) {
        position += bytesRead;
        pending = Buffer.concat([pending, chunk.subarray(0, bytesRead)]);
        let start = 0;
        let newline = pending.indexOf(Newline, start);
        while (newline !== -1) {
          yield {
            end: pendingStart + newline + 1,
            text: pending.toString('utf8', start, newline),
          };
          start = newline + 1;
          newline = pending.indexOf(Newline, start);
        }
        pending = pending.subarray(start);
        pendingStart += start;
        bytesRead = fs.readSync(descriptor, chunk, 0, ChunkSize, position);
      }
    } finally {
      fs.closeSync(descriptor);
    }
  }

  private recordOf(line: string): null | TranscriptRecord {
    if (line.trim() === '') {
      return null;
    }
    let record: unknown;
    try {
      record = JSON.parse(line);
    } catch (error) {
      reportRulesUsageFailure(`A line of the transcript ${this.file} is not JSON`, error);
      return null;
    }
    const parsed = TranscriptRecordSchema.safeParse(record);
    return parsed.success ? parsed.data : null;
  }
}
