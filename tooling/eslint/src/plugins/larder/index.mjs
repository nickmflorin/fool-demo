import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { BarrelExportsOnlyRule } from './rules/barrel-exports-only.mjs';
import { BlankLineAroundDeclarationsRule } from './rules/blank-line-around-declarations.mjs';
import { NoExternalReferencesInSpecsRule } from './rules/external-references/no-external-references-in-specs.mjs';
import { NoExternalReferencesRule } from './rules/external-references/no-external-references.mjs';
import { FeatureImportOrderRule } from './rules/feature-import-order.mjs';
import { FiniteSetSwitchDefaultRule } from './rules/finite-set/finite-set-switch-default.mjs';
import { NoFiniteSetBranchingRule } from './rules/finite-set/no-finite-set-branching.mjs';
import { HookResultBindingRule } from './rules/hook-result-binding.mjs';
import { NoExternalModuleEntryImportsRule } from './rules/import-boundaries/no-external-module-entry-imports.mjs';
import { NoExternalPluginFolderImportsRule } from './rules/import-boundaries/no-external-plugin-folder-imports.mjs';
import { NoProductSourceToolingImportsRule } from './rules/import-boundaries/no-product-source-tooling-imports.mjs';
import { NoRelativeWorkspaceCrossingRule } from './rules/import-boundaries/no-relative-workspace-crossing.mjs';
import { NoRootImportsOfNonConfigWorkspacesRule } from './rules/import-boundaries/no-root-imports-of-non-config-workspaces.mjs';
import { NoToolingProductImportsRule } from './rules/import-boundaries/no-tooling-product-imports.mjs';
import { NoUiImportsOutsideBaseStarRule } from './rules/import-boundaries/no-ui-imports-outside-base-star.mjs';
import { NoUnlistedWorkspaceImportsRule } from './rules/import-boundaries/no-unlisted-workspace-imports.mjs';
import { LocalBindingCaseRule } from './rules/local-binding-case.mjs';
import { NoApiErrorBranchingRule } from './rules/no-api-error-branching.mjs';
import { NoBoundMemberOffCallRule } from './rules/no-bound-member-off-call.mjs';
import { NoDeprecatedImportsRule } from './rules/no-deprecated-imports.mjs';
import { NoDomainBoundaryCrossingRule } from './rules/no-domain-boundary-crossing.mjs';
import { NoDuplicateSwitchCaseBodiesRule } from './rules/no-duplicate-switch-case-bodies.mjs';
import { NoGeneratedEnumRedeclarationRule } from './rules/no-generated-enum-redeclaration.mjs';
import { NoHandWrittenContractEnumRule } from './rules/no-hand-written-contract-enum.mjs';
import { NoInterpolatedClassNamesRule } from './rules/no-interpolated-class-names.mjs';
import { NoIntlayerDependencyRule } from './rules/no-intlayer-dependency.mjs';
import { NoLucideElementsRule } from './rules/no-lucide-elements.mjs';
import { NoMemberAliasRule } from './rules/no-member-alias.mjs';
import { NoNeedlessDestructureRenameRule } from './rules/no-needless-destructure-rename.mjs';
import { NoProcessEnvRule } from './rules/no-process-env.mjs';
import { NoQueriesBoundaryCrossingRule } from './rules/no-queries-boundary-crossing.mjs';
import { NoReactRouterDependencyRule } from './rules/no-react-router-dependency.mjs';
import { NoRetiredUiImportsRule } from './rules/no-retired-ui-imports/rule.mjs';
import { NoRuntimeTypeOnlyImportRule } from './rules/no-runtime-type-only-import.mjs';
import { NoSubmittingAlertDialogActionRule } from './rules/no-submitting-alert-dialog-action.mjs';
import { NoUiBaseLoggerImportRule } from './rules/no-ui-base-logger-import.mjs';
import { NoUnsafeApiClientCallRule } from './rules/no-unsafe-api-client-call.mjs';
import { NoWholesaleModuleMocksRule } from './rules/no-wholesale-module-mocks.mjs';
import { OneHookPerFileRule } from './rules/one-hook-per-file.mjs';
import { TestsInRootRule } from './rules/tests-in-root.mjs';
import { NoUnknownDowncastingInSpecsRule } from './rules/unknown-downcasting/no-unknown-downcasting-in-specs.mjs';
import { NoUnknownDowncastingRule } from './rules/unknown-downcasting/no-unknown-downcasting.mjs';
import { sourceDigestOf } from './source-digest.mjs';

