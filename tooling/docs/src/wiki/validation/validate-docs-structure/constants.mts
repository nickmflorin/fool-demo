import type { DocsCheck } from '@tooling/monorepo/config/wiki';

/* A fast path rather than the boundary: git decides what is ignored, and every name here is ignored
   anyway, but descending into `node_modules` to be told so costs seconds on a cold cache. The
   directory `.git` is the one entry git never reports, so it is named. */
export const SkipDirs = new Set(['node_modules', '.git', '.yarn', 'dist', 'build']);

/**
 * Defines the pattern matching a page under `.claude/skills/`, whose pages beyond SKILL.md are
 * checked for `.claude/…` references, capturing the skill it belongs to.
 *
 * A skill's reference pages hold the steps a session follows, so a path they name that no longer
 * exists is a Read that fails mid-procedure. A reference page's `packages/…` and `docs/…` tokens
 * are left alone: a vendored skill cites upstream documentation URLs, whose `docs/…` segments are
 * not this repository's.
 */
export const SkillPage = /^\.claude\/skills\/([^/]+)\//;

/**
 * Defines what the validator prints when each check passes.
 */
export const CheckSuccesses = {
  axes: 'every index parenting child modules names its axis',
  boundaries: 'every directory under docs/ states its boundary',
  links: 'every relative markdown link resolves',
  paths: 'every repository path the docs name resolves',
  symlinks: 'every symlink in the working tree resolves',
  trees: 'every Structure tree matches the disk at folder depth',
} as const satisfies Record<DocsCheck, string>;
