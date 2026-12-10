import type { FlowClaimFindingData, IFlowClaimFinding } from './types.mts';
import type {
  FindingSeverity,
  FlowClaimFindingKind,
} from '../../../../config/documentation/diagrams/flow-regions.mts';

import { FlowClaimFindingSeverities } from '../../../../config/documentation/diagrams/flow-regions.mts';
import { Model } from '../../../base/index.mts';

import { FlowClaimFindingMessages } from './constants.mts';

/**
 * Reports one problem in the claims pages make on the flow web, with its kind, its severity and the
 * line that words it.
 */
export class FlowClaimFinding extends Model<FlowClaimFindingData> implements IFlowClaimFinding {
  private constructor(data: FlowClaimFindingData) {
    super(data);
  }

  public get kind(): FlowClaimFindingKind {
    return this.raw.kind;
  }

  public get line(): string {
    return FlowClaimFindingMessages[this.raw.kind](this.raw);
  }

  public get severity(): FindingSeverity {
    return FlowClaimFindingSeverities[this.raw.kind];
  }

  public static of(data: FlowClaimFindingData): FlowClaimFinding {
    return new FlowClaimFinding(data);
  }
}
