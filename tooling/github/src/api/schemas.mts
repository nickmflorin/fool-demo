import { z } from 'zod';

const PathSegmentSchema = z.string().regex(/^[^$]+$/);

/**
 * Defines a pull request named by its number and repository, as a command's text spells them.
 *
 * A segment holding `$` is refused, because an unresolved shell variable names no repository.
 */
export const NamedPullRequestSchema = z.object({
  number: z.string().regex(/^\d+$/).transform(Number),
  owner: PathSegmentSchema,
  repo: PathSegmentSchema,
});
