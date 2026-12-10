import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { LedgerName } from '@tooling/monorepo/config/sweeps';

/**
 * Describes one ledger line: a location a sweep left alone, and why.
 */
export interface LedgerEntry {
  readonly line: number;
  /**
   * The repository-relative path of the file.
   */
  readonly path: string;
  readonly reason: string;
}

const LineSeparator = ' | ';
const LocationPattern = /^(.+):(\d+)$/;
const ShardDirectoryPattern = /^shard-\d+$/;

const lineOf = (entry: LedgerEntry): string =>
  `${entry.path}:${entry.line}${LineSeparator}${entry.reason}`;

const entryOf = (text: string): LedgerEntry | null => {
  const separator = text.indexOf(LineSeparator);
  if (separator === -1) {
    return null;
  }
  const location = LocationPattern.exec(text.slice(0, separator));
  if (location === null) {
    return null;
  }
  return {
    line: Number(location[2]),
    path: location[1],
    reason: text.slice(separator + LineSeparator.length),
  };
};

const subdirectoriesOf = (dir: string): string[] =>
  existsSync(dir)
    ? readdirSync(dir, { withFileTypes: true })
        .flatMap(child => (child.isDirectory() ? [child.name] : []))
        .toSorted()
    : [];

/**
 * Owns the ledger file of one directory, and merges into it the ledgers of the shards beneath.
 */
export class SweepLedger {
  public readonly path: string;
  private readonly dir: string;

  public constructor(dir: string) {
    this.dir = dir;
    this.path = join(dir, LedgerName);
  }

  public append(entries: readonly LedgerEntry[]): number {
    const existing = new Set(this.lines());
    const added = [...new Set(entries.map(lineOf))].filter(text => !existing.has(text));
    if (added.length === 0) {
      return 0;
    }
    mkdirSync(this.dir, { recursive: true });
    writeFileSync(this.path, [...this.lines(), ...added].map(text => `${text}\n`).join(''));
    return added.length;
  }

  public create(): void {
    if (!existsSync(this.path)) {
      mkdirSync(this.dir, { recursive: true });
      writeFileSync(this.path, '');
    }
  }

  public merge(): number {
    return this.append(
      subdirectoriesOf(this.dir).flatMap(area =>
        subdirectoriesOf(join(this.dir, area)).flatMap(name =>
          ShardDirectoryPattern.test(name)
            ? new SweepLedger(join(this.dir, area, name)).read()
            : [],
        ),
      ),
    );
  }

  public read(): LedgerEntry[] {
    const seen = new Set<string>();
    const entries: LedgerEntry[] = [];
    for (const text of this.lines()) {
      const entry = entryOf(text);
      if (entry !== null && !seen.has(text)) {
        seen.add(text);
        entries.push(entry);
      }
    }
    return entries;
  }

  private lines(): string[] {
    return existsSync(this.path) ? readFileSync(this.path, 'utf8').split('\n').filter(Boolean) : [];
  }
}
