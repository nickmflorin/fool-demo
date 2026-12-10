import fs from 'node:fs';
import path from 'node:path';

import { z } from 'zod';

import type { TranscriptRules } from './transcript-file.mts';

import { RuleContext, RuleContexts, RuleFile, RuleFiles } from './rules-report.mts';
import {
  reportRulesUsageFailure,
  TranscriptFile,
  TranscriptRulesSchema,
} from './transcript-file.mts';

const SubagentTranscriptPattern = /^agent-.*\.jsonl$/u;
const TranscriptExtension = /\.jsonl$/u;
const SubagentIdPrefix = /^agent-/u;
const PathSeparator = /[/\\]/u;
const CacheVersion = 'v4';

const RulesCacheSchema = z.object({
  transcripts: z.record(z.string(), TranscriptRulesSchema),
  version: z.literal(CacheVersion),
});

const SubagentMetaSchema = z.object({
  agentType: z.unknown(),
  description: z.unknown(),
});

/**
 * Defines the number of rule files a context loaded and the number it read, each with an estimated
 * token size.
 */
export interface RulesUsageFigures {
  readonly loadedFiles: number;
  readonly loadedTokens: number;
  readonly readFiles: number;
  readonly readTokens: number;
}

/**
 * Defines the rule file figures of a session: those of its own context, the number of its
 * subagents, and two totals across every context.
 *
 * The distinct total counts a file once however many contexts touched it, and counts it as loaded
 * where any context loaded it. The summed total counts a file once for each context that touched
 * it.
 */
export interface RulesUsageTotals {
  readonly distinct: RulesUsageFigures;
  readonly primary: RulesUsageFigures;
  readonly subagents: number;
  readonly summed: RulesUsageFigures;
}

export interface RulesUsageOptions {
  readonly sessionId: string;
  readonly temporaryDirectory: string;
  readonly transcriptPath: string;
}

interface TranscriptReading {
  readonly previous: null | TranscriptRules;
  readonly rules: TranscriptRules;
  readonly transcript: string;
}

/**
 * Measures the rule files a session loaded or read from its transcript and those of its subagents,
 * and writes a report of them.
 */
export class RulesUsage {
  public readonly reportPath: string;
  private readonly cachePath: string;
  private readonly sessionId: string;
  private readonly transcriptPath: string;

  private get subagentDirectory(): string {
    return path.join(this.transcriptPath.replace(TranscriptExtension, ''), 'subagents');
  }

  constructor({ sessionId, temporaryDirectory, transcriptPath }: RulesUsageOptions) {
    this.sessionId = sessionId;
    this.transcriptPath = transcriptPath;
    this.reportPath = path.join(temporaryDirectory, `claude-rules-${sessionId}.md`);
    this.cachePath = path.join(temporaryDirectory, `claude-statusline-rules-${sessionId}.json`);
  }

  private static labelOf(metaPath: string): string {
    if (!fs.existsSync(metaPath)) {
      return '';
    }
    let contents: unknown;
    try {
      contents = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
    } catch (error) {
      reportRulesUsageFailure(`The subagent metadata ${metaPath} could not be read`, error);
      return '';
    }
    const meta = SubagentMetaSchema.safeParse(contents);
    if (!meta.success) {
      return '';
    }
    return [meta.data.agentType, meta.data.description]
      .flatMap(part => {
        if (part === null || part === undefined) {
          return [];
        }
        return [typeof part === 'string' ? part : JSON.stringify(part)];
      })
      .join(': ');
  }

  private static readingOf(
    transcript: string,
    cached: null | ReadonlyMap<string, TranscriptRules>,
  ): TranscriptReading {
    const previous = cached?.get(transcript) ?? null;
    return { previous, rules: new TranscriptFile(transcript).rulesAfter(previous), transcript };
  }

