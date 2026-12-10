import fs from 'node:fs';
import path from 'node:path';

import type { PendingDecisionCounts } from './readings.mts';

import { decisionsFileOf, parseDecisionCounts } from './readings.mts';

const InvalidSessionIdMessage = 'A pending-decisions session id must hold no path separator,';

const NoPendingDecisions: PendingDecisionCounts = { blocking: 0, waiting: 0 };

/**
 * Reads the file that records how many decisions one session has pending.
 */
export class PendingDecisions {
  private readonly file: null | string;

  constructor(sessionId: string, dataDirectory: string) {
    if (sessionId.includes('/') || sessionId.includes('\\')) {
      throw new TypeError(`${InvalidSessionIdMessage} but received "${sessionId}".`);
    }
    this.file = sessionId === '' ? null : path.join(dataDirectory, decisionsFileOf(sessionId));
  }

  public read(): null | PendingDecisionCounts {
    if (this.file === null) {
      return NoPendingDecisions;
    }
    let contents: string;
    try {
      contents = fs.readFileSync(this.file, 'utf8');
    } catch {
      return NoPendingDecisions;
    }
    return parseDecisionCounts(contents);
  }
}
