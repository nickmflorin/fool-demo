import { isBuiltin } from 'node:module';

import { frontendAppImportListeners, FrontendLayoutPage } from './frontend-app-imports.mjs';

const QueriesFolder = 'queries';

const QueriesImporterFolders = new Set(['domain', 'features', 'queries', 'routes', 'server']);

const queriesModuleVerdict = ({ specifier, target }) => {
  if (isBuiltin(specifier)) {
    return { data: { specifier }, messageId: 'queriesNodeModule' };
  }
  return target === null || target[0] === QueriesFolder ? null : { messageId: 'queriesAppImport' };
};

const queriesImporterVerdict = ({ target }) =>
  target?.[0] === QueriesFolder ? { messageId: 'queriesImporter' } : null;

const verdictOf = segments => {
  if (segments[0] === QueriesFolder) {
    return queriesModuleVerdict;
  }
  return QueriesImporterFolders.has(segments[0]) ? null : queriesImporterVerdict;
};

/**
 * Defines the lint rule that reports a frontend workspace's `app/queries` module importing the rest
 * of `app` or a Node builtin, and any other module under `app`, outside the domain, server, routes
 * and features layers, importing `app/queries`.
 *
 * A spec, and a file under a `tests` folder, is never reported.
 *
 * @type {import('eslint').Rule.RuleModule}
 */
export const NoQueriesBoundaryCrossingRule = {
  create: context => frontendAppImportListeners(context, verdictOf),
  meta: {
    docs: {
      description:
        "Forbid a frontend's 'app/queries' modules from importing the rest of 'app' or a Node " +
        "builtin, and every folder of 'app' but the domain, server, routes and features layers " +
        "from importing 'app/queries'.",
    },
    messages: {
      queriesAppImport:
        "The 'app/queries' modules hold GraphQL document declarations alone, so they import only " +
        `packages and other 'app/queries' modules. See '${FrontendLayoutPage}'.`,
      queriesImporter:
        "Only 'app/domain', 'app/server', 'app/routes' and 'app/features' import 'app/queries'. " +
        `See '${FrontendLayoutPage}'.`,
      queriesNodeModule:
        "The 'app/queries' modules hold GraphQL document declarations alone, so they never " +
        `import the Node builtin '{{ specifier }}'. See '${FrontendLayoutPage}'.`,
    },
    schema: [],
    type: 'problem',
  },
};