  private static ruleFilesOf(rules: TranscriptRules): RuleFiles {
    const loadedPaths = new Set(rules.loaded.map(rule => rule.path));
    return new RuleFiles([
      ...rules.loaded.map(rule => new RuleFile({ ...rule, kind: 'loaded' })),
      ...rules.reads.flatMap(rule =>
        loadedPaths.has(rule.path) ? [] : [new RuleFile({ ...rule, kind: 'read' })],
      ),
    ]);
  }

  private static subagentLabelOf(transcript: string): string {
    const label = RulesUsage.labelOf(transcript.replace(TranscriptExtension, '.meta.json'));
    const id = path.basename(transcript, '.jsonl').replace(SubagentIdPrefix, '');
    return `${label === '' ? 'subagent' : label} (${id})`;
  }

  private static writeAtomically(file: string, contents: string): boolean {
    const temporary = `${file}.${String(process.pid)}.tmp`;
    try {
      fs.writeFileSync(temporary, contents);
      fs.renameSync(temporary, file);
    } catch (error) {
      reportRulesUsageFailure(`The rule usage file ${file} could not be written`, error);
      return false;
    }
    return true;
  }

  public load(): null | RulesUsageTotals {
    try {
      return this.computeTotals();
    } catch (error) {
      reportRulesUsageFailure(`The rule usage of ${this.transcriptPath} could not be read`, error);
      return null;
    }
  }

  private computeTotals(): null | RulesUsageTotals {
    if (
      this.transcriptPath === '' ||
      this.sessionId === '' ||
      PathSeparator.test(this.sessionId) ||
      new TranscriptFile(this.transcriptPath).isMissingOrEmpty()
    ) {
      return null;
    }
    const cached = this.readCache();
    const primary = RulesUsage.readingOf(this.transcriptPath, cached);
    const subagents = this.subagentTranscripts().map(transcript =>
      RulesUsage.readingOf(transcript, cached),
    );
    const readings = [primary, ...subagents];
    const isChanged =
      cached?.size !== readings.length ||
      readings.some(reading => reading.rules !== reading.previous);
    const contexts = new RuleContexts({
      primary: new RuleContext({ files: RulesUsage.ruleFilesOf(primary.rules), label: null }),
      subagents: subagents.map(
        reading =>
          new RuleContext({
            files: RulesUsage.ruleFilesOf(reading.rules),
            label: RulesUsage.subagentLabelOf(reading.transcript),
          }),
      ),
    });
    if (isChanged || !fs.existsSync(this.reportPath)) {
      const isReportWritten = RulesUsage.writeAtomically(
        this.reportPath,
        contexts.reportMarkdown(),
      );
      if (isReportWritten && isChanged) {
        RulesUsage.writeAtomically(
          this.cachePath,
          `${JSON.stringify({
            transcripts: Object.fromEntries(
              readings.map(reading => [reading.transcript, reading.rules]),
            ),
            version: CacheVersion,
          })}\n`,
        );
      }
    }
    return contexts.totals();
  }

  private readCache(): null | ReadonlyMap<string, TranscriptRules> {
    if (!fs.existsSync(this.cachePath)) {
      return null;
    }
    let contents: unknown;
    try {
      contents = JSON.parse(fs.readFileSync(this.cachePath, 'utf8'));
    } catch (error) {
      reportRulesUsageFailure(`The rule usage cache ${this.cachePath} could not be read`, error);
      return null;
    }
    const cache = RulesCacheSchema.safeParse(contents);
    return cache.success ? new Map(Object.entries(cache.data.transcripts)) : null;
  }

  private subagentTranscripts(): readonly string[] {
    if (!fs.existsSync(this.subagentDirectory)) {
      return [];
    }
    return fs
      .readdirSync(this.subagentDirectory)
      .flatMap(entry =>
        SubagentTranscriptPattern.test(entry) ? [path.join(this.subagentDirectory, entry)] : [],
      )
      .toSorted();
  }
}
