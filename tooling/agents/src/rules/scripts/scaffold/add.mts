import { existsSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

import type { ClassificationCode } from '@tooling/monorepo/config/classifications';
import type { RuleOperation, RuleReviewer } from '@tooling/monorepo/config/rules';
import {
  ParityCounterpart,
  RegionAgent,
  ReviewFocusStem,
  RuleCorpus,
  RuleGenre,
  RuleOperations,
  RuleReviewers,
} from '@tooling/monorepo/config/rules';
import {
  ClassificationRegistry,
  isRegionAgent,
  LibraryRule,
  RuleFrontMatter,
  RuleStem,
  RuleTrees,
} from '@tooling/monorepo/model';

import { mirrorOf } from '../../mirror.mts';

/**
 * An {@link Error} that reports input the scaffolder refuses, which the command prints as its
 * verdict rather than as a crash.
 */
export class RuleScaffoldError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'RuleScaffoldError';
  }
}

/* Hyphen-case segments separated by single slashes, enforced as a security boundary: the stem
   reaches join(repoRoot, …) through RuleStem.paths, and matching it exactly forecloses `..`,
   absolute paths, backslashes and empty segments that would write outside the repository. */
const StemShape = /^[a-z0-9]+(-[a-z0-9]+)*(\/[a-z0-9]+(-[a-z0-9]+)*)*$/;

type AssertValidStem = (stem: unknown) => asserts stem is string;

const assertValidStem: AssertValidStem = stem => {
  if (typeof stem !== 'string' || !StemShape.test(stem)) {
    throw new RuleScaffoldError(
      `invalid stem '${String(stem)}' — a stem is hyphen-case segments separated by slashes, ` +
        "like 'code-quality/style/lookup-misses'",
    );
  }
};

const basenameOfStem = (stem: string): string => {
  const basename = stem.split('/').at(-1);
  /* istanbul ignore next -- split always yields one part */
  if (basename === undefined) {
    return stem;
  }
  return basename;
};

/**
 * Titles a stem's hyphen-case basename: `monorepo/guardrails/prettier` becomes `Prettier`.
 */
export const titleFromStem = (stem: string): string =>
  basenameOfStem(stem)
    .split('-')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');

/**
 * Renders the parity comment a library file carries, naming the one counterpart worth pointing at.
 *
 * @see {@link ParityCounterpart} for which counterpart that is, and why a member names one.
 */
const parityComment = (stem: string): string => {
  const { dir, suffix } = RuleTrees[ParityCounterpart.rules];
  return `<!-- Parity: keep in sync with ${dir}/${stem}${suffix} -->`;
};

/**
 * Narrows one `--glob` value to a pattern a rule file can declare.
 *
 * A caller reaches the function with whatever the command line handed it, so the check is what
 * makes the value a string rather than an annotation claiming it already was one.
 */
const isPattern = (glob: unknown): glob is string => typeof glob === 'string' && glob.trim() !== '';

/**
 * Defines what `validList` is told about the key a list-valued flag fills.
 */
interface ValidListOptions<T extends string> {
  /**
   * The values the key admits.
   */
  readonly allowed: readonly T[];
  /**
   * The flag the values arrived through, as an error names it.
   */
  readonly flag: string;
  /**
   * The message thrown when the flag is absent or yields no accepted values, where the key needs at
   * least one; where unset, an empty list is accepted.
   */
  readonly requiredMessage?: string;
}

/**
 * Narrows a comma-split flag to the values one list-valued key admits.
 *
 * @param {unknown} values The values supplied, or null where the flag was not given.
 * @param {ValidListOptions<T>} options
 *   The values the key admits, the flag they arrived through, and the message for a required key.
 *
 * @throws {RuleScaffoldError}
 *   If the flag was not given, a value is not one the key admits, or a required key accepts no
 *   value. An unknown value is reported ahead of a missing one.
 *
 * @returns {T[]} The values, each once, in the order given.
 */
const validList = <T extends string>(
  values: unknown,
  { allowed, flag, requiredMessage }: ValidListOptions<T>,
): T[] => {
  const isAllowed = (value: unknown): value is T => allowed.includes(value as T);
  const allowedValues = allowed.join(', ');
  if (!Array.isArray(values)) {
    throw new RuleScaffoldError(
      requiredMessage ??
        `add requires ${flag}, a comma-joined list drawn from ${allowedValues}, or '' for none`,
    );
  }
  const given: readonly unknown[] = values;
  const invalid = given.find(value => !isAllowed(value));
  if (invalid !== undefined) {
    const spelled = typeof invalid === 'string' ? invalid : JSON.stringify(invalid);
    throw new RuleScaffoldError(
      `${flag} names "${spelled}", which is not one — the values are ${allowed.join(', ')}`,
    );
  }
  const accepted = [...new Set(given.filter(isAllowed))];
  if (requiredMessage !== undefined && accepted.length === 0) {
    throw new RuleScaffoldError(requiredMessage);
  }
  return accepted;
};

