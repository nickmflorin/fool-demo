import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { DateTime } from 'luxon';
import { z } from 'zod';
import { messageOf } from '@larder/node-lib/errors';
import { stdout } from '@larder/node-lib/output/stdout';
import type { TranscriptAdvisorUsage } from '@tooling/monorepo/model';

import type { SentinelOptions } from '../../sessions/index.mts';

/**
 * Defines the kinds of line a spend ledger holds, each the value a line carries as its `kind`.
 */
export const SpendLedgerKind = Object.freeze({
  Agent: 'agent',
  Launch: 'launch',
  Noticed: 'noticed',
} as const);

export type SpendLedgerKind = (typeof SpendLedgerKind)[keyof typeof SpendLedgerKind];

const AgentSpendSchema = z.object({
  readTokens: z.number(),
  wallSeconds: z.number(),
});

const AdvisorSpendSchema = z.object({
  calls: z.number(),
  inputTokens: z.number(),
  outputTokens: z.number(),
  seconds: z.number(),
}) satisfies z.ZodType<TranscriptAdvisorUsage>;

const AgentMeasurementsSchema = z.object({
  advisor: AdvisorSpendSchema,
  messagesAfterLaunch: z.number(),
  peakContextTokens: z.number(),
  requests: z.number(),
});

const AgentBreachSchema = z.object({
  agentId: z.string(),
  agentType: z.string(),
  at: z.string(),
  budget: AgentSpendSchema,
  calls: z.number(),
  denials: z.number(),
  kind: z.literal(SpendLedgerKind.Agent),
  measurements: AgentMeasurementsSchema.optional(),
  spend: AgentSpendSchema,
  startingContextTokens: z.number().nullable(),
});

const LaunchSchema = z.object({
  agentType: z.string(),
  at: z.string(),
  kind: z.literal(SpendLedgerKind.Launch),
  toolUseId: z.string(),
});

const NoticedSchema = z.object({
  kind: z.literal(SpendLedgerKind.Noticed),
  line: z.number(),
});

const LedgerLineSchema = z.discriminatedUnion('kind', [
  AgentBreachSchema,
  LaunchSchema,
  NoticedSchema,
]);

export type AgentBreach = z.infer<typeof AgentBreachSchema>;

export type AgentMeasurements = z.infer<typeof AgentMeasurementsSchema>;

export type SpendLaunch = z.infer<typeof LaunchSchema>;

/**
 * Defines an entry a caller appends to the spend ledger: a launch or a breach.
 */
export type SpendLedgerEntry = AgentBreach | SpendLaunch;

type LedgerValue = z.infer<typeof LedgerLineSchema>;

interface LedgerLine {
  readonly line: number;
  readonly value: LedgerValue;
}

/**
 * Defines a breach as read back from a spend ledger.
 */
export interface RecordedBreach {
  readonly breach: AgentBreach;
  readonly line: number;
}

/**
 * Defines the suffix that, after the session id, names a session's spend ledger in the state
 * directory.
 */
export const SpendLedgerSuffix = '-spend-budget';

const noteFailure = (what: string, error: unknown): void => {
  stdout.warn(`The spend-budget hooks could not ${what} its ledger: ${messageOf(error)}`);
};

const isAfter = (at: string, since: DateTime): boolean =>
  DateTime.fromISO(at, { zone: 'utc' }).toMillis() > since.toMillis();

const parsedJsonOrNull = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

const textOrEmpty = (path: string): string => {
  if (!existsSync(path)) {
    return '';
  }
  try {
    return readFileSync(path, 'utf8');
  } catch (error) {
    noteFailure('read', error);
    return '';
  }
};

const lineOf = (text: string, line: number): readonly LedgerLine[] => {
  if (text === '') {
    return [];
  }
  const parsed = LedgerLineSchema.safeParse(parsedJsonOrNull(text));
  return parsed.success ? [{ line, value: parsed.data }] : [];
};

/**
 * Records one session's agent launches and spend breaches, and which breaches the session has been
 * told of.
 */
export class SpendLedger {
  readonly #path: string;
  readonly #stateDir: string;

  private constructor({ sessionId, stateDir }: Pick<SentinelOptions, 'sessionId' | 'stateDir'>) {
    this.#stateDir = stateDir;
    this.#path = join(stateDir, `${sessionId}${SpendLedgerSuffix}`);
  }

  public static at(options: Pick<SentinelOptions, 'sessionId' | 'stateDir'>): SpendLedger {
    return new SpendLedger(options);
  }

  public append(entries: readonly SpendLedgerEntry[]): void {
    this.#write(entries.map(entry => JSON.stringify(entry)));
  }

  public launchPositionSince(since: DateTime, toolUseId: string): null | number {
    const launched = new Set(
      this.#lines().flatMap(({ value }) => {
        switch (value.kind) {
          case SpendLedgerKind.Agent:
          case SpendLedgerKind.Noticed:
            return [];
          case SpendLedgerKind.Launch:
            return isAfter(value.at, since) ? [value.toolUseId] : [];
        }
      }),
    );
    const index = [...launched].indexOf(toolUseId);
    return index === -1 ? null : index + 1;
  }

  public markNoticed(breaches: readonly RecordedBreach[]): void {
    this.#write(
      breaches.map(({ line }) => JSON.stringify({ kind: SpendLedgerKind.Noticed, line })),
    );
  }

  public unnoticedBreaches(): readonly RecordedBreach[] {
    const lines = this.#lines();
    const noticed = new Set(
      lines.flatMap(({ value }) => {
        switch (value.kind) {
          case SpendLedgerKind.Agent:
          case SpendLedgerKind.Launch:
            return [];
          case SpendLedgerKind.Noticed:
            return [value.line];
        }
      }),
    );
    return lines.flatMap(({ line, value }) => {
      switch (value.kind) {
        case SpendLedgerKind.Agent:
          return noticed.has(line) ? [] : [{ breach: value, line }];
        case SpendLedgerKind.Launch:
        case SpendLedgerKind.Noticed:
          return [];
      }
    });
  }

  #lines(): readonly LedgerLine[] {
    return textOrEmpty(this.#path).split('\n').flatMap(lineOf);
  }

  #write(lines: readonly string[]): void {
    if (lines.length === 0) {
      return;
    }
    try {
      mkdirSync(this.#stateDir, { recursive: true });
      appendFileSync(this.#path, `${lines.join('\n')}\n`);
    } catch (error) {
      noteFailure('write', error);
    }
  }
}
