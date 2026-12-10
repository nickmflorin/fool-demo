import type { PullRequestWriteGateInput, WriteGateVerdict } from './types.mts';

import { Lazy } from '../../base/lazy.mts';

import {
  WriteGateAdviceLead,
  WriteGateDenyReason,
  WriteGateIntegrateLead,
  WriteGateNoOwnerText,
  WriteGateOwnerLead,
  WriteGateVerdictKind,
  WriteGateWritingLead,
} from './constants.mts';

/**
 * Decides one verdict for a push or a pull request write: a denial for an unpinned force push to a
 * branch other than main, advice where another session is writing, and a pass otherwise.
 *
 * The gate never tells a caller to hand its work over or to stop, and it blocks no merge.
 */
export class PullRequestWriteGate {
  readonly #verdict: Lazy<WriteGateVerdict>;
  private readonly input: PullRequestWriteGateInput;

  private constructor(input: PullRequestWriteGateInput) {
    this.input = input;
    this.#verdict = new Lazy(() => this.decide());
  }

  public get verdict(): WriteGateVerdict {
    return this.#verdict.value;
  }

  private get isUnpinnedForcePush(): boolean {
    const { force } = this.input;
    if (force === null) {
      return false;
    }
    return (
      force.isForced &&
      !this.input.targetsMain &&
      !force.hasPinnedLease &&
      !force.hasForceIfIncludes
    );
  }

  private decide(): WriteGateVerdict {
    if (this.isUnpinnedForcePush) {
      return { kind: WriteGateVerdictKind.Deny, reason: WriteGateDenyReason };
    }
    if (this.input.writingSessionNames.length === 0) {
      return { kind: WriteGateVerdictKind.Pass };
    }
    return {
      kind: WriteGateVerdictKind.Advise,
      text: [
        WriteGateAdviceLead,
        `${WriteGateOwnerLead}${this.input.ownerName ?? WriteGateNoOwnerText}.`,
        `${WriteGateWritingLead}${this.input.writingSessionNames.join(', ')}.`,
        `${WriteGateIntegrateLead}${this.input.integrateCommand}`,
      ].join(' '),
    };
  }

  public static of(input: PullRequestWriteGateInput): PullRequestWriteGate {
    return new PullRequestWriteGate(input);
  }
}
