import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname } from 'node:path';

import type { FakeEvent, FakeState } from './types.mts';

import { FakeOwner, FakeRepositoryName, Presenter, Teammate } from '../paths.mts';

const LockStaleMs = 10_000;

const LockWaitMs = 15_000;

const sleepSync = (milliseconds: number): void => {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, milliseconds);
};

/**
 * Returns the state of a repository with nothing in it but its two accounts.
 */
export const emptyState = (): FakeState => ({
  collaborators: [Presenter, Teammate],
  comments: [],
  events: [],
  issues: [],
  labels: [],
  milestones: [],
  nextId: 1000,
  nextNumber: 1,
  repository: { defaultBranch: 'main', id: 1, name: FakeRepositoryName, owner: FakeOwner },
  reviewComments: [],
  reviews: [],
  settings: { requiredApprovals: 0, requiredChecks: ['ci-success'] },
  statuses: [],
  threads: [],
  users: [
    { id: 101, login: Presenter, name: 'The Presenter', type: 'User' },
    { id: 102, login: Teammate, name: 'The Teammate', type: 'User' },
  ],
  version: 1,
});

/**
 * The fake's state file: read whole, changed under a lock that every process shares (the `gh`
 * stand-in, the scenario, the CI simulator), and written atomically.
 */
export class FakeStore {
  public get exists(): boolean {
    return existsSync(this.#path);
  }

  public get path(): string {
    return this.#path;
  }

  readonly #path: string;

  private constructor(path: string) {
    this.#path = path;
  }

  public static at(path: string): FakeStore {
    return new FakeStore(path);
  }

  /**
   * Runs a change against the current state under the lock and writes the result, returning what
   * the change returned. A change that throws writes nothing.
   */
  public mutate<Output>(change: (state: FakeState) => Output): Output {
    const lock = `${this.#path}.lock`;
    this.#acquire(lock);
    try {
      const state = this.read();
      const output = change(state);
      this.write(state);
      return output;
    } finally {
      rmSync(lock, { force: true, recursive: true });
    }
  }

  public read(): FakeState {
    if (!existsSync(this.#path)) {
      throw new Error(`The fake GitHub has no store at ${this.#path}. Run "github fake up" first.`);
    }
    return JSON.parse(readFileSync(this.#path, 'utf8')) as FakeState;
  }

  public write(state: FakeState): void {
    mkdirSync(dirname(this.#path), { recursive: true });
    const temporary = `${this.#path}.${process.pid}.tmp`;
    writeFileSync(temporary, `${JSON.stringify(state, null, 2)}\n`);
    renameSync(temporary, this.#path);
  }

  #acquire(lock: string): void {
    const deadline = Date.now() + LockWaitMs;
    for (;;) {
      try {
        mkdirSync(lock);
        return;
      } catch {
        try {
          if (Date.now() - statSync(lock).mtimeMs > LockStaleMs) {
            rmSync(lock, { force: true, recursive: true });
            continue;
          }
        } catch {
          continue;
        }
        if (Date.now() > deadline) {
          throw new Error(`The fake GitHub store is locked: ${lock}`);
        }
        sleepSync(10);
      }
    }
  }
}

export const nextIdOf = (state: FakeState): number => {
  state.nextId += 1;
  return state.nextId;
};

export const recordEvent = (
  state: FakeState,
  actor: string,
  kind: string,
  detail: Readonly<Record<string, unknown>>,
): void => {
  const event: FakeEvent = {
    actor,
    at: new Date().toISOString(),
    detail,
    kind,
    seq: (state.events.at(-1)?.seq ?? 0) + 1,
  };
  state.events.push(event);
};
