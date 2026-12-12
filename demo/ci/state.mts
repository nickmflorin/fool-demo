import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { z } from 'zod';

import type { CiState, Outcome, Override, Pace, PlantedFailure, RunRecord } from './types.mts';

export const StateFileName = 'ci-state.json';

/**
 * Returns where the simulated CI keeps its state under a main checkout (the fake's sandbox in
 * simulated mode).
 */
export const ciStatePathOf = (mainCheckoutRoot: string): string =>
  join(mainCheckoutRoot, 'demo', '.ci', StateFileName);

const EmptyState: CiState = { overrides: {}, pace: 'instant', planted: {}, runs: {} };

const StateSchema = z.object({
  overrides: z.record(
    z.string(),
    z.object({
      outcome: z.enum(['fail', 'pass']),
      reason: z.string().nullable(),
      setAt: z.string(),
    }),
  ),
  pace: z.union([z.literal('instant'), z.number().positive()]),
  planted: z
    .record(
      z.string(),
      z.object({
        commit: z.string(),
        defect: z.string(),
        file: z.string(),
        line: z.number().int(),
      }),
    )
    .default({}),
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

  public clearOverride(pullRequest: number): void {
    this.update(state => {
      const { [String(pullRequest)]: _removed, ...overrides } = state.overrides;
      return { ...state, overrides };
    });
  }

  /**
   * Forgets every override, planted failure and run, keeping the pace, so a demo starts with no
   * outcome left over from a rehearsal.
   */
  public clearRuns(): void {
    if (existsSync(this.path)) {
      this.update(state => ({ ...state, overrides: {}, planted: {}, runs: {} }));
    }
  }

  /**
   * The conclusion of the run that ended last, as GitHub names a conclusion, or null where no run
   * has ended.
   */
  public lastConclusion(): null | string {
    const ended = Object.values(this.read().runs)
      .filter(run => run.endedAt !== null && run.state !== 'pending')
      .sort((left, right) => (left.endedAt ?? '').localeCompare(right.endedAt ?? ''));
    const last = ended.at(-1);
    return last === undefined ? null : last.state === 'error' ? 'failure' : last.state;
  }

  public lastRun(pullRequest: number): null | RunRecord {
    return this.read().runs[String(pullRequest)] ?? null;
  }

  public read(): CiState {
    if (!existsSync(this.path)) {
      return EmptyState;
    }
    const parsed = StateSchema.safeParse(JSON.parse(readFileSync(this.path, 'utf8')));
    return parsed.success ? parsed.data : EmptyState;
  }

  public recordPlanted(pullRequest: number, planted: PlantedFailure): void {
    this.update(state => ({
      ...state,
      planted: { ...state.planted, [String(pullRequest)]: planted },
    }));
  }

  public recordRun(run: RunRecord): void {
    this.update(state => ({ ...state, runs: { ...state.runs, [String(run.pullRequest)]: run } }));
  }

  public setOverride(
    pullRequest: number,
    outcome: Outcome,
    reason: null | string,
    now: Date,
  ): Override {
    const override: Override = { outcome, reason, setAt: now.toISOString() };
    this.update(state => ({
      ...state,
      overrides: { ...state.overrides, [String(pullRequest)]: override },
    }));
    return override;
  }

  public setPace(pace: Pace): void {
    this.update(state => ({ ...state, pace }));
  }

  public takeOverride(pullRequest: number): null | Override {
    const override = new Map(Object.entries(this.read().overrides)).get(String(pullRequest));
    if (override === undefined) {
      return null;
    }
    this.clearOverride(pullRequest);
    return override;
  }

  private update(change: (state: CiState) => CiState): void {
    const next = change(this.read());
    mkdirSync(dirname(this.path), { recursive: true });
    const temporary = `${this.path}.${process.pid}.tmp`;
    writeFileSync(temporary, `${JSON.stringify(next, null, 2)}\n`);
    renameSync(temporary, this.path);
  }
}
