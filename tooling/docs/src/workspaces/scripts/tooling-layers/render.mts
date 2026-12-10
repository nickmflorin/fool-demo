import {
  ProductScriptPackages,
  RootConfigPackages,
  RootConfigTypeSurfaces,
  ToolchainPackages,
} from '@tooling/eslint/constants';
import type { IPackageJsonDependencies, IWorkspace } from '@tooling/monorepo/model';
import type { ListingWorkspace } from '@tooling/monorepo/workspaces';
import { admittedMembersOf, cycleOf, rankedMembersOf } from '@tooling/monorepo/workspaces';

const ListFormat = new Intl.ListFormat('en-GB', { type: 'conjunction' });

/**
 * Defines a workspace as the dependents graph places it.
 */
export interface GraphPackage {
  /**
   * The members it declares in its `dependencies` block.
   */
  readonly dependencies: readonly string[];
  /**
   * The members its `workspace.dependents` allows to depend on it.
   */
  readonly dependents: readonly string[];
  /**
   * The length of the longest chain of allowed edges leading to it, which is the layer it draws in.
   */
  readonly layer: number;
  readonly name: string;
}

/**
 * Defines a workspace as far as the dependents graph reads it, a slice of `IWorkspace` so a
 * workspace is passed as it is.
 */
export type GraphWorkspace = ListingWorkspace &
  Pick<IWorkspace, 'isTooling'> & {
    readonly dependencies: Pick<IPackageJsonDependencies, 'runtime'>;
  };

/**
 * Defines the workspaces a dependents graph draws, and the ones it cannot place.
 */
export interface DependentsMap {
  /**
   * One line per workspace whose `workspace.dependents` is absent or invalid, or per cycle the
   * lists allow.
   */
  readonly defects: readonly string[];
  /**
   * Every placed workspace, by layer and then by name.
   */
  readonly packages: readonly GraphPackage[];
}

/**
 * Reads the dependents graph of the tooling packages out of the workspace manifests.
 *
 * @param {readonly GraphWorkspace[]} workspaces Every workspace the root manifest declares.
 *
 * @returns {DependentsMap}
 *   The tooling packages placed in their layers, and a defect for each one whose dependents are
 *   absent or invalid, or for a cycle among them.
 */
export const dependentsMapOf = (workspaces: readonly GraphWorkspace[]): DependentsMap => {
  const tooling = workspaces.filter(workspace => workspace.isTooling);
  const names = new Set(tooling.map(workspace => workspace.name));
  const admitted = new Map(
    admittedMembersOf(workspaces).map(member => [member.name, member.dependents]),
  );
  const defects: string[] = [];
  const members = tooling.flatMap(workspace => {
    const dependents = admitted.get(workspace.name);
    if (dependents === undefined) {
      defects.push(
        `${workspace.name}: a tooling package lists the workspaces allowed to depend on it as ` +
          'workspace.dependents, and declares no valid list, so the graph cannot place it',
      );
      return [];
    }
    return [
      {
        dependents: dependents.filter(name => names.has(name)),
        name: workspace.name,
        runtimeDependencies: workspace.dependencies.runtime.filter(name => names.has(name)),
      },
    ];
  });
  const cycle = cycleOf(members);
  if (cycle !== null) {
    return {
      defects: [...defects, `workspace.dependents allows a cycle, ${cycle.join(' → ')}`],
      packages: [],
    };
  }
  const packages = rankedMembersOf(members).map(member => ({
    dependencies: member.runtimeDependencies,
    dependents: member.dependents,
    layer: member.rank,
    name: member.name,
  }));
  packages.sort((a, b) => a.layer - b.layer || a.name.localeCompare(b.name));
  return { defects, packages };
};

const layersOf = (packages: readonly GraphPackage[]): number[] =>
  [...new Set(packages.map(entry => entry.layer))].sort((a, b) => a - b);

const nodeIdOf = (name: string): string => name.replace(/^@/, '').replaceAll(/[^a-z0-9]/gi, '_');

/**
 * Renders the graph: one subgraph per layer, and an arrow from each package to every package it
 * allows to depend on it, solid where the dependent declares it in `dependencies` and dashed where
 * it does not.
 *
 * @param {readonly GraphPackage[]} packages The placed packages.
 *
 * @returns {string[]} The fenced Mermaid block, one line per entry.
 */
