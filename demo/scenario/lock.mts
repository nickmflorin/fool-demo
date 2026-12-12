import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { z } from 'zod';

export const LockFilePath = 'demo/scenario.lock.json';

const LockItemSchema = z.object({
  branch: z.string().optional(),
  kind: z.enum(['issue', 'pullRequest']),
  number: z.number(),
});

const LockSchema = z.object({
  base: z.string(),
  /**
   * Set while a seed is still creating the scenario, and dropped once it has finished. A lock
   * written before this field existed lacks it and reads as complete.
   */
  incomplete: z.literal(true).optional(),
  items: z.record(LockItemSchema),
  preserved: z.object({
    branches: z.array(z.string()),
    issues: z.array(z.number()),
    pullRequests: z.array(z.number()),
  }),
  repository: z.string(),
  seededAt: z.string(),
  skipped: z.array(z.string()),
  version: z.literal(1),
});

export type LockItem = z.infer<typeof LockItemSchema>;

export type LockData = z.infer<typeof LockSchema>;

export const issueLockKey = (key: string): string => `issue:${key}`;

export const pullRequestLockKey = (key: string): string => `pullRequest:${key}`;

export const lockItemOf = (data: LockData, key: string): LockItem | undefined =>
  Object.hasOwn(data.items, key) ? data.items[key] : undefined;

/**
 * Holds the record a seed keeps of what it created and of what was already open before it ran, at
 * `demo/` in the main checkout.
 */
export class ScenarioLock {
  public get exists(): boolean {
    return existsSync(this.#path);
  }

  /**
   * Whether a seed finished: the lock exists and carries no `incomplete` marker. A lock that does
   * not parse still counts, since only a seed writes one.
   */
  public get isComplete(): boolean {
    return this.exists && this.read()?.incomplete !== true;
  }

  readonly #path: string;

  private constructor(path: string) {
    this.#path = path;
  }

  public static at(mainCheckoutRoot: string): ScenarioLock {
    return new ScenarioLock(join(mainCheckoutRoot, LockFilePath));
  }

  public read(): LockData | null {
    if (!this.exists) {
      return null;
    }
    const parsed = LockSchema.safeParse(JSON.parse(readFileSync(this.#path, 'utf8')));
    return parsed.success ? parsed.data : null;
  }

  public remove(): void {
    rmSync(this.#path, { force: true });
  }

  public write(data: LockData): void {
    mkdirSync(dirname(this.#path), { recursive: true });
    writeFileSync(this.#path, `${JSON.stringify(data, null, 2)}\n`);
  }
}
