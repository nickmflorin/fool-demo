import { existsSync } from 'node:fs';
import { extname, join } from 'node:path';

import { unignoredExtensionsIn } from '@tooling/github/git';
import type { FencedBlock } from '@tooling/lib/markdown';
import { CodeLanguageExtensions, fencedSnippets, isCodeLanguage } from '@tooling/lib/markdown';
import {
  DesignUnit,
  DesignUnits,
  MainContextName,
  PlacementRules,
  PlanSurfaces,
  RuleCorpora,
  RuleCorpus,
} from '@tooling/monorepo/config/rules';
import type { ILibraryRule } from '@tooling/monorepo/model';
import {
  DesignDocumentWrite,
  fenceRulesFor,
  libraryEntries,
  Repository,
} from '@tooling/monorepo/model';

import type {
  DesignDocumentSelection,
  DocumentSignals,
  HeldRuleGroup,
  ReachingPath,
  RuleGroup,
  RuleReach,
  SurfaceReach,
} from './types.mts';

import {
  representativePaths,
  workspaceRepresentativePaths,
} from '../../../../context-budget/index.mts';

import { UnknownExtension } from './constants.mts';
import { documentSignals } from './signals.mts';
import { HeldGroupKind, SelectionScope } from './types.mts';

/**
 * Defines the stems of the {@link PlacementRules}, the rules that decide where a file goes and what
 * it is called.
 */
export const PlacementStems: ReadonlySet<string> = new Set<string>(PlacementRules);

const blockExtensionOf = ({ tag }: FencedBlock): string =>
  isCodeLanguage(tag) ? CodeLanguageExtensions[tag] : UnknownExtension;

interface IsHeldByUnitsOptions {
  readonly blockExtensions: ReadonlySet<string>;
  readonly namedPlacementStems: ReadonlySet<string>;
  readonly rule: ILibraryRule;
  readonly units: ReadonlySet<DesignUnit>;
}

/**
 * Reports whether a rule selected through a source holds a write that changes the given units.
 *
 * A file tree or a file listing in a design document settles where a file goes and what it is
 * called, so a placement rule that a named file or workspace selects holds a prose, tree or table
 * change as well as a code-block one, whether it is selected through the named group or the plan
 * tier.
 *
 * A code-block change does not hold on a rule scoped to languages none of the document's code
 * blocks is written in, because code in one language cannot break a rule about another.
 */
const isHeldByUnits = (
  kind: HeldGroupKind,
  { blockExtensions, namedPlacementStems, rule, units }: IsHeldByUnitsOptions,
): boolean => {
  const isReleased =
    units.has(DesignUnit.CodeBlock) &&
    !PlacementStems.has(rule.stem) &&
    rule.isForeignToCodeBlocks(blockExtensions);
  switch (kind) {
    case HeldGroupKind.CodeFences:
      return units.has(DesignUnit.CodeBlock);
    case HeldGroupKind.NamedFiles:
    case HeldGroupKind.NamedWorkspaces:
      return PlacementStems.has(rule.stem) || (units.has(DesignUnit.CodeBlock) && !isReleased);
    case HeldGroupKind.PlanTier:
      return isReleased
        ? [...units]
            .filter(unit => unit !== DesignUnit.CodeBlock)
            .some(unit => rule.bindsDesignUnitIn(new Set([unit])))
        : rule.bindsDesignUnitIn(units) || namedPlacementStems.has(rule.stem);
  }
};

const sourcesOf = (
  rules: readonly ILibraryRule[],
  reaches: readonly RuleReach[],
): (readonly [string, string])[] => {
  const firstSources = new Map(
    reaches
      .toReversed()
      .flatMap(reach => reach.rules.map((rule): [string, string] => [rule.stem, reach.source])),
  );
  return rules.flatMap(({ stem }) => {
    const source = firstSources.get(stem);
    return source === undefined ? [] : [[stem, source] as const];
  });
};

interface SignalPaths {
  /**
   * The files the document names only in prose where those select rules that hold nothing, and none
   * otherwise.
   */
  readonly mentioned: readonly string[];
  /**
   * The files the document names directly, less those in `mentioned`.
   */
  readonly named: readonly string[];
  /**
   * The representative paths of each workspace the document names.
   */
  readonly workspace: readonly ReachingPath[];
}

interface FullSignalPathsOptions {
  /**
   * The rules that attach on create or write to at least one glob.
   */
  readonly gated: readonly ILibraryRule[];
  readonly mentionedPaths: readonly string[];
  readonly root: string;
  readonly treePaths: readonly string[];
}

interface SignalPathsOptions extends FullSignalPathsOptions {
  readonly scope: SelectionScope;
}