export const renderDependentsDiagram = (packages: readonly GraphPackage[]): string[] => {
  const subgraphs = layersOf(packages).flatMap(layer => [
    `  subgraph L${layer}["Layer ${layer}"]`,
    '    direction LR',
    ...packages
      .filter(entry => entry.layer === layer)
      .map(entry => `    ${nodeIdOf(entry.name)}["${entry.name}"]`),
    '  end',
  ]);
  const declared = new Set(
    packages.flatMap(entry => entry.dependencies.map(dependency => `${dependency} ${entry.name}`)),
  );
  const edges = packages.flatMap(entry =>
    entry.dependents.map(dependent => {
      const arrow = declared.has(`${entry.name} ${dependent}`) ? '-->' : '-.->';
      return `  ${nodeIdOf(entry.name)} ${arrow} ${nodeIdOf(dependent)}`;
    }),
  );
  return ['```mermaid', 'flowchart TB', ...subgraphs, '', ...edges, '```'];
};

const namesCell = (names: readonly string[], none: string): string =>
  names.length === 0 ? none : names.map(name => `\`${name}\``).join(', ');

const renderPackageTable = (packages: readonly GraphPackage[]): string[] => [
  '| Package | Layer | Depends on | May be depended on by |',
  '| --- | --- | --- | --- |',
  ...packages.map(
    entry =>
      `| \`${entry.name}\` | ${entry.layer} | ${namesCell(entry.dependencies, 'Nothing')} | ` +
      `${namesCell(entry.dependents, 'No tooling package')} |`,
  ),
];

const renderOutsideTable = (): string[] => {
  const productScripts = ListFormat.format(ProductScriptPackages.map(name => `\`${name}\``));
  const rootConfig = ListFormat.format(
    RootConfigPackages.filter(name => !ToolchainPackages.includes(name)).map(name => `\`${name}\``),
  );
  const rootConfigTypes = ListFormat.format(RootConfigTypeSurfaces.map(prefix => `\`${prefix}\``));
  return [
    '| Importer | May import |',
    '| --- | --- |',
    "| A tooling package's config files and scripts | The toolchain, whatever it lists |",
    "| A product workspace's config files | The toolchain |",
    `| A product workspace's scripts and tests | ${productScripts} |`,
    "| A product workspace's sources | No tooling package |",
    `| A config file outside every workspace | The toolchain, ${rootConfig}, and types alone ` +
      `from ${rootConfigTypes} |`,
    '| Any other file outside every workspace | No workspace |',
  ];
};

/**
 * Renders the tooling graph page, before Prettier lays it out.
 *
 * @param {readonly GraphPackage[]} packages The placed packages, by layer and then by name.
 *
 * @returns {string} The page's markdown.
 */
export const renderToolingLayers = (packages: readonly GraphPackage[]): string => {
  const toolchain = ListFormat.format(ToolchainPackages.map(name => `\`${name}\``));
  return [
    '<!-- GENERATED BY tooling/docs/src/workspaces/scripts/tooling-layers/exec.mts — DO NOT EDIT.',
    '     Run `yarn docs:layers` after changing the dependents or dependencies of a tooling ' +
      'manifest. -->',
    '',
    '# Tooling Layers',
    '',
    'Every tooling package, the tooling packages its manifest allows to depend on it as ' +
      '`workspace.dependents`, and the ones it depends on. Generated from the manifests, so a ' +
      'manifest that changes either list changes this page in the same commit or fails CI. What ' +
      'the list enforces is [Dependents](../../practices/monorepo/dependencies/dependents.md), ' +
      'and what it means for tooling is [Tooling ' +
      'Layers](../../practices/monorepo/dependencies/tooling-layers.md).',
    '',
    '## The Graph',
    '',
    'An arrow runs from a package to each package allowed to depend on it: solid where that ' +
      'package declares it in `dependencies`, and dashed where the dependency is allowed and not ' +
      'declared. A layer is derived rather than declared: a package that may depend on no other ' +
      'sits in layer 0, and every other one sits a layer past the highest package it may depend ' +
      'on.',
    '',
    ...renderDependentsDiagram(packages),
    '',
    '## What Each Package Depends On',
    '',
    ...renderPackageTable(packages),
    '',
    '## What Sits Outside the Graph',
    '',
    `The toolchain, ${toolchain}, is open to every tooling package's config files and scripts, ` +
      'whatever its own list admits, and the product workspaces follow lines of their own:',
    '',
    ...renderOutsideTable(),
    '',
  ].join('\n');
};
