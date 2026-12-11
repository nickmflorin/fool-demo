import type { Pace } from './types.mts';

const DefaultWeight = 1;

const StepWeights: Readonly<Record<string, number>> = {
  CSpell: 1,
  ESLint: 2,
  Prettier: 1,
  Tests: 3,
  Typecheck: 2,
};

export const parsePace = (text: string): Pace | null => {
  if (text === 'instant' || text === '0') {
    return 'instant';
  }
  const seconds = Number(text.replace(/s$/, ''));
  return Number.isFinite(seconds) && seconds > 0 ? seconds : null;
};

export const paceLabel = (pace: Pace): string => (pace === 'instant' ? 'instant' : `${pace}s`);

export const weightOf = (step: string): number => StepWeights[step] ?? DefaultWeight;

export class PaceSchedule {
  private readonly startedAt: number;
  private readonly totalMs: number;
  private readonly cumulative: readonly number[];

  private constructor(startedAt: number, totalMs: number, cumulative: readonly number[]) {
    this.startedAt = startedAt;
    this.totalMs = totalMs;
    this.cumulative = cumulative;
  }

  public static of(pace: Pace, steps: readonly string[], startedAt: number): PaceSchedule {
    const weights = steps.map(weightOf);
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    let running = 0;
    const cumulative = weights.map(weight => {
      running += weight;
      return total === 0 ? 1 : running / total;
    });
    return new PaceSchedule(startedAt, pace === 'instant' ? 0 : pace * 1000, cumulative);
  }

  public endOf(index: number): number {
    return this.startedAt + this.totalMs * (this.cumulative[index] ?? 1);
  }

  public holdFor(index: number, now: number): number {
    return Math.max(0, this.endOf(index) - now);
  }
}
