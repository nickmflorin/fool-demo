import { createHash } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { readJsonFile } from '@tooling/lib/json-file';

import type { SourceCoverage, SpecPass, SpecRecordsOptions } from './types.mts';

import { LocalVerifyingCache } from '../../config/local-verifying.mts';

import { SourceCoverageSchema, SpecPassSchema } from './schemas.mts';

/**
 * Stores each spec's recorded pass and each source's carried coverage in a checkout's
 * local-verifying cache.
 */
export class SpecRecords {
  readonly #coverage: string;
  readonly #passes: string;

  private constructor(root: string) {
    this.#coverage = join(root, LocalVerifyingCache.specs, 'coverage');
    this.#passes = join(root, LocalVerifyingCache.specs, 'passes');
  }

  static #fileOf(path: string, { directory }: { readonly directory: string }): string {
    return join(directory, `${createHash('sha256').update(path).digest('hex').slice(0, 16)}.json`);
  }

  static #write(directory: string, record: SourceCoverage | SpecPass): void {
    mkdirSync(directory, { recursive: true });
    writeFileSync(SpecRecords.#fileOf(record.path, { directory }), `${JSON.stringify(record)}\n`);
  }

  public static at({ root }: SpecRecordsOptions): SpecRecords {
    return new SpecRecords(root);
  }

  /**
   * Reads the coverage recorded for a source, or null where none is recorded or the record does
   * not parse.
   *
   * A record an interrupted write truncated reads as absent, so the source is measured again and
   * the next run rewrites the file.
   */
  public coverageOf(source: string): null | SourceCoverage {
    const { data } = readJsonFile(SpecRecords.#fileOf(source, { directory: this.#coverage }), {
      schema: SourceCoverageSchema,
    });
    return data?.path === source ? data : null;
  }

  public deleteCoverage(source: string): void {
    rmSync(SpecRecords.#fileOf(source, { directory: this.#coverage }), { force: true });
  }

  public deletePass(spec: string): void {
    rmSync(SpecRecords.#fileOf(spec, { directory: this.#passes }), { force: true });
  }

  /**
   * Reads the pass recorded for a spec, or null where none is recorded or the record does not
   * parse.
   *
   * A record an interrupted write truncated reads as absent, so the spec runs and its next pass
   * rewrites the file.
   */
  public passOf(spec: string): null | SpecPass {
    const { data } = readJsonFile(SpecRecords.#fileOf(spec, { directory: this.#passes }), {
      schema: SpecPassSchema,
    });
    return data?.path === spec ? data : null;
  }

  public writeCoverage(coverage: SourceCoverage): void {
    SpecRecords.#write(this.#coverage, coverage);
  }

  public writePass(pass: SpecPass): void {
    SpecRecords.#write(this.#passes, pass);
  }
}
