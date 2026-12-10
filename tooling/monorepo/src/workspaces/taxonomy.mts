import { z } from 'zod';

import type { DependentEntryKind } from './dependents.mts';
import type { SubtypeDefinition, WorkspaceSubtype } from '../config/monorepo.mts';

import {
  DeliveryModel,
  DependentsRequirement,
  WorkspaceTaxonomy,
  WorkspaceType,
  WorkspaceTypes,
} from '../config/monorepo.mts';

import { parseDependentEntry } from './dependents.mts';

/**
 * Lists the sub-types a type admits.
 *
 * @param {T} type The type whose sub-types are wanted.
 *
 * @returns {WorkspaceSubtype<T>[]} Its sub-types, in declaration order.
 */
export const subtypesOf = <T extends WorkspaceType>(type: T): WorkspaceSubtype<T>[] =>
  /* The function `Object.keys` is declared `string[]` whatever it is handed, so the key type this
     taxonomy fixes is discarded at that boundary and restated here. */
  Object.keys(WorkspaceTaxonomy[type]) as WorkspaceSubtype<T>[];

/**
 * Defines every sub-type any type admits, in declaration order.
 */
export const WorkspaceSubtypes = WorkspaceTypes.flatMap(type => subtypesOf(type));

/**
 * Defines every sub-type paired with the type that admits it, as `type/subtype`.
 */
export const SubtypePairs = WorkspaceTypes.flatMap(type =>
  subtypesOf(type).map(subtype => `${type}/${subtype}`),
);

/**
 * Resolves what a type and sub-type settle, or null where the pair is not one this declares.
 *
 * @param {string} type The type, as a manifest spells it.
 * @param {string} subtype The sub-type, as a manifest spells it.
 *
 * @returns {SubtypeDefinition | null} The definition, or null when the pair is unknown.
 */
export const definitionOf = (type: string, subtype: string): null | SubtypeDefinition => {
  const subtypes: Partial<Record<string, SubtypeDefinition>> | undefined = (
    WorkspaceTaxonomy as Partial<Record<string, Record<string, SubtypeDefinition>>>
  )[type];
  return subtypes?.[subtype] ?? null;
};

/**
 * Renders the form a sub-type's workspace name takes.
 *
 * @returns {string} The name form, with `<name>` standing for the workspace's own hyphen-case name.
 */
export const nameFormOf = (definition: SubtypeDefinition): string =>
  definition.scope === null ? '<name>' : `${definition.scope}/<name>`;

/**
 * Defines the schema of a delivery model, refusing anything but the two this taxonomy declares.
 */
export const DeliveryModelSchema = z.nativeEnum(DeliveryModel);

const DependentValueChecks: Record<DependentEntryKind, (value: string) => boolean> = {
  name: value => value.length > 0,
  subtype: value => WorkspaceSubtypes.some(subtype => subtype === value),
  type: value => WorkspaceTypes.some(type => type === value),
};

const isDependentEntry = (entry: string): boolean => {
  const { kind, value } = parseDependentEntry(entry);
  return DependentValueChecks[kind](value);
};

/**
 * Defines the schema of a workspace's dependents: the entries that admit the workspaces allowed to
 * depend on it, each written once.
 */
export const WorkspaceDependentsSchema = z
  .array(
    z
      .string()
      .min(1)
      .refine(isDependentEntry, {
        message:
          'an entry is a workspace name, or a type: or subtype: selector naming a declared ' +
          `member (type:${WorkspaceTypes.join(', type:')}, ` +
          `subtype:${WorkspaceSubtypes.join(', subtype:')})`,
      }),
  )
  .refine(
    entries => new Set(entries).size === entries.length,
    'an entry is written more than once',
  );

/**
 * Resolves what is wrong with a workspace declaring, or not declaring, its dependents under its
 * sub-type's requirement.
 *
 * @param {DependentsRequirement} requirement What the sub-type requires of the field.
 * @param {boolean} declared Whether the workspace declares the field.
 *
 * @returns {null | string} The predicate of the complaint, or null where the declaration fits.
 */
export const dependentsIssueOf = (
  requirement: DependentsRequirement,
  declared: boolean,
): null | string => {
  switch (requirement) {
    case DependentsRequirement.Never:
      return declared
        ? 'is depended on by nothing, and declares workspace.dependents regardless'
        : null;
    case DependentsRequirement.Required:
      return declared
        ? null
        : 'lists the workspaces allowed to depend on it as workspace.dependents, and declares none';
  }
};

const ClassificationFields = {
  dependents: WorkspaceDependentsSchema.optional(),
  docs: z.string().min(1).optional(),
  subtype: z.string().min(1),
  target: z.object({ name: z.string().min(1), path: z.string().min(1) }),
};

/**
 * Defines the schema of a manifest's `workspace` field, requiring that its sub-type belongs to its
 * type, that its delivery model is one the sub-type admits, and that it lists its dependents where
 * its sub-type requires them and never where its sub-type refuses them.
 *
 * The field is a union over the type because a package declares a `delivery` and an app declares
 * none: a package's delivery is required rather than optional, so a reader of a package's field
 * never handles its absence, and an app's field refuses the key outright.
 */
export const WorkspaceFieldSchema = z
  .discriminatedUnion('type', [
    z.object({
      ...ClassificationFields,
      delivery: z.never().optional(),
      type: z.literal(WorkspaceType.App),
    }),
    z.object({
      ...ClassificationFields,
      delivery: DeliveryModelSchema,
      type: z.literal(WorkspaceType.Package),
    }),
  ])
  .superRefine((field, context) => {
    const definition = definitionOf(field.type, field.subtype);
    if (definition === null) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          `'${field.type}' admits no sub-type '${field.subtype}' (one of ` +
          `${SubtypePairs.join(', ')})`,
      });
      return;
    }
    if (
      field.type === WorkspaceType.Package &&
      !definition.deliveryModels.includes(field.delivery)
    ) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          `a ${field.subtype} is never ${field.delivery} (one of ` +
          `${definition.deliveryModels.join(', ')})`,
        path: ['delivery'],
      });
    }
    const issue = dependentsIssueOf(definition.dependents, field.dependents !== undefined);
    if (issue !== null) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: `a ${field.subtype} ${issue}`,
        path: ['dependents'],
      });
    }
  });
