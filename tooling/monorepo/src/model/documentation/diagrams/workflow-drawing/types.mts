import type { WorkflowOwnerKind } from '../../../../config/documentation/diagrams/workflow-drawing.mts';
import type { IRepository } from '../../../repository/types.mts';

/**
 * Defines the kinds of finding the drawing reports about one of its steps.
 */
export const WorkflowStepFindingKind = Object.freeze({
  BuiltWithoutOwner: 'built-without-owner',
  ExtendsBuiltStep: 'extends-built-step',
  ExtendsUncommittedOwner: 'extends-uncommitted-owner',
  UnbuiltWithoutExtension: 'unbuilt-without-extension',
  UndeclaredOwner: 'undeclared-owner',
} as const);

/**
 * Defines the kind of one finding about a step of the drawing.
 */
export type WorkflowStepFindingKind =
  (typeof WorkflowStepFindingKind)[keyof typeof WorkflowStepFindingKind];

/**
 * Defines the kinds of finding the drawing reports about an owner, declared or committed.
 */
export const WorkflowOwnerFindingKind = Object.freeze({
  MisdeclaredOwner: 'misdeclared-owner',
  UncoveredWorkflowSkill: 'uncovered-workflow-skill',
  UnusedOwner: 'unused-owner',
} as const);

/**
 * Defines the kind of one finding about an owner of the drawing.
 */
export type WorkflowOwnerFindingKind =
  (typeof WorkflowOwnerFindingKind)[keyof typeof WorkflowOwnerFindingKind];

/**
 * Defines the kind of any finding the workflow drawing reports, about a step or about an owner.
 */
export type WorkflowDrawingFindingKind = WorkflowOwnerFindingKind | WorkflowStepFindingKind;

/**
 * Defines one step of a workflow as the drawing claims it.
 */
export interface WorkflowStep {
  readonly extendsOwner: boolean;
  readonly id: string;
  readonly isBuilt: boolean;
  readonly owner: string;
}

/**
 * Defines the claims a hand-written drawing of the workflows makes about what is built.
 */
export interface WorkflowClaims {
  readonly owners: Readonly<Partial<Record<string, WorkflowOwnerKind>>>;
  readonly steps: readonly WorkflowStep[];
}

/**
 * Defines the kinds of owner a checkout can commit a definition of.
 */
export type CommittedWorkflowOwnerKind = Exclude<WorkflowOwnerKind, typeof WorkflowOwnerKind.Other>;

/**
 * Defines a skill, an agent or a hook that git tracks in the checkout.
 */
export interface CommittedWorkflowOwner {
  readonly kind: CommittedWorkflowOwnerKind;
  readonly name: string;
}

/**
 * Defines the data behind one finding of the workflow drawing, about a step or about an owner.
 */
export type WorkflowDrawingFindingData =
  | {
      readonly kind: WorkflowOwnerFindingKind;
      readonly owner: string;
      readonly step?: never;
    }
  | {
      readonly kind: WorkflowStepFindingKind;
      readonly owner?: never;
      readonly step: WorkflowStep;
    };

/**
 * Defines one claim of the workflow drawing that the checkout contradicts, as a consumer reads it.
 */
export interface IWorkflowDrawingFinding {
  readonly kind: WorkflowDrawingFindingKind;
  readonly line: string;
}

/**
 * Defines the check of a workflow drawing's claims against what the checkout commits.
 */
export interface IWorkflowDrawing {
  readonly findings: readonly IWorkflowDrawingFinding[];
}

/**
 * Defines the part of the checkout the workflow drawing is checked against.
 */
export type WorkflowDrawingCheckout = Pick<IRepository, 'trackedPaths'>;

/**
 * Defines what a check of one step of the drawing reads.
 */
export interface WorkflowStepCheckContext {
  readonly isCommittedOwner: boolean;
  readonly step: WorkflowStep;
}

/**
 * Defines what a check of one owner the drawing declares reads.
 */
export interface WorkflowOwnerCheckContext {
  readonly isCommittedAsDeclared: boolean;
  readonly isCommittedName: boolean;
  readonly isNamedByStep: boolean;
}
