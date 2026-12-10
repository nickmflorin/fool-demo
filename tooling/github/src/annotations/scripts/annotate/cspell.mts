import type { Finding } from '../../index.mts';

import { FindingSchema } from '../../index.mts';

/**
 * Defines what {@link findingsFromIssueLines} returns.
 */
export interface IssueLinesResult {
  readonly findings: Finding[];
  /**
   * The number of lines that did not parse as a finding.
   *
   * CSpell writes each issue through a template rather than a serializer, so a flagged token
   * carrying a quote produces a line that is not JSON. Counting those keeps a malformed line
   * visible without discarding the run.
   */
  readonly skipped: number;
}

/**
 * Parses the lines CSpell's issue template writes into findings.
 *
 * @param {string} raw Everything the CSpell run wrote to its output file.
 *
 * @returns {IssueLinesResult} The findings, and how many lines were not readable as one.
 */
export const findingsFromIssueLines = (raw: string): IssueLinesResult => {
  const findings: Finding[] = [];
  let skipped = 0;
  for (const line of raw.split('\n')) {
    if (line.trim() === '') {
      continue;
    }
    let payload: unknown;
    try {
      payload = JSON.parse(line);
    } catch {
      skipped += 1;
      continue;
    }
    const parsed = FindingSchema.safeParse(payload);
    if (parsed.success) {
      findings.push(parsed.data);
    } else {
      skipped += 1;
    }
  }
  return { findings, skipped };
};