const namedPathsOf = (
  signals: DocumentSignals,
  { mentionedPaths, treePaths }: Pick<FullSignalPathsOptions, 'mentionedPaths' | 'treePaths'>,
): Pick<SignalPaths, 'mentioned' | 'named'> => {
  const mentioned = new Set(mentionedPaths);
  return {
    mentioned: signals.paths.filter(path => mentioned.has(path)),
    named: [...new Set([...signals.paths.filter(path => !mentioned.has(path)), ...treePaths])],
  };
};

const fullSignalPaths = (
  signals: DocumentSignals,
  { gated, mentionedPaths, root, treePaths }: FullSignalPathsOptions,
): SignalPaths => {
  const corpusPaths = representativePaths(gated.map(entry => entry.scopedGlobs));
  return {
    ...namedPathsOf(signals, { mentionedPaths, treePaths }),
    workspace: signals.workspaces.flatMap(folder => {
      const extensions = unignoredExtensionsIn(join(root, folder));
      const owned = corpusPaths.filter(path => extensions.has(extname(path)));
      return workspaceRepresentativePaths(folder, {
        paths: owned.length === 0 ? corpusPaths : owned,
        root,
      }).map(path => ({ path, source: folder }));
    }),
  };
};

const signalPathsOf = (
  signals: DocumentSignals,
  { scope, ...options }: SignalPathsOptions,
): SignalPaths => {
  switch (scope) {
    case SelectionScope.Full:
      return fullSignalPaths(signals, options);
    case SelectionScope.Language:
    case SelectionScope.Tier:
      return { mentioned: [], named: [], workspace: [] };
  }
};

/**
 * Defines the checkout and the signals {@link designDocumentSelection} runs.
 */
export interface DesignDocumentSelectionOptions {
  readonly contextName?: string;
  /**
   * The files the signal text names only in prose, outside every code block and file tree, which
   * select rules into {@link DesignDocumentSelection.advised} rather than holding on them, as an
   * edit that mentions a file without sketching its code does. Every other file the signal text
   * names holds.
   */
  readonly mentionedPaths?: readonly string[];
  /**
   * The checkout whose library is selected from.
   */
  readonly root: string;
  readonly scope: SelectionScope;
  /**
   * The text whose paths, workspaces and code blocks select rules: what a write adds to the
   * document, which is the only part it can break. Where the option is omitted, the whole document
   * is the signal text.
   */
  readonly signalText?: string;
  /**
   * The files held by the file trees the write touches, named by the document although the text the
   * write adds carries no root line for them.
   */
  readonly treePaths?: readonly string[];
  /**
   * The units of the document the write changes, which decide the selected rules that hold it.
   *
   * @default new Set(DesignUnits)
   */
  readonly units?: ReadonlySet<DesignUnit>;
}

/**
 * Selects the rules that bind a design document: the plan tier, then the rules each of the
 * document's three signals makes concrete, less those a file named only in prose selects where
 * prose is advisory, which the selection lists apart as rules that hold nothing. Of the rules it
 * binds, a write is held only on those that reach a unit it changes.
 *
 * @param {string} text The document as the write leaves it.
 * @param {DesignDocumentSelectionOptions} options The checkout and the signals the scope runs.
 *
 * @returns {DesignDocumentSelection}
 *   The binding and the advised rules by source, the stems the write's units hold it on, what
 *   selected each held rule, and the gap where code names no target.
 */
