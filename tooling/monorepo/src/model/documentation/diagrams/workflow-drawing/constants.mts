import type {
  WorkflowOwnerCheckContext,
  WorkflowStep,
  WorkflowStepCheckContext,
} from './types.mts';
import type { Check } from '../../../rules/index.mts';

import { WorkflowOwnerKind } from '../../../../config/documentation/diagrams/workflow-drawing.mts';

import { WorkflowOwnerFindingKind, WorkflowStepFindingKind } from './types.mts';

const StepExtensionChecks: readonly Check<WorkflowStepCheckContext, WorkflowStepFindingKind>[] = [
  {
    applies: ({ step }) => step.isBuilt && step.extendsOwner,
    message: () => WorkflowStepFindingKind.ExtendsBuiltStep,
  },
  {
    applies: ({ isCommittedOwner, step }) => step.extendsOwner && !isCommittedOwner,
    message: () => WorkflowStepFindingKind.ExtendsUncommittedOwner,
  },
];

const CommittableOwnerStepChecks: readonly Check<
  WorkflowStepCheckContext,
  WorkflowStepFindingKind
>[] = [
  ...StepExtensionChecks,
  {
    applies: ({ isCommittedOwner, step }) => step.isBuilt && !isCommittedOwner,
    message: () => WorkflowStepFindingKind.BuiltWithoutOwner,
  },
  {
    applies: ({ isCommittedOwner, step }) =>
      isCommittedOwner && !step.isBuilt && !step.extendsOwner,
    message: () => WorkflowStepFindingKind.UnbuiltWithoutExtension,
  },
];

/**
 * Defines the checks each step of the drawing is held to, by the kind of owner the step names.
 */
export const WorkflowStepChecks: Readonly<
  Record<WorkflowOwnerKind, readonly Check<WorkflowStepCheckContext, WorkflowStepFindingKind>[]>
> = Object.freeze({
  [WorkflowOwnerKind.Agent]: CommittableOwnerStepChecks,
  [WorkflowOwnerKind.Hook]: CommittableOwnerStepChecks,
  [WorkflowOwnerKind.Other]: StepExtensionChecks,
  [WorkflowOwnerKind.Skill]: CommittableOwnerStepChecks,
});

/**
 * Defines the checks each owner the drawing declares is held to.
 */
export const WorkflowOwnerChecks: readonly Check<
  WorkflowOwnerCheckContext,
  WorkflowOwnerFindingKind
>[] = Object.freeze([
  {
    applies: ({ isNamedByStep }) => !isNamedByStep,
    message: () => WorkflowOwnerFindingKind.UnusedOwner,
  },
  {
    applies: ({ isCommittedAsDeclared, isCommittedName }) =>
      isCommittedName && !isCommittedAsDeclared,
    message: () => WorkflowOwnerFindingKind.MisdeclaredOwner,
  },
]);

/**
 * Defines the line that reports each kind of finding about a step of the drawing.
 */
export const WorkflowStepFindingMessages: Readonly<
  Record<WorkflowStepFindingKind, (step: WorkflowStep) => string>
> = Object.freeze({
  [WorkflowStepFindingKind.BuiltWithoutOwner]: step =>
    `step ${step.id}: built, but its owner ${step.owner} is not committed`,
  [WorkflowStepFindingKind.ExtendsBuiltStep]: step =>
    `step ${step.id}: marked as extending its owner, but it is built`,
  [WorkflowStepFindingKind.ExtendsUncommittedOwner]: step =>
    `step ${step.id}: marked as extending ${step.owner}, not a committed skill, agent or hook`,
  [WorkflowStepFindingKind.UnbuiltWithoutExtension]: step =>
    `step ${step.id}: not built, so it must be marked as extending its owner ${step.owner}`,
  [WorkflowStepFindingKind.UndeclaredOwner]: step =>
    `step ${step.id}: its owner ${step.owner} is not declared among the owners`,
});

/**
 * Defines the line that reports each kind of finding about an owner of the drawing.
 */
export const WorkflowOwnerFindingMessages: Readonly<
  Record<WorkflowOwnerFindingKind, (owner: string) => string>
> = Object.freeze({
  [WorkflowOwnerFindingKind.MisdeclaredOwner]: owner =>
    `owner ${owner}: declared a kind that no committed definition of its name has`,
  [WorkflowOwnerFindingKind.UncoveredWorkflowSkill]: owner =>
    `skill ${owner}: a committed workflow skill that owns no step`,
  [WorkflowOwnerFindingKind.UnusedOwner]: owner => `owner ${owner}: declared, but no step names it`,
});