const require = createRequire(import.meta.url);

/**
 * Defines the plugin under which this repository publishes the ESLint rules it writes itself.
 *
 * Every other plugin the shared configuration registers is a third-party package, so this namespace
 * is the home of every rule authored here, whether the rule implements its own check or republishes
 * a rule ESLint already ships under a second id whose severity a workspace decides separately.
 *
 * ESLint serializes a plugin into its config hash as `namespace:name@version`, so the `version` is
 * a digest of the sources the rules read: with no version the plugin is a constant in that hash,
 * and an edited rule leaves every `.eslintcache` entry valid.
 */
export const LarderPlugin = {
  meta: {
    name: '@tooling/eslint',
    version: sourceDigestOf([
      fileURLToPath(new URL('../..', import.meta.url)),
      require.resolve('@tooling/monorepo/workspaces/dependents'),
      require.resolve('@tooling/monorepo/config/scopes'),
      dirname(require.resolve('@tooling/monorepo/model/feature-graph/order')),
    ]),
  },
  rules: {
    'barrel-exports-only': BarrelExportsOnlyRule,
    'blank-line-around-declarations': BlankLineAroundDeclarationsRule,
    'feature-import-order': FeatureImportOrderRule,
    'finite-set-switch-default': FiniteSetSwitchDefaultRule,
    'hook-result-binding': HookResultBindingRule,
    'local-binding-case': LocalBindingCaseRule,
    'no-api-error-branching': NoApiErrorBranchingRule,
    'no-bound-member-off-call': NoBoundMemberOffCallRule,
    'no-deprecated-imports': NoDeprecatedImportsRule,
    'no-domain-boundary-crossing': NoDomainBoundaryCrossingRule,
    'no-duplicate-switch-case-bodies': NoDuplicateSwitchCaseBodiesRule,
    'no-external-module-entry-imports': NoExternalModuleEntryImportsRule,
    'no-external-plugin-folder-imports': NoExternalPluginFolderImportsRule,
    'no-external-references': NoExternalReferencesRule,
    'no-external-references-in-specs': NoExternalReferencesInSpecsRule,
    'no-finite-set-branching': NoFiniteSetBranchingRule,
    'no-generated-enum-redeclaration': NoGeneratedEnumRedeclarationRule,
    'no-hand-written-contract-enum': NoHandWrittenContractEnumRule,
    'no-interpolated-class-names': NoInterpolatedClassNamesRule,
    'no-intlayer-dependency': NoIntlayerDependencyRule,
    'no-lucide-elements': NoLucideElementsRule,
    'no-member-alias': NoMemberAliasRule,
    'no-needless-destructure-rename': NoNeedlessDestructureRenameRule,
    'no-process-env': NoProcessEnvRule,
    'no-product-source-tooling-imports': NoProductSourceToolingImportsRule,
    'no-queries-boundary-crossing': NoQueriesBoundaryCrossingRule,
    'no-react-router-dependency': NoReactRouterDependencyRule,
    'no-relative-workspace-crossing': NoRelativeWorkspaceCrossingRule,
    'no-retired-ui-imports': NoRetiredUiImportsRule,
    'no-root-imports-of-non-config-workspaces': NoRootImportsOfNonConfigWorkspacesRule,
    'no-runtime-type-only-import': NoRuntimeTypeOnlyImportRule,
    'no-submitting-alert-dialog-action': NoSubmittingAlertDialogActionRule,
    'no-tooling-product-imports': NoToolingProductImportsRule,
    'no-ui-base-logger-import': NoUiBaseLoggerImportRule,
    'no-ui-imports-outside-base-star': NoUiImportsOutsideBaseStarRule,
    'no-unknown-downcasting': NoUnknownDowncastingRule,
    'no-unknown-downcasting-in-specs': NoUnknownDowncastingInSpecsRule,
    'no-unlisted-workspace-imports': NoUnlistedWorkspaceImportsRule,
    'no-unsafe-api-client-call': NoUnsafeApiClientCallRule,
    'no-wholesale-module-mocks': NoWholesaleModuleMocksRule,
    'one-hook-per-file': OneHookPerFileRule,
    'tests-in-root': TestsInRootRule,
  },
};
