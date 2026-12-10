import { createHash } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { readJsonFile } from '@tooling/lib/json-file';

import type {
  CheckWaiver,
  CheckWaiverGrant,
  CheckWaiverQuery,
  CheckWaiversOptions,
} from './types.mts';

import { LocalVerifyingCache } from '../../config/local-verifying.mts';

import { CheckWaiverSchema } from './schemas.mts';

/**
 * Owns the waivers of the checks the local-verifying skill left unrun on judgment, each held only
 * while the check's fingerprint and base are the ones it was granted against.
 */
export class CheckWaivers {
  readonly #directory: string;

  private constructor(root: string) {
    this.#directory = join(root, LocalVerifyingCache.waivers);
  }

  #fileOf(id: string): string {
    return join(this.#directory, `${createHash('sha256').update(id).digest('hex')}.json`);
  }

  public static at({ root }: CheckWaiversOptions): CheckWaivers {
    return new CheckWaivers(root);
  }

  public grant(waiver: CheckWaiverGrant): CheckWaiver {
    mkdirSync(this.#directory, { recursive: true });
    writeFileSync(this.#fileOf(waiver.id), `${JSON.stringify(waiver)}\n`);
    return waiver;
  }

  public liveFor({ base, fingerprint, id }: CheckWaiverQuery): CheckWaiver | null {
    const { data } = readJsonFile(this.#fileOf(id), { schema: CheckWaiverSchema });
    return data?.id === id && data.fingerprint === fingerprint && data.base === base ? data : null;
  }

  public revoke(id: string): void {
    rmSync(this.#fileOf(id), { force: true });
  }
}
