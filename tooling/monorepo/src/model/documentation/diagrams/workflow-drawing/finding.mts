import type {
  IWorkflowDrawingFinding,
  WorkflowDrawingFindingData,
  WorkflowDrawingFindingKind,
} from './types.mts';

import { Model } from '../../../base/index.mts';

import { WorkflowOwnerFindingMessages, WorkflowStepFindingMessages } from './constants.mts';
import { WorkflowOwnerFindingKind, WorkflowStepFindingKind } from './types.mts';

/**
 * Reports one claim of the workflow drawing that the checkout contradicts, about a step or about
 * an owner.
 */
export class WorkflowDrawingFinding
  extends Model<WorkflowDrawingFindingData>
  implements IWorkflowDrawingFinding
{
  private constructor(data: WorkflowDrawingFindingData) {
    super(data);
  }

  public get kind(): WorkflowDrawingFindingKind {
    return this.raw.kind;
  }

  public get line(): string {
    switch (this.raw.kind) {
      case WorkflowOwnerFindingKind.MisdeclaredOwner:
      case WorkflowOwnerFindingKind.UncoveredWorkflowSkill:
      case WorkflowOwnerFindingKind.UnusedOwner:
        return WorkflowOwnerFindingMessages[this.raw.kind](this.raw.owner);
      case WorkflowStepFindingKind.BuiltWithoutOwner:
      case WorkflowStepFindingKind.ExtendsBuiltStep:
      case WorkflowStepFindingKind.ExtendsUncommittedOwner:
      case WorkflowStepFindingKind.UnbuiltWithoutExtension:
      case WorkflowStepFindingKind.UndeclaredOwner:
        return WorkflowStepFindingMessages[this.raw.kind](this.raw.step);
    }
  }

  public static of(data: WorkflowDrawingFindingData): WorkflowDrawingFinding {
    return new WorkflowDrawingFinding(data);
  }
}
