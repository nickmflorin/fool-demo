import { isBuiltin } from 'node:module';

import { isRuntimeBoundModule } from '../../../support/rules/runtime-modules.mjs';

import { frontendAppImportListeners, FrontendLayoutPage } from './frontend-app-imports.mjs';

const DomainFolder = 'domain';

const DomainImportedFolders = new Set(['config', 'domain', 'lib', 'queries']);

const domainModuleVerdict = ({ specifier, target, typeOnly }) => {
  if (isBuiltin(specifier)) {
    return { data: { specifier }, messageId: 'domainNodeModule' };
  }
  if (target !== null && !DomainImportedFolders.has(target[0])) {
    return { messageId: 'domainAppImport' };
  }
  if (typeOnly) {
    return null;
  }
  return isRuntimeBoundModule(specifier)
    ? { data: { specifier }, messageId: 'domainRuntimeBoundImport' }
    : null;
};

const verdictOf = segments => (segments[0] === DomainFolder ? domainModuleVerdict : null);

/**
 * Defines the lint rule that reports a frontend workspace's `app/domain` module importing a folder
 * of `app` other than `config`, `domain`, `lib` and `queries`, a Node builtin, or a `.server` or
 * `.client` module by value.
 *
 * A spec, and a file under a `tests` folder, is never reported.
 *
 * @type {import('eslint').Rule.RuleModule}
 */
export const NoDomainBoundaryCrossingRule = {
  create: context => frontendAppImportListeners(context, verdictOf),
  meta: {
    docs: {
      description:
        "Forbid a frontend's 'app/domain' modules from importing any folder of 'app' but config, " +
        'domain, lib and queries, a Node builtin, or a module React Router strips from one ' +
        'bundle by value.',
    },
    messages: {
      domainAppImport:
        "The 'app/domain' modules load in both runtimes, so under 'app' they import only " +
        "'app/config', 'app/domain', 'app/lib' and 'app/queries', never the UI layers or the " +
        `server tree. See '${FrontendLayoutPage}'.`,
      domainNodeModule:
        "The 'app/domain' modules load in both runtimes, so they never import the Node builtin " +
        `'{{ specifier }}'. See '${FrontendLayoutPage}'.`,
      domainRuntimeBoundImport:
        "The 'app/domain' modules load in both runtimes, and a value import of " +
        "'{{ specifier }}', a module React Router strips from one bundle, fails on that side. " +
        `Import the type alone, or move the value into the domain. See '${FrontendLayoutPage}'.`,
    },
    schema: [],
    type: 'problem',
  },
};
