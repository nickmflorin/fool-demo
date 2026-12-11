import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

import { z } from 'zod';

import type { CiState, Outcome, Override, Pace, RunRecord } from './types.mts';

export const StateFileName = 'ci-state.json';

const EmptyState: CiState = { overrides: {}, pace: 'instant', runs: {} };

const StateSchema = z.object({
  overrides: z.record(
    z.string(),
    z.object({ outcome: z.enum(['fail', 'pass']), reason: z.string().nullable(), setAt: z.string() }),
  ),
  pace: z.union([z.literal('instant'), z.number().positive()]),
  runs: z.record(
    z.string(),
    z.object({
      attempt: z.number().int(),
      description: z.string(),
      endedAt: z.string().nullable(),
      headSha: z.string(),
      pullRequest: z.number().int(),
      startedAt: z.string(),
      state: z.enum(['error', 'failure', 'pending', 'success']),
    }),
  ),
});

export class CiStateFile {
  private readonly path: string;

  private constructor(path: string) {
    this.path = path;
  }

  public static at(path: string): CiStateFile {
    return new CiStateFile(path);
  }

  public read(): CiState {
    if (!existsSync(this.path)) {
      return EmptyState;
    }
    const parsed = StateSchema.safeParse(JSON.parse(readFileSync(this.path, 'utf8')));
    return parsed.success ? parsed.data : EmptyState;
  }

  public setOverride(pullRequest: number, outcome: Outcome, reason: null | string, now: Date): Override {
    const override: Override = { outcome, reason, setAt: now.toISOString() };
    this.update(state => ({ ...state, overrides: { ...state.overrides, [String(pullRequest)]: override } }));
    return override;
  }

  public clearOverride(pullRequest: number): void {
    this.update(state => {
      const { [String(pullRequest)]: _removed, ...overrides } = state.overrides;
      return { ...state, overrides };
    });
  }

  public takeOverride(pullRequest: number): Override | null {
    const override = this.read().overrides[String(pullRequest)] ?? null;
    if (override !== null) {
      this.clearOverride(pullRequest);
    }
    return override;
  }

  public setPace(pace: Pace): void {
    this.update(state => ({ ...state, pace }));
  }

  public recordRun(run: RunRecord): void {
    this.update(state => ({ ...state, runs: { ...state.runs, [String(run.pullRequest)]: run } }));
  }

  public lastRun(pullRequest: number): RunRecord | null {
    return this.read().runs[String(pullRequest)] ?? null;
  }

  private update(change: (state: CiState) => CiState): void {
    const next = change(this.read());
    mkdirSync(dirname(this.path), { recursive: true });
    const temporary = `${this.path}.${process.pid}.tmp`;
    writeFileSync(temporary, `${JSON.stringify(next, null, 2)}\n`);
    renameSync(temporary, this.path);
  }
}
