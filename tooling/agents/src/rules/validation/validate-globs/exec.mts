#!/usr/bin/env node
/**
 * Checks that each rule whose binding derives from the manifests binds exactly the workspaces its
 * basis names, reading the expected set from the manifests and comparing it with the workspaces the
 * rule's `paths` globs reach.
 *
 * A glob cannot say "every reusable package" or "every workspace built on NestJS", because a folder
 * group holds several sub-types and a framework follows no folder, so such a rule lists its
 * workspaces by path. A workspace that moves, or a new one that joins the basis, then goes without
 * the rules that govern it, and nothing else reports it.
 *
 * @example
 * yarn workspaces:globs:check
 *
 * @example
 * yarn workspace @tooling/agents workspaces:globs:check
 */
import { runValidator } from '@tooling/lib/validator';
import { Repository } from '@tooling/monorepo/model';

import { validate } from './validate.mts';

const { errors, localFindings } = validate(Repository.current());
process.exitCode = runValidator({
  errors,
  localFindings,
  success: 'every derived rule binds the workspaces its basis names',
  summary: count =>
    `${count} rule glob error(s). A rule bound by sub-type, framework or dependency enumerates ` +
    `its workspaces at their current paths, so a workspace that moves or joins the basis takes a ` +
    `glob edit with it: add a missing workspace's directory to that rule's \`paths:\`, or drop ` +
    'the glob reaching one outside its basis, and run `yarn rules:build`.',
});