export const designDocumentSelection = (
  text: string,
  {
    contextName = MainContextName,
    mentionedPaths = [],
    root,
    scope,
    signalText = text,
    treePaths = [],
    units = new Set(DesignUnits),
  }: DesignDocumentSelectionOptions,
): DesignDocumentSelection => {
  const entries = libraryEntries(root, { corpora: RuleCorpora })
    .filter(entry => entry.audienceIncludes(contextName))
    .toSorted((left, right) => left.stem.localeCompare(right.stem));

  const entriesOf = (rules: readonly ILibraryRule[]): ILibraryRule[] => {
    const stems = new Set(rules.map(rule => rule.stem));
    return entries.filter(entry => stems.has(entry.stem));
  };

  const gated = entries.filter(entry => entry.isCreateScoped);

  const rulesFor = (path: string): ILibraryRule[] => {
    const isCreating = !existsSync(join(root, path));
    return gated.filter(
      entry => entry.matches(path) && entry.attachment.attachesToWrite(isCreating),
    );
  };

  const signals = documentSignals(signalText, { repository: Repository.at(root) });
  const documented =
    signalText === text ? signals : documentSignals(text, { repository: Repository.at(root) });
  const paths = signalPathsOf(signals, { gated, mentionedPaths, root, scope, treePaths });
  const { planTier } = Repository.at(root).library(RuleCorpus.Committed);

  const surfaceReachesOf = (reaching: readonly ReachingPath[]): SurfaceReach[] =>
    PlanSurfaces.flatMap(surface => {
      const rules = entriesOf(planTier.surfaces[surface]);
      const first = reaching.find(({ path }) => rules.some(entry => entry.matches(path)));
      return first === undefined ? [] : [{ rules, source: first.source, surface }];
    });

  const asNamed = (path: string): ReachingPath => ({ path, source: path });

  const reachOf = ({ path, source }: ReachingPath): RuleReach => ({
    rules: rulesFor(path),
    source,
  });

  const named = paths.named.map(asNamed);
  const surfaceReaches = surfaceReachesOf([...named, ...paths.workspace]);
  const surfaces = new Set(surfaceReaches.map(({ surface }) => surface));
  const mentionedReaches = surfaceReachesOf(paths.mentioned.map(asNamed)).filter(
    ({ surface }) => !surfaces.has(surface),
  );
  const fileReaches = named.map(reachOf);
  const workspaceReaches = paths.workspace.map(reachOf);
  const namedPlacementStems = new Set(
    [...fileReaches, ...workspaceReaches].flatMap(({ rules }) =>
      rules.flatMap(entry => (PlacementStems.has(entry.stem) ? [entry.stem] : [])),
    ),
  );
  const seen = new Set<string>();

  const unseen = (candidates: readonly ILibraryRule[]): ILibraryRule[] => {
    const fresh = [
      ...new Map(
        candidates
          .filter(entry => !entry.isInFloor && !seen.has(entry.stem))
          .map(entry => [entry.stem, entry]),
      ).values(),
    ];
    for (const entry of fresh) {
      seen.add(entry.stem);
    }
    return fresh;
  };

  const fencedRulesOf = (): readonly ILibraryRule[] => {
    switch (scope) {
      case SelectionScope.Full:
      case SelectionScope.Language:
        return fenceRulesFor(entries, fencedSnippets(signalText));
      case SelectionScope.Tier:
        return [];
    }
  };

  const tierRules = unseen(
    entriesOf([...planTier.core, ...surfaceReaches.flatMap(({ rules }) => rules)]),
  );
  const fileRules = unseen(fileReaches.flatMap(({ rules }) => rules));
  const workspaceRules = unseen(workspaceReaches.flatMap(({ rules }) => rules));
  const groups: HeldRuleGroup[] = [
    {
      heading: 'The plan tier, which binds a design wherever it lands',
      kind: HeldGroupKind.PlanTier,
      rules: tierRules,
    },
    {
      heading: 'The files the document names',
      kind: HeldGroupKind.NamedFiles,
      rules: fileRules,
    },
    {
      heading: 'The workspaces the document names',
      kind: HeldGroupKind.NamedWorkspaces,
      rules: workspaceRules,
    },
    {
      heading: 'The code-fence languages the document carries',
      kind: HeldGroupKind.CodeFences,
      rules: unseen(fencedRulesOf()),
    },
  ];
  const advised: RuleGroup[] = [
    {
      heading: 'The plan tier the files named only in prose reach',
      rules: unseen(entriesOf(mentionedReaches.flatMap(({ rules }) => rules))),
    },
    {
      heading: 'The files the document names only in prose',
      rules: unseen(paths.mentioned.flatMap(rulesFor)),
    },
  ];

  const gapOf = (): DesignDocumentSelection['gap'] => {
    switch (scope) {
      case SelectionScope.Full:
      case SelectionScope.Language:
        return documented.paths.length === 0 && documented.workspaces.length === 0
          ? documented.languages
          : [];
      case SelectionScope.Tier:
        return [];
    }
  };

  const blockExtensions = new Set(DesignDocumentWrite.codeBlocksIn(text).map(blockExtensionOf));
  const held = new Set(
    groups.flatMap(group =>
      group.rules.flatMap(rule =>
        isHeldByUnits(group.kind, { blockExtensions, namedPlacementStems, rule, units })
          ? [rule.stem]
          : [],
      ),
    ),
  );
  return {
    advised: advised.filter(group => group.rules.length > 0),
    gap: gapOf(),
    groups: groups.filter(group => group.rules.length > 0),
    held,
    sources: new Map(
      [
        ...sourcesOf(tierRules, surfaceReaches),
        ...sourcesOf(fileRules, fileReaches),
        ...sourcesOf(workspaceRules, workspaceReaches),
      ].filter(([stem]) => held.has(stem)),
    ),
  };
};