/**
 * Resolves the operations a new rule at a stem declares.
 *
 * The lens directory decides the genre, so a lens loads on no operation whether or not
 * `--operations` said so, and every other rule names its own. Deriving the two from one input is
 * what stops `add` writing a set they disagree on, which `yarn rules:check` rejects.
 *
 * @param {string} stem The rule stem being scaffolded.
 * @param {unknown} operations The value supplied, or `null` where the flag was not given.
 *
 * @throws {RuleScaffoldError}
 *   If a rule outside the lens directory names no `--operations`, a value is not an operation,
 *   `create` sits beside `write`, or a lens names an operation.
 *
 * @returns {RuleOperation[]} The operations, empty for a rule that loads on none.
 */
const scaffoldedOperations = (stem: string, operations: unknown): RuleOperation[] => {
  if (RuleStem.of(stem).isLens) {
    if (Array.isArray(operations) && operations.length > 0) {
      throw new RuleScaffoldError(
        `--operations names ${operations.join(', ')}, but a lens under ${ReviewFocusStem}/ loads ` +
          'on no operation — omit --operations, or place the rule outside the lens directory',
      );
    }
    return [];
  }
  const declared = validList<RuleOperation>(operations, {
    allowed: RuleOperations,
    flag: '--operations',
  });
  if (declared.includes('create') && declared.includes('write')) {
    throw new RuleScaffoldError(
      '--operations names create beside write, but a rule naming write already attaches when a ' +
        'matching file is created',
    );
  }
  return declared;
};

/**
 * Defines what `add` is told about a new rule.
 *
 * Every field arrives from the command line, so each is checked rather than trusted.
 */
export interface AddOptions {
  /**
   * The registry nodes the rule is tagged with, or null where `--classification` was not given.
   *
   * The committed-rule validator rejects a rule with none, so `add` requires at least one.
   */
  readonly classification?: unknown;
  /**
   * The description the rule declares, or null where `--description` was not given.
   */
  readonly description: null | string;
  /**
   * The globs the rule skips even where `globs` matches, one per `--exclude`.
   */
  readonly excludes?: readonly unknown[];
  /**
   * The globs the rule attaches on, one per `--glob`.
   */
  readonly globs: readonly unknown[];
  /**
   * The agent a rule addressed to one alone is fenced for, or null for a shared rule.
   */
  readonly only?: null | string;
  /**
   * The operations the rule loads on, or null where `--operations` was not given.
   */
  readonly operations?: unknown;
  /**
   * The reviewers that apply the rule, written under `review`, or null where `--review` was not
   * given.
   */
  readonly review?: unknown;
}

const ClassificationRequiredMessage =
  'add requires --classification, a comma-joined list of registry nodes such as ' +
  'architecture.modules';

const WriteRequirementStub =
  '- **Authored requirement pending: replace this item with the first requirement.**';

const ParityCommentOf: Record<RuleGenre, (stem: string) => string> = {
  [RuleGenre.Lens]: () => '',
  [RuleGenre.Rule]: stem => `${parityComment(stem)}\n\n`,
};

/**
 * Writes every face of a new rule stem, refusing when any face already exists.
 *
 * @param {unknown} stem The rule stem, rejected unless it is hyphen-case segments.
 * @param {AddOptions} options What the rule declares.
 * @param {string} repoRoot The repository root the trees sit under.
 *
 * @throws {RuleScaffoldError}
 *   If a face already exists, the stem is not hyphen-case path segments, no glob is given, any glob
 *   or exclude is blank, the description is empty, the operations or the reviews are missing or
 *   name a value that is not one, a lens names an operation, the rule loads on nothing and no
 *   review applies it, the classifications are missing, empty or name a node outside the registry,
 *   or `only` names no agent.
 *
 * @returns {Promise<string[]>} The repository-relative paths written, index link included.
 */
