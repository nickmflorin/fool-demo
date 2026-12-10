import { z } from 'zod';

const DependencyMapSchema = z.record(z.string(), z.string()).optional();

/**
 * Defines a manifest, or one of its object fields, as a JSON object whose values are not yet
 * checked.
 */
export const PackageJsonObjectSchema = z.record(z.string(), z.unknown());

export const ScriptsPartSchema = z.object({
  scripts: z.record(z.string(), z.string()).optional(),
});

export const DependenciesPartSchema = z.object({
  dependencies: DependencyMapSchema,
  devDependencies: DependencyMapSchema,
  optionalDependencies: DependencyMapSchema,
  peerDependencies: DependencyMapSchema,
});

export const ExportsPartSchema = z.object({
  exports: z.record(z.string(), z.unknown()).optional(),
});

/**
 * Defines the part of a workspace manifest its `workspace` field models read.
 *
 * The parts the taxonomy fixes the members of are kept as the manifest spells them rather than
 * parsed with `z.enum`, which would reject a manifest naming a non-member and leave
 * `yarn workspaces:check` with nothing to report it from. The models built over them decide whether
 * each names a member.
 */
export const WorkspacePartSchema = z.object({
  workspace: z
    .object({
      delivery: z.string().min(1).optional(),
      dependents: z.unknown().optional(),
      docs: z.string().min(1).optional(),
      subtype: z.string().min(1).optional(),
      target: z.object({ name: z.string().min(1), path: z.string().min(1) }).optional(),
      type: z.string().min(1).optional(),
    })
    .default({}),
});

/**
 * Defines the fields every manifest shares, none of them filled in where the file omits it.
 *
 * A field left out stays out of the parsed data, so the keys the data holds are the keys the file
 * declares, which `yarn workspaces:check` reads to refuse a field a manifest should not carry.
 */
export const PackageJsonSchema = z
  .object({
    description: z.string().optional(),
    type: z.enum(['commonjs', 'module']).optional(),
  })
  .merge(DependenciesPartSchema)
  .merge(ExportsPartSchema)
  .merge(ScriptsPartSchema)
  .passthrough();

/**
 * Defines the root manifest's fields.
 *
 * Yarn requires no `name` on the root of a workspace project, so a root without one is a valid
 * manifest whose workspaces are still read.
 */
export const RootPackageJsonSchema = PackageJsonSchema.extend({
  name: z.string().min(1).optional(),
  packageManager: z.string().min(1).optional(),
  resolutions: z.record(z.string(), z.string()).optional(),
  workspaces: z.array(z.string()),
});

/**
 * Defines a workspace manifest's fields.
 *
 * Merging takes the unknown-key policy of the schema merged in, so the merge is followed by
 * `passthrough` again, keeping a field the schema does not name in the parsed data.
 */
export const WorkspacePackageJsonSchema = PackageJsonSchema.extend({
  name: z.string().min(1),
})
  .merge(WorkspacePartSchema)
  .passthrough();
