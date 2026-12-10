import type { RuleTreeKey } from '../model/rules/trees.mts';

import { RuleId } from './generated/rule-ids.mts';

/**
 * Defines the checks the documentation is held to, in the order a run of several reports them.
 */
export const DocsChecks = ['trees', 'paths', 'symlinks', 'boundaries', 'axes', 'links'] as const;

export type DocsCheck = (typeof DocsChecks)[number];

/**
 * Defines the three prose copies that render the ESLint disable catalog: the rule and the trees it
 * is rendered in.
 *
 * The two rule-tree copies share one body. The wiki page argues the same substance and renders the
 * same two lists.
 */
export const CatalogCopies = {
  rule: RuleId.EslintDisables,
  trees: ['wiki', 'rules', 'instructions'],
} as const satisfies { readonly rule: string; readonly trees: readonly RuleTreeKey[] };

/**
 * Defines the label words that rule a code example in, each of which owes a `Disallowed` example
 * beside it.
 */
export const PositiveLabels = ['Best', 'Better', 'Correct', 'Justified', 'Preferred'] as const;

export type PositiveLabel = (typeof PositiveLabels)[number];

export const OffSetLabel = Object.freeze({
  Avoid: 'Avoid',
  Bad: 'Bad',
  Good: 'Good',
  Incorrect: 'Incorrect',
  Wrong: 'Wrong',
} as const);

export type OffSetLabel = (typeof OffSetLabel)[keyof typeof OffSetLabel];

/**
 * Defines the label words outside the set that authors reach for, each mapped to the label in the
 * set that replaces it.
 */
export const OffSetLabels = {
  [OffSetLabel.Avoid]: 'Disallowed',
  [OffSetLabel.Bad]: 'Disallowed',
  [OffSetLabel.Good]: 'Correct',
  [OffSetLabel.Incorrect]: 'Disallowed',
  [OffSetLabel.Wrong]: 'Disallowed',
} as const satisfies Readonly<Record<OffSetLabel, 'Correct' | 'Disallowed'>>;

/**
 * Defines the name of every condition a transitional region may expire on, as its marker spells it.
 */
export const TransitionalConditionId = Object.freeze({
  AliasCrossing: 'alias-crossing',
  ColocatedSpecs: 'colocated-specs',
  ContractHandWrittenEnums: 'contract-hand-written-enums',
  CookbookLegacyPlacement: 'cookbook-legacy-placement',
  EnvironmentAdoption: 'environment-adoption',
  KitchenLegacyPlacement: 'kitchen-legacy-placement',
  NestedComponentExports: 'nested-component-exports',
  PackageSuiteRelocation: 'package-suite-relocation',
  PantryConsoleLegacyPlacement: 'pantry-console-legacy-placement',
  UiBaseAuthIndependence: 'ui-base-auth-independence',
  UiBaseLocalizationLibraryIndependence: 'ui-base-localization-library-independence',
  UiBaseRouterIndependence: 'ui-base-router-independence',
  WorkspaceMigration: 'workspace-migration',
} as const);

export type TransitionalConditionId =
  (typeof TransitionalConditionId)[keyof typeof TransitionalConditionId];

/**
 * Defines the packages of the localization library that `@ui/base` stays free of, where an entry
 * ending `/*` names every package of its scope.
 */
export const UiBaseLocalizationLibraryPackages = [
  'intlayer',
  'react-intlayer',
  '@intlayer/*',
] as const;

/**
 * Defines every condition a transitional region may expire on, keyed by the name its marker uses,
 * with the sentence its expiry reports, stating what is true once the condition has arrived.
 *
 * A condition is named here only with a check that decides it has arrived, because a region whose
 * expiry nothing evaluates outlives the transition it describes with nothing to report it.
 */
export const TransitionalConditions = {
  [TransitionalConditionId.AliasCrossing]: {
    statement:
      'no workspace imports through an @/ alias that reaches another package, so the alias ' +
      'serves only the files that package generates',
  },
  [TransitionalConditionId.ColocatedSpecs]: {
    statement:
      'no yarn workspace holds a spec outside a tests directory, so every module reads its suite ' +
      'from one listing',
  },
  [TransitionalConditionId.ContractHandWrittenEnums]: {
    statement:
      'no file under packages/api-contract/src outside generated/ declares an enum other than ' +
      "the contract's own, so every enum of a set the api sends is generated from the schema",
  },
  [TransitionalConditionId.CookbookLegacyPlacement]: {
    statement:
      "the cookbook's app/lib holds no .server.ts module and its app/components holds no " +
      'hyphen-case component file',
  },
  [TransitionalConditionId.EnvironmentAdoption]: {
    statement:
      'no workspace outside tooling reads process.env in more than one production module, so ' +
      'every other read goes through the environment that module declares',
  },
  [TransitionalConditionId.KitchenLegacyPlacement]: {
    statement:
      "the kitchen's app/lib holds no .server.ts module, no module at its root and none of the " +
      'domain folders its legacy-placement rule lists',
  },
  [TransitionalConditionId.NestedComponentExports]: {
    statement:
      'every UI package exports its components under a key naming the directory they sit in, so ' +
      'an export key mirrors the path its target takes',
  },
  [TransitionalConditionId.PackageSuiteRelocation]: {
    statement:
      'no package keeps a tests directory under src, so every package suite sits beside it',
  },
  [TransitionalConditionId.PantryConsoleLegacyPlacement]: {
    statement:
      "the capture console's app/lib holds no .server.ts module, hook or context, and its " +
      'app/components holds no hyphen-case component file',
  },
  [TransitionalConditionId.UiBaseAuthIndependence]: {
    statement:
      '@ui/base holds no auth module and its manifest exports no auth subpath, ' +
      'so no consumer reads auth code from a UI package',
  },
  [TransitionalConditionId.UiBaseLocalizationLibraryIndependence]: {
    statement:
      `@ui/base declares no dependency on ${UiBaseLocalizationLibraryPackages.join(', ')} and no ` +
      'module in it imports any of them, so every consumer compiles the package without the ' +
      'library',
  },
  [TransitionalConditionId.UiBaseRouterIndependence]: {
    statement:
      '@ui/base declares no dependency on react-router and no module in it imports the router, ' +
      'so every consumer compiles the package without one',
  },
  [TransitionalConditionId.WorkspaceMigration]: {
    statement: 'every yarn workspace sits at its target path under its target name',
  },
} as const satisfies Record<TransitionalConditionId, { readonly statement: string }>;

/**
 * Defines the page that names the one external documentation site authoritative for each domain of
 * the stack.
 */
export const ExternalSourcesLedgerPath = 'docs/wiki/reference/external-sources.md';
