import {
  FeatureImportVerdict,
  featureNodeOf,
  FeatureOrder,
} from '@tooling/monorepo/model/feature-graph/order';

import { frontendAppImportListeners } from './frontend-app-imports.mjs';

const FeatureImportsPage =
  'docs/wiki/practices/monorepo/structure/ui-workspaces/feature-imports.md';

const VerdictMessageIds = {
  [FeatureImportVerdict.Allowed]: null,
  [FeatureImportVerdict.OutOfOrder]: 'featureOutOfOrder',
  [FeatureImportVerdict.UnlistedImporter]: null,
  [FeatureImportVerdict.UnlistedTarget]: 'unlistedFeatureImport',
};

const judgeOf =
  (order, importer) =>
  ({ target }) => {
    const node = target === null ? null : featureNodeOf([...target, 'index']);
    if (node === null) {
      return null;
    }
    const messageId = VerdictMessageIds[order.verdictOf({ importer, target: node })];
    return messageId === null ? null : { data: { importer, target: node }, messageId };
  };

const featureImportListeners = context => {
  const order = FeatureOrder.of(context.options[0] ?? []);
  const unlistedImporters = [];
  const listeners = frontendAppImportListeners(context, segments => {
    const importer = featureNodeOf(segments);
    if (importer === null) {
      return null;
    }
    if (!order.lists(importer)) {
      unlistedImporters.push(importer);
    }
    return judgeOf(order, importer);
  });
  return unlistedImporters.length === 0
    ? listeners
    : {
        ...listeners,
        Program: node => {
          context.report({
            data: { feature: unlistedImporters[0] },
            messageId: 'unlistedFeatureFile',
            node,
          });
        },
      };
};

/**
 * Defines the ESLint rule that holds each feature of a frontend app to the feature order its app
 * declares.
 *
 * @type {import('eslint').Rule.RuleModule}
 */
export const FeatureImportOrderRule = {
  create: featureImportListeners,
  meta: {
    docs: {
      description:
        "Require a frontend's features to import only the features listed before them in the " +
        "app's declared feature order, and every feature to be listed there.",
    },
    messages: {
      featureOutOfOrder:
        "The feature '{{ importer }}' imports '{{ target }}', which its app's feature-order.json " +
        'does not list before it. A feature imports only the features listed before it, so a ' +
        'parent never imports its own sub-feature and no two features import each other. Move ' +
        'the shared piece to a place both may import, or compose the two in the route. See ' +
        `'${FeatureImportsPage}'.`,
      unlistedFeatureFile:
        "This file belongs to the feature '{{ feature }}', which its app's feature-order.json " +
        'does not list. Add the feature to the order, after every feature it imports. See ' +
        `'${FeatureImportsPage}'.`,
      unlistedFeatureImport:
        "The feature '{{ importer }}' imports '{{ target }}', which its app's feature-order.json " +
        'does not list. Add the feature to the order, after every feature it imports. See ' +
        `'${FeatureImportsPage}'.`,
    },
    schema: [
      {
        items: { minLength: 1, type: 'string' },
        type: 'array',
        uniqueItems: true,
      },
    ],
    type: 'problem',
  },
};