export const add = async (
  stem: unknown,
  {
    classification = null,
    description,
    excludes = [],
    globs,
    only = null,
    operations = null,
    review = null,
  }: AddOptions,
  repoRoot: string,
): Promise<string[]> => {
  assertValidStem(stem);
  if (globs.length === 0) {
    throw new RuleScaffoldError('add requires at least one --glob');
  }
  if (only !== null && !isRegionAgent(only)) {
    throw new RuleScaffoldError(
      `--only takes an agent name: ${Object.values(RegionAgent).join(', ')}`,
    );
  }
  /* A missing flag value arrives here as undefined, and the library file would be written with a
     literal 'undefined' glob, a set that passes `yarn rules:check` while attaching to nothing.
     Filtering through the guard also makes the survivors strings. */
  const patterns = globs.filter(isPattern);
  if (patterns.length !== globs.length) {
    throw new RuleScaffoldError('every --glob requires a non-empty pattern value');
  }
  const exclusions = excludes.filter(isPattern);
  if (exclusions.length !== excludes.length) {
    throw new RuleScaffoldError('every --exclude requires a non-empty pattern value');
  }
  if (!description) {
    throw new RuleScaffoldError('add requires a --description');
  }
  const loadsOn = scaffoldedOperations(stem, operations);
  const reviewers = validList<RuleReviewer>(review, { allowed: RuleReviewers, flag: '--review' });
  if (loadsOn.length === 0 && reviewers.length === 0) {
    throw new RuleScaffoldError(
      'the rule loads on no operation and no review applies it, so nothing would ever read it — ' +
        'name --operations, --review, or both',
    );
  }
  const classifications = validList<ClassificationCode>(classification, {
    allowed: ClassificationRegistry.committed.codes,
    flag: '--classification',
    requiredMessage: ClassificationRequiredMessage,
  });
  const ruleStem = RuleStem.of(stem);

  const { index, library, mirror, wiki } = ruleStem.paths;
  const existing = [index, library, mirror, wiki].filter(path => existsSync(join(repoRoot, path)));
  if (existing.length > 0) {
    throw new RuleScaffoldError(`refusing to overwrite existing member(s): ${existing.join(', ')}`);
  }

  const title = titleFromStem(stem);
  const stub =
    `# ${title}\n\n_Stub — authored content pending; this rule set was scaffolded._\n` +
    (loadsOn.includes('write') ? `\n${WriteRequirementStub}\n` : '');
  /* A rule addressed to one agent alone is fenced whole, which leaves it no shared text, so the
     checker demands the mirror be absent and none is generated below. */
  const body = only === null ? stub : `<!-- only: ${only} -->\n${stub}<!-- /only -->\n`;

  const { text } = RuleFrontMatter.declaring({
    classifications,
    description,
    excludePaths: exclusions,
    operations: loadsOn,
    paths: patterns,
    reviewers,
    severity: ruleStem.defaultSeverity(patterns),
  });
  const location = { corpus: RuleCorpus.Committed, path: library, stem };
  const rule = LibraryRule.of(
    `---\n${text}\n---\n\n` + ParityCommentOf[ruleStem.genre](stem) + body,
    location,
  );
  const nested = LibraryRule.of(rule.nestedMarkdown, location);
  const requested = rule.operations.join(', ');
  const readBack = nested.operations.join(', ');
  const defects = [
    ...rule.reviewEngine.defects,
    ...nested.header.defects,
    ...(readBack === requested
      ? []
      : [
          `the nested header cannot declare the operations ${requested}; ` +
            `it reads back as ${readBack}`,
        ]),
  ];

  if (defects.length > 0) {
    throw new RuleScaffoldError(defects.join('; '));
  }

  const written: string[] = [];

  const write = (path: string, content: string): void => {
    mkdirSync(join(repoRoot, dirname(path)), { recursive: true });
    writeFileSync(join(repoRoot, path), content);
    written.push(path);
  };

  write(rule.path, rule.nestedMarkdown);

  if (rule.loadsOnRead) {
    const linkAbsolute = join(repoRoot, rule.indexPath);
    mkdirSync(dirname(linkAbsolute), { recursive: true });
    symlinkSync(relative(dirname(linkAbsolute), join(repoRoot, rule.path)), linkAbsolute);
    written.push(rule.indexPath);
  }

  /* The wiki page is born already reconciled, so a scaffolded set passes `yarn rules:check`
     unmodified. */
  if (rule.hasWikiPage) {
    write(
      rule.wikiPath,
      `${rule.syncMarker}\n\n# ${title}\n\n${description}\n\n## Content\n\n_Stub — authored ` +
        `content pending; this page was scaffolded._\n`,
    );
  }

  const generatedMirror = await mirrorOf(repoRoot, { corpus: RuleCorpus.Committed, stem });
  if (generatedMirror !== null) {
    write(generatedMirror.path, generatedMirror.content);
  }
  return written;
};
