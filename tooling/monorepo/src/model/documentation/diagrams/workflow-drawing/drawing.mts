import { basename, dirname } from 'node:path';

import type {
  CommittedWorkflowOwner,
  IWorkflowDrawing,
  IWorkflowDrawingFinding,
  WorkflowClaims,
  WorkflowDrawingCheckout,
  WorkflowStep,
} from './types.mts';

import {
  AgentDefinitionExtension,
  HookEntryFile,
  SkillDefinitionFile,
  UnownedWorkflowStepOwner,
  WorkflowOwnerKind,
  WorkflowSkillIds,
  WorkflowSkillPrefixes,
} from '../../../../config/documentation/diagrams/workflow-drawing.mts';
import { ClaudeHookId } from '../../../../config/hooks.mts';
import { Paths } from '../../../../config/paths.mts';
import { Lazy } from '../../../base/index.mts';
import { findingsOf } from '../../../rules/index.mts';

import { WorkflowOwnerChecks, WorkflowStepChecks } from './constants.mts';
import { WorkflowDrawingFinding } from './finding.mts';
import { WorkflowOwnerFindingKind, WorkflowStepFindingKind } from './types.mts';

/**
 * Checks the claims a hand-written drawing of the workflows makes about what is built against the
 * skills, agents and hooks git tracks in the checkout.
 */
export class WorkflowDrawing implements IWorkflowDrawing {
  readonly #checkout: WorkflowDrawingCheckout;
  readonly #claims: WorkflowClaims;
  readonly #committedOwners = new Lazy((): readonly CommittedWorkflowOwner[] =>
    this.#checkout.trackedPaths.flatMap(path => WorkflowDrawing.committedOwnersAt(path)),
  );
  readonly #committedOwnersByName = new Lazy(
    (): ReadonlyMap<string, readonly CommittedWorkflowOwner[]> =>
      Map.groupBy(this.#committedOwners.value, owner => owner.name),
  );
  readonly #declaredOwners = new Lazy(
    (): ReadonlyMap<string, undefined | WorkflowOwnerKind> =>
      new Map(Object.entries(this.#claims.owners)),
  );
  readonly #findings = new Lazy((): readonly IWorkflowDrawingFinding[] => [
    ...this.#claims.steps.flatMap(step => this.findingsOfStep(step)),
    ...Array.from(this.#declaredOwners.value).flatMap(([owner, kind]) =>
      kind === undefined ? [] : this.findingsOfOwner(owner, kind),
    ),
    ...this.#committedOwners.value.flatMap(owner => this.coverageFindingsOf(owner)),
  ]);
  readonly #stepOwners = new Lazy(
    (): ReadonlySet<string> => new Set(this.#claims.steps.map(step => step.owner)),
  );

  private constructor(checkout: WorkflowDrawingCheckout, claims: WorkflowClaims) {
    this.#checkout = checkout;
    this.#claims = claims;
  }

  public get findings(): readonly IWorkflowDrawingFinding[] {
    return this.#findings.value;
  }

  private static committedOwnersAt(path: string): readonly CommittedWorkflowOwner[] {
    const directory = dirname(path);
    const file = basename(path);
    if (directory === Paths.agents.path) {
      return file.endsWith(AgentDefinitionExtension)
        ? [{ kind: WorkflowOwnerKind.Agent, name: basename(file, AgentDefinitionExtension) }]
        : [];
    }
    if (file === SkillDefinitionFile) {
      return dirname(directory) === Paths.skills.path
        ? [{ kind: WorkflowOwnerKind.Skill, name: basename(directory) }]
        : [];
    }
    if (Object.values(HookEntryFile).includes(file as HookEntryFile)) {
      return Object.values(ClaudeHookId).includes(basename(directory) as ClaudeHookId)
        ? [{ kind: WorkflowOwnerKind.Hook, name: basename(directory) }]
        : [];
    }
    return [];
  }

  private static isWorkflowSkill(name: string): boolean {
    return (
      WorkflowSkillIds.includes(name as (typeof WorkflowSkillIds)[number]) ||
      WorkflowSkillPrefixes.some(prefix => name.startsWith(prefix))
    );
  }

  private coverageFindingsOf({
    kind,
    name,
  }: CommittedWorkflowOwner): readonly IWorkflowDrawingFinding[] {
    switch (kind) {
      case WorkflowOwnerKind.Agent:
      case WorkflowOwnerKind.Hook:
        return [];
      case WorkflowOwnerKind.Skill:
        return WorkflowDrawing.isWorkflowSkill(name) && !this.#stepOwners.value.has(name)
          ? [
              WorkflowDrawingFinding.of({
                kind: WorkflowOwnerFindingKind.UncoveredWorkflowSkill,
                owner: name,
              }),
            ]
          : [];
    }
  }

  private findingsOfOwner(
    owner: string,
    kind: WorkflowOwnerKind,
  ): readonly IWorkflowDrawingFinding[] {
    return findingsOf(WorkflowOwnerChecks, {
      isCommittedAsDeclared: this.isCommitted(owner, kind),
      isCommittedName: this.#committedOwnersByName.value.has(owner),
      isNamedByStep: this.#stepOwners.value.has(owner),
    }).map(findingKind => WorkflowDrawingFinding.of({ kind: findingKind, owner }));
  }

  private findingsOfStep(step: WorkflowStep): readonly IWorkflowDrawingFinding[] {
    if (step.owner === UnownedWorkflowStepOwner) {
      return [];
    }

    const kind = this.#declaredOwners.value.get(step.owner);
    if (kind === undefined) {
      return [WorkflowDrawingFinding.of({ kind: WorkflowStepFindingKind.UndeclaredOwner, step })];
    }
    return findingsOf(WorkflowStepChecks[kind], {
      isCommittedOwner: this.isCommitted(step.owner, kind),
      step,
    }).map(findingKind => WorkflowDrawingFinding.of({ kind: findingKind, step }));
  }

  private isCommitted(name: string, kind: WorkflowOwnerKind): boolean {
    switch (kind) {
      case WorkflowOwnerKind.Agent:
      case WorkflowOwnerKind.Hook:
      case WorkflowOwnerKind.Skill:
        return (this.#committedOwnersByName.value.get(name) ?? []).some(
          committed => committed.kind === kind,
        );
      case WorkflowOwnerKind.Other:
        return false;
    }
  }

  public static at(checkout: WorkflowDrawingCheckout, claims: WorkflowClaims): WorkflowDrawing {
    return new WorkflowDrawing(checkout, claims);
  }
}
