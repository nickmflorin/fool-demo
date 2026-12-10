import { readFileSync } from 'node:fs';

import config from '@tooling/eslint';
import harness from '@tooling/eslint/configs/harness';
import { withGrandfatheredRules } from '@tooling/eslint/rules';

/**
 * Reads the root manifest and returns its 'workspaces' entries, throwing when the field is not an
 * array of strings so a manifest change that breaks the derivation fails the lint run loudly
 * instead of silently un-ignoring every workspace.
 *
 * @returns {string[]} The workspace directory paths declared by the root manifest.
 */
const readWorkspaceDirectories = () => {
  const manifest = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
  const workspaces = manifest.workspaces;
  if (!Array.isArray(workspaces) || !workspaces.every(entry => typeof entry === 'string')) {
    throw new Error("The root manifest's 'workspaces' field is not an array of strings.");
  }
  return workspaces;
};

/**
 * Defines the ignore patterns covering every workspace directory, derived from the root manifest's
 * 'workspaces' list rather than maintained by hand, so adding, moving or removing a workspace
 * keeps this config in step with no edit here.
 */
const WorkspaceIgnorePatterns = readWorkspaceDirectories().map(workspace => `${workspace}/**`);

/**
 * Configures linting for everything outside a workspace: the CI helpers, and the configuration
 * files beside this one.
 *
 * Every workspace lints itself through its own thin config, so each is ignored here via
 * {@link WorkspaceIgnorePatterns}, which leaves nothing un-linted and nothing linted twice.
 */
export default withGrandfatheredRules(
  [
    ...config,
    { ignores: WorkspaceIgnorePatterns },
    { rules: { 'import-x/no-extraneous-dependencies': 'error' } },
    /* No suite outside a workspace runs under Vitest: the adjudication idle scaler's specs run
       under `node --test`, whose `node:test` import `vitest/no-import-node-test` would rewrite to
       `vitest`, so every Vitest rule the base applies to a spec is switched off here, as a
       harness switches them off for Playwright. */
    ...harness,
    {
      /* The adjudication idle scaler runs as bare modules from a ConfigMap, with no logger to route
         through, so `console.warn` is its log and Cloud Logging reads it from the container's
         stderr; the debug-output rule keeps console logging where no logger exists. Permanent by
         design: it holds for every module the scaler will hold, until it gains a logger. */
      files: ['deploy/llm/adjudication/kustomize/base/idle-scaler/*.mts'],
      rules: {
        'no-console': 'off',
      },
    },
  ],
  [
    '@stylistic/line-comment-position',
    '@stylistic/max-len',
    'larder/blank-line-around-declarations',
    'no-inline-comments',
    'unicorn/no-immediate-mutation',
    'yml/no-empty-mapping-value',
  ],
);
