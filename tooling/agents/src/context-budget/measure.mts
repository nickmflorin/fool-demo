// What the rule corpus costs a session, measured. Limits are checked in evaluate.mts, and the
// measurements are recorded by `yarn context-budget:record`; nothing here reads the configuration
// or reaches a verdict.
//
// Capping the always-on set alone would miss where the tokens are, so several tiers are measured:
//
//   1. always-on: CLAUDE.md and every linked rule declaring no `paths`, loaded on every turn
//   2. universal: rules whose `paths` include `**/*`, attached on essentially any file touch
//   3. scoped: every other rule, attached when its globs match
//   4. per-file-type: always-on + universal + every rule matching one representative path,
//                      measured for each file type the corpus targets, reported as the maximum
//
// Summing the first three answers a question no session asks: a scoped rule attaches only when its
// globs match the file being edited, so the sum is an upper bound nothing has paid, and treating it
// as a cost makes a corpus growing sideways read as turns getting heavier. The per-file-type
// maximum is what the heaviest realistic turn costs and is the figure the limit is set from. The
// tier `total` stays as a growth backstop: it still notices a rule the per-type measurement cannot
// reach, and is deliberately slack.
//
// The rules naming `plan` are paid once, when a design document starts, so they have tiers of their
// own:
//
//   5. plan-tier: the tokens of every rule naming `plan`
//   6. plan-start: the per-turn floor plus the plan-tier rules the floor does not
//                              already hold
//   7. plan-start-with-signals: the plan start plus the most the write gate adds for one file type
//                              a document makes concrete
//
// The file types are derived from the corpus, never listed, so a rule declaring a glob for a type
// nothing targets today is measured the day it lands. Every `paths` glob splits into the directory
// it is rooted at and the pattern its last segment matches. A leaf becomes a filename by
// substituting a stem for a leading `*` and an extension for a trailing `.*`, the extensions being
// every `*.<ext>` glob the corpus declares. A wildcard stem (`*.spec.*`) composes with each
// extension; a literal stem (`eslint.config.*`) names one file. A directory glob naming no leaf
// pattern pairs with the extensions git tracks beneath it, so `apps/pantry-console/app/**` is
// measured as the `.tsx` a turn there reads; a directory tracking none, or one git cannot list, is
// measured on its own rules alone. Pairing every extension instead would report a `.tsx` component
// inside `.husky/` as the worst case, a bound on glob space rather than a turn anyone takes.
//
// Paths that attach the same rules collapse into one type, labelled by the shortest of them. A
// scoped rule that no representative path reaches is an error: the derivation has a gap and the
// maximum is silently low.
//
// A limit is optional, lives in context-budget.config.yaml with its reasoning beside it, and is set
// only for `plan-tier`. Crossing one is a prompt to ask whether the addition earns its place.
//
// Token counts are bytes/4. This corpus is dense technical markdown, so the approximation
// underestimates it, plausibly by 5–20%. The error is roughly constant for a stable content mix, so
// tier ratios, growth trends and breaches are detected identically, and a real tokenizer would cost
// a dependency or a network call for precision the generous limits do not need.
import { existsSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';

import { trackedFilesOrNull } from '@tooling/github/git';
import type { TierField } from '@tooling/monorepo/config/context-budget';
import { MeasurementField } from '@tooling/monorepo/config/context-budget';
import { PlanSurfaces, RuleCorpus, UniversalGlob } from '@tooling/monorepo/config/rules';
import type { ILibraryRule, IRepository } from '@tooling/monorepo/model';
import { LibraryRule, ruleMatcher } from '@tooling/monorepo/model';

import { findStems, readIndex } from '../rules/index.mts';

const BytesPerToken = 4;

const AnySegments = '**';

const ExtensionLeaf = /^\*\.[a-z]+$/;

const RepresentativeStem = 'module';

/**
 * Defines the extension substituted into the wildcard slot of a leaf whose stem is literal, such as
 * `eslint.config.*`.
 *
 * Unlike a qualifier leaf, a literal stem names one real file rather than a shape that composes
 * with every extension, so expanding it over the whole extension vocabulary would invent
 * `eslint.config.tsx` and report it as a type. Every such file in this repository is `.mjs`.
 */
const NamedModuleExtension = 'mjs';

/**
 * Converts a byte count to the estimated token count, at {@link BytesPerToken}.
 */
export const tokens = (bytes: number): number => Math.round(bytes / BytesPerToken);

/**
 * Defines one rule file as the measurement counts it.
 */
export interface RuleEntry {
  readonly bytes: number;
  readonly globs: readonly string[];
  readonly path: string;
}

/**
 * Defines what a turn touching one file type pays, and which rules it pays for.
 */
export interface FileTypeCost {
  readonly path: string;
  readonly rules: readonly RuleEntry[];
  readonly tokens: number;
}

/**
 * Defines everything one run of {@link measure} established about the corpus.
 */
export interface Measurement {
  /**
   * The rule files behind each tier, keyed by the tier they were sorted into.
   */
  readonly entries: Record<TierField, readonly RuleEntry[]>;
  /**
   * The tokens every turn pays before it reads a file: the always-on tier plus the universal one,
   * rounded once over their summed bytes rather than added as two rounded figures.
   */
  readonly perTurnTokens: number;
  /**
   * The rules naming `plan`, sorted by their `operations` rather than their globs: the tier is paid
   * once, when a design document starts, and not on a file read.
   */
  readonly planEntries: readonly Pick<RuleEntry, 'bytes' | 'path'>[];
  readonly tokens: Record<MeasurementField, number>;
  /**
   * The cost a turn touching each file type pays, heaviest first.
   */
  readonly types: readonly FileTypeCost[];
  /**
   * The scoped rules no representative path reached, which means the per-file-type maximum was
   * measured without them.
   */
  readonly unreached: readonly string[];
}

const sumBytes = (entries: readonly Pick<RuleEntry, 'bytes'>[]): number =>
  entries.reduce((running, entry) => running + entry.bytes, 0);

/**
 * Splits a glob into the directory it is rooted at and the pattern its last segment matches.
 *
 * A segment matching any depth is dropped from the directory because it also matches no segment at
 * all, which is what puts a rule globbed over `services/api/src` at that directory whether or not
 * it descends.
 */
const splitGlob = (glob: string): { directory: string; leaf: null | string } => {
  const segments = glob.split('/');
  const leaf = segments.at(-1);
  return {
    directory: segments
      .slice(0, -1)
      .filter(segment => segment !== AnySegments)
      .join('/'),
    leaf: leaf === undefined || leaf === AnySegments ? null : leaf,
  };
};

/**
 * Turns a glob leaf into a concrete filename by substituting {@link RepresentativeStem} for a
 * leading `*` and `extension` for a trailing `.*`.
 *
 * A `*` in any other position is dropped rather than substituted, because it is a suffix marker
 * over a name that is already concrete: `tsconfig*.json` becomes `tsconfig.json` and `.env*`
 * becomes `.env`, both of which the glob matches.
 */
const concretize = (leaf: string, extension: string): string => {
  let filename = '';
  for (let index = 0; index < leaf.length; index++) {
    const character = leaf[index];
    if (character !== '*') {
      filename += character;
    } else if (index === 0 && leaf[1] === '.') {
      filename += RepresentativeStem;
    } else if (index === leaf.length - 1 && leaf[index - 1] === '.') {
      filename += extension;
    }
  }
  return filename;
};

/**
 * Expands a leaf into the filenames it names.
 *
 * A leaf whose stem is a wildcard is a qualifier (`*.spec.*` describes a spec file at any
 * extension), so it yields one filename per extension the corpus declares. Any other leaf names a
 * single file.
 */
const filenamesFor = (leaf: string, extensions: readonly string[]): string[] =>
  leaf.startsWith('*') && leaf.endsWith('.*')
    ? extensions.map(extension => concretize(leaf, extension))
    : [concretize(leaf, NamedModuleExtension)];

/**
 * Defines a lookup answering the extensions, each with its leading dot, that a checkout carries
 * beneath a directory glob.
 */
export type CarriedExtensions = (directory: string) => ReadonlySet<string>;

/**
 * Defines how {@link representativePaths} pairs a directory glob naming no leaf.
 */
export interface RepresentativePathsOptions {
  /**
   * The extensions a checkout carries beneath such a directory, which keep only the pairs a file
   * there has.
   *
   * Where it is omitted, the directory pairs with every extension the corpus declares.
   */
  readonly carriedExtensions?: CarriedExtensions;
}

/**
 * Derives one concrete path per file type the corpus targets, from the globs themselves so that a
 * rule for a type nothing targets today is measured as soon as it lands.
 *
 * @param {readonly (readonly string[])[]} globSets
 *   Every scoped rule's `paths` list. The universal glob is dropped: it matches every path, so it
 *   would make every type look identical.
 * @param {RepresentativePathsOptions} [options] What a directory glob naming no leaf holds.
 *
 * @returns {string[]} The representative paths, sorted.
 */
export const representativePaths = (
  globSets: readonly (readonly string[])[],
  { carriedExtensions }: RepresentativePathsOptions = {},
): string[] => {
  const globs = [...new Set(globSets.flat())].filter(glob => glob !== UniversalGlob);
  const parts = globs.map(splitGlob);

  const leaves = [...new Set(parts.map(part => part.leaf).filter(leaf => leaf !== null))];
  const extensions = leaves
    .filter(leaf => ExtensionLeaf.test(leaf))
    .map(leaf => leaf.slice('*.'.length))
    .sort();
  const filenames = [...new Set(leaves.flatMap(leaf => filenamesFor(leaf, extensions)))].sort();

  const paths = new Set(filenames);
  for (const { directory, leaf } of parts) {
    if (!directory) {
      continue;
    }
    if (leaf === null) {
      const carried = carriedExtensions?.(directory);
      const paired =
        carried === undefined
          ? extensions
          : extensions.filter(extension => carried.has(`.${extension}`));
      if (paired.length === 0) {
        paths.add(`${directory}/${RepresentativeStem}`);
      }
      for (const extension of paired) {
        paths.add(`${directory}/${RepresentativeStem}.${extension}`);
      }
      continue;
    }
    const matchesLeaf = ruleMatcher(leaf);
    for (const filename of filenames.filter(candidate => matchesLeaf(candidate))) {
      paths.add(`${directory}/${filename}`);
    }
  }
  return [...paths].sort();
};

/**
 * Returns the extensions a checkout tracks beneath each directory glob, read from one listing of
 * the whole checkout. A tree git cannot list answers none for every directory.
 *
 * Tracked files alone are read, so an untracked file in one working tree cannot move a figure that
 * CI records from a clone.
 *
 * @param {string} root The checkout's root.
 *
 * @returns {CarriedExtensions} The lookup, which matches a wildcard segment in the directory.
 */
export const trackedExtensionsUnder = (root: string): CarriedExtensions => {
  const files = (trackedFilesOrNull(root) ?? []).map(file => ({
    extension: extname(file),
    file,
  }));
  return directory => {
    const beneath = ruleMatcher(`${directory}/${AnySegments}`);
    return new Set(
      files
        .filter(({ extension, file }) => extension !== '' && beneath(file))
        .map(({ extension }) => extension),
    );
  };
};

export interface WorkspaceRepresentativePathsOptions {
  /**
   * The representative paths of the whole corpus, as {@link representativePaths} derives them.
   */
  readonly paths: readonly string[];
  /**
   * The repository root, whose top-level entries tell a path rooted elsewhere from one that is not.
   */
  readonly root: string;
}

/**
 * Places the corpus's representative paths inside one workspace, for a design document that names
 * the workspace without naming a file in it.
 *
 * @param {string} folder The workspace's folder, relative to the repository root.
 * @param {WorkspaceRepresentativePathsOptions} options The corpus's paths and the repository root.
 *
 * @returns {string[]} The workspace's representative paths, sorted.
 */
export const workspaceRepresentativePaths = (
  folder: string,
  { paths, root }: WorkspaceRepresentativePathsOptions,
): string[] => {
  const prefix = `${folder}/`;
  return [
    ...new Set(
      paths.flatMap(path => {
        if (path.startsWith(prefix)) {
          return [path];
        }
        const slash = path.indexOf('/');
        return slash !== -1 && existsSync(join(root, path.slice(0, slash)))
          ? []
          : [`${prefix}${path}`];
      }),
    ),
  ].sort();
};

const entryOf = (rule: ILibraryRule): RuleEntry => ({
  bytes: rule.bytes,
  globs: rule.scopedGlobs,
  path: rule.path,
});

const initialSeed = (repoRoot: string): Record<TierField, RuleEntry[]> => {
  const claudeMd = join(repoRoot, 'CLAUDE.md');
  return {
    [MeasurementField.AlwaysOn]: existsSync(claudeMd)
      ? [{ bytes: statSync(claudeMd).size, globs: [], path: 'CLAUDE.md' }]
      : [],
    [MeasurementField.Scoped]: [],
    [MeasurementField.Universal]: [],
  };
};

interface WorstSignalBytesOptions {
  /**
   * The extensions the checkout tracks beneath a directory glob naming no leaf.
   */
  readonly carriedExtensions: CarriedExtensions;
  /**
   * The rule paths already counted in the floor or the plan tier.
   */
  readonly paid: ReadonlySet<string>;
}

/**
 * Measures the most the write gate's selection adds to a design document, over the representative
 * file types.
 *
 * @param {string} repoRoot The repository root.
 * @param {WorstSignalBytesOptions} options The checkout's extensions and the rules already paid.
 *
 * @returns {number} The heaviest file type's selection, in bytes.
 */
const worstSignalBytes = (
  repoRoot: string,
  { carriedExtensions, paid }: WorstSignalBytesOptions,
): number => {
  const rules = findStems('rules', repoRoot)
    .stems.map(stem => LibraryRule.at(repoRoot, { corpus: RuleCorpus.Committed, stem }))
    .filter(rule => rule.isCreateScoped && !paid.has(rule.path));
  return Math.max(
    0,
    ...representativePaths(
      rules.map(rule => rule.scopedGlobs),
      { carriedExtensions },
    ).map(path => sumBytes(rules.filter(rule => rule.matches(path)))),
  );
};

/**
 * Measures every tier of the corpus, and the per-file-type maximum across it.
 *
 * {@link findStems} and {@link readIndex} skip `index.md` navigation pages and gitignored `.local.`
 * per-developer files, because counting local files would make a developer's checkout and CI
 * disagree on the budget.
 *
 * Only a rule the index links is measured, because Claude Code loads the rules under
 * `.claude/rules/` and nothing else: a library rule with no link there, such as a write-only rule
 * or a review lens, costs a session nothing until a hook or the bundler hands it over. The link
 * decides rather than the rule's `operations`, because a comparison measures another commit's tree
 * too, whose rules may predate that key while its index still says what the harness loaded there.
 */
export const measure = (repository: IRepository): Measurement => {
  const { entries: linked } = readIndex(repository);
  const linkedRules = findStems('rules', repository.root)
    .stems.filter(stem => linked.has(stem))
    .map(stem => LibraryRule.at(repository.root, { corpus: RuleCorpus.Committed, stem }));
  const entries = linkedRules.reduce((tiers, rule) => {
    tiers[rule.frontMatter.budgetTier].push(entryOf(rule));
    return tiers;
  }, initialSeed(repository.root));
  const scopedRules = linkedRules.filter(
    rule => rule.frontMatter.budgetTier === MeasurementField.Scoped,
  );

  const perTurnBytes =
    sumBytes(entries[MeasurementField.AlwaysOn]) + sumBytes(entries[MeasurementField.Universal]);

  const carriedExtensions = trackedExtensionsUnder(repository.root);
  const attached = new Set<string>();
  const byAttachment = new Map<string, FileTypeCost>();
  for (const path of representativePaths(
    scopedRules.map(rule => rule.scopedGlobs),
    { carriedExtensions },
  )) {
    const rules = scopedRules.filter(rule => rule.attachesTo(path)).map(entryOf);
    for (const rule of rules) {
      attached.add(rule.path);
    }

    const signature = rules.map(rule => rule.path).join('\n');
    const existing = byAttachment.get(signature);
    if (existing === undefined || path.length < existing.path.length) {
      byAttachment.set(signature, { path, rules, tokens: tokens(perTurnBytes + sumBytes(rules)) });
    }
  }

  const types = [...byAttachment.values()].sort(
    (left, right) => right.tokens - left.tokens || left.path.localeCompare(right.path),
  );

  const heaviest = types.at(0);

  const { planTier } = repository.library(RuleCorpus.Committed);
  const planEntries: Measurement['planEntries'] = [
    planTier.core,
    ...PlanSurfaces.map(surface => planTier.surfaces[surface]),
  ].flatMap(group => group.map(({ bytes, path }) => ({ bytes, path })));
  const floorPaths = new Set(
    [...entries[MeasurementField.AlwaysOn], ...entries[MeasurementField.Universal]].map(
      entry => entry.path,
    ),
  );
  const planEntriesBeyondFloor = planEntries.filter(entry => !floorPaths.has(entry.path));
  const planStartBytes = perTurnBytes + sumBytes(planEntriesBeyondFloor);
  return {
    entries,
    perTurnTokens: tokens(perTurnBytes),
    planEntries,
    tokens: {
      [MeasurementField.AlwaysOn]: tokens(sumBytes(entries[MeasurementField.AlwaysOn])),
      [MeasurementField.PerFileType]:
        heaviest === undefined ? tokens(perTurnBytes) : heaviest.tokens,
      [MeasurementField.PlanStart]: tokens(planStartBytes),
      [MeasurementField.PlanStartWithSignals]: tokens(
        planStartBytes +
          worstSignalBytes(repository.root, {
            carriedExtensions,
            paid: new Set([...floorPaths, ...planEntries.map(e => e.path)]),
          }),
      ),
      [MeasurementField.PlanTier]: tokens(sumBytes(planEntries)),
      [MeasurementField.Scoped]: tokens(sumBytes(entries[MeasurementField.Scoped])),
      [MeasurementField.Total]: tokens(perTurnBytes + sumBytes(entries[MeasurementField.Scoped])),
      [MeasurementField.Universal]: tokens(sumBytes(entries[MeasurementField.Universal])),
    },
    types,
    unreached: entries[MeasurementField.Scoped]
      .filter(entry => !attached.has(entry.path))
      .map(entry => entry.path),
  };
};
