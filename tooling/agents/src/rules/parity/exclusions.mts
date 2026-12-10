import { trackedFiles } from '@tooling/github/git';
import { Paths } from '@tooling/monorepo/config/paths';
import {
  PathToken,
  PathTokenExpansions,
  RuleCorpus,
  RuleFrontMatterKey,
} from '@tooling/monorepo/config/rules';
import type { ILibraryRule } from '@tooling/monorepo/model';
import {
  findStems,
  LibraryRule,
  RuleFrontMatter,
  ruleMatcher,
  RuleTreeKeys,
  RuleTrees,
} from '@tooling/monorepo/model';

const libraryRulesOf = (repoRoot: string, corpus: RuleCorpus): LibraryRule[] =>
  findStems('rules', repoRoot, corpus).stems.map(stem =>
    LibraryRule.at(repoRoot, { corpus, stem }),
  );

const unknownTokenGlobsOf = (rule: ILibraryRule): ReadonlySet<string> =>
  new Set(rule.frontMatter.pathTokens.unknownTokens.map(({ glob }) => glob));

/**
 * Reports every tracked file in the rule trees that carries the local marker.
 *
 * @param {string} repoRoot The repository root.
 *
 * @returns {string[]} One error per such file.
 */
export const trackedLocalFiles = (repoRoot: string): string[] =>
  trackedFiles(
    repoRoot,
    [...RuleTreeKeys.map(tree => RuleTrees[tree].dir), Paths.rules.path].map(
      dir => `:(glob)${dir}/**/*.local.*`,
    ),
  ).map(
    path =>
      `${path}: carries the local marker and git tracks it, so neither corpus checks it — drop ` +
      'the marker, or stop tracking it',
  );

/**
 * Builds the predicate that judges a glob as a rule's frontmatter writes it, true when any of its
 * expansions matches a tracked file.
 *
 * A glob naming a token is judged as written rather than per expansion: `'src/*.<js-ts>'` is live
 * while one script extension has a file, so a set that names an extension the repository does not
 * use yet is not an error.
 *
 * @param {string} repoRoot The repository root.
 *
 * @returns {(glob: string) => boolean} The predicate, which reads the tracked files once.
 */
const trackedGlobMatcher = (repoRoot: string): ((glob: string) => boolean) => {
  const tracked = trackedFiles(repoRoot);
  const matchedByGlob = new Map<string, boolean>();

  const matchesExpanded = (expanded: string): boolean => {
    const known = matchedByGlob.get(expanded);
    if (known !== undefined) {
      return known;
    }
    const isMatch = ruleMatcher(expanded);
    const matched = tracked.some(file => isMatch(file));
    matchedByGlob.set(expanded, matched);
    return matched;
  };
  return glob => RuleFrontMatter.expandGlob(glob).some(matchesExpanded);
};

/**
 * Reports every library rule whose `excludePaths` subtracts nothing as written: a key no glob could
 * be read from, a key on a rule declaring no `paths`, and a glob no tracked file matches.
 *
 * A glob naming a token is judged as written rather than per expansion: `'*.test.<js-ts>'`
 * subtracts what it should while no `.test.cjs` file exists. A glob naming an undeclared token is
 * left to {@link validate}, which names the token.
 *
 * @param {string} repoRoot The repository root.
 * @param {RuleCorpus} [corpus] The corpus whose rules are checked.
 *
 * @returns {string[]} One error per defect, in library order.
 */
export const exclusionErrors = (
  repoRoot: string,
  corpus: RuleCorpus = RuleCorpus.Committed,
): string[] => {
  const rules = libraryRulesOf(repoRoot, corpus);
  if (!rules.some(rule => rule.frontMatter.declaredExcludePaths !== null)) {
    return [];
  }
  const matchesTracked = trackedGlobMatcher(repoRoot);
  return rules.flatMap(rule => {
    if (rule.frontMatter.declaredExcludePaths === null) {
      return [];
    }
    if (rule.frontMatter.declaredExcludePaths.length === 0) {
      return [
        `${rule.path}: declares "${rule.keyNameOf(RuleFrontMatterKey.ExcludePaths)}" but no ` +
          'glob could be read ' +
          'from it — the reader needs a list of strings, so a scalar, ' +
          'a mapping or a list holding a non-string reads as no globs at all',
      ];
    }
    if (rule.isAlwaysOn) {
      return [
        `${rule.path}: declares "${rule.keyNameOf(RuleFrontMatterKey.ExcludePaths)}" but no ` +
          '"paths", so it is ' +
          'always-on and no reader consults a path it could subtract from — declare the paths it ' +
          'narrows, or remove the key',
      ];
    }
    const unknownTokenGlobs = unknownTokenGlobsOf(rule);
    return rule.frontMatter.declaredExcludePaths
      .filter(glob => !unknownTokenGlobs.has(glob) && !matchesTracked(glob))
      .map(
        glob =>
          `${rule.path}: excludes "${glob}", which matches no tracked file, so it subtracts ` +
          'nothing — correct the glob, or remove it',
      );
  });
};

const SiblingExtensions: ReadonlySet<string> = new Set([
  ...PathTokenExpansions[PathToken.JsTs],
  ...PathTokenExpansions[PathToken.Stylesheet],
]);

const FinalExtension = /\.([a-z]+)$/;

/**
 * Keys a glob by what it names apart from a final extension one of the extension tokens declares,
 * so the hand-written siblings `'src/*.ts'` and `'src/*.mts'` share a key.
 *
 * A rule that attaches on read cannot name a token, so it writes an extension set out glob by glob,
 * and those siblings are judged together, as one token glob is.
 *
 * @param {string} glob A glob as a rule's frontmatter writes it.
 *
 * @returns {string} The glob with a declared final extension removed, or the glob unchanged.
 */
const extensionSiblingKey = (glob: string): string => {
  const extension = FinalExtension.exec(glob)?.at(1);
  return extension !== undefined && SiblingExtensions.has(extension)
    ? glob.slice(0, -extension.length)
    : glob;
};

/**
 * Reports every glob in a library rule's `paths` that matches no tracked file while another of the
 * rule's globs matches one, so a rule that lost one directory to a move, or widened to an extension
 * nothing uses, fails here.
 *
 * A rule none of whose globs matches a tracked file is not reported. The library keeps the rules
 * for kinds of workspace the repository does not hold yet, such as a React app, a NestJS service
 * and a UI package, and each of those attaches once the first such workspace is added.
 *
 * Globs that differ only in a final extension an extension token declares pass together while any
 * one of them matches, as a token glob does, so a written-out extension set is not an error for the
 * extension a directory does not use yet. A glob naming an undeclared token is left to
 * {@link validate}, which names the token.
 *
 * @param {string} repoRoot The repository root.
 * @param {RuleCorpus} [corpus] The corpus whose rules are checked.
 *
 * @returns {string[]} One error per glob, in library order.
 */
export const unmatchedPathErrors = (
  repoRoot: string,
  corpus: RuleCorpus = RuleCorpus.Committed,
): string[] => {
  const rules = libraryRulesOf(repoRoot, corpus);
  if (!rules.some(rule => rule.frontMatter.declaredPaths !== null)) {
    return [];
  }
  const matchesTracked = trackedGlobMatcher(repoRoot);
  return rules.flatMap(rule => {
    if (rule.frontMatter.declaredPaths === null) {
      return [];
    }
    const unknownTokenGlobs = unknownTokenGlobsOf(rule);
    const checked = rule.frontMatter.declaredPaths.filter(glob => !unknownTokenGlobs.has(glob));
    const liveKeys = new Set(checked.filter(matchesTracked).map(extensionSiblingKey));
    if (liveKeys.size === 0) {
      return [];
    }
    return checked
      .filter(glob => !liveKeys.has(extensionSiblingKey(glob)))
      .map(
        glob =>
          `${rule.path}: attaches to "${glob}", which matches no tracked file, so that glob ` +
          'reaches nothing; correct the glob, or remove it',
      );
  });
};

/**
 * Reports every library rule whose `anticipates` is not what the key is for: a glob that also sits
 * in `paths`, and a glob that matches a tracked file.
 *
 * The key holds the globs a rule attaches to that may match no tracked file on purpose, so a glob
 * that matches one belongs in `paths`, where {@link unmatchedPathErrors} keeps it honest, and a
 * glob in both keys says the same thing twice. A glob naming a token is judged as written rather
 * than per expansion, as {@link exclusionErrors} judges one. A glob naming an undeclared token is
 * left to {@link validate}, which names the token.
 *
 * @param {string} repoRoot The repository root.
 * @param {RuleCorpus} [corpus] The corpus whose rules are checked.
 *
 * @returns {string[]} One error per defect, in library order.
 */
export const anticipationErrors = (
  repoRoot: string,
  corpus: RuleCorpus = RuleCorpus.Committed,
): string[] => {
  const rules = libraryRulesOf(repoRoot, corpus);
  if (!rules.some(rule => rule.frontMatter.declaredAnticipates !== null)) {
    return [];
  }
  const matchesTracked = trackedGlobMatcher(repoRoot);
  return rules.flatMap(rule => {
    if (rule.frontMatter.declaredAnticipates === null) {
      return [];
    }
    const overlapping = new Set(rule.frontMatter.pathTokens.anticipatesOverlappingPaths);
    const unknownTokenGlobs = unknownTokenGlobsOf(rule);
    return rule.frontMatter.declaredAnticipates.flatMap(glob => {
      if (overlapping.has(glob)) {
        return [
          `${rule.path}: lists "${glob}" under both "paths" and ` +
            `"${rule.keyNameOf(RuleFrontMatterKey.Anticipates)}" — a glob belongs to one of the ` +
            'two',
        ];
      }
      return !unknownTokenGlobs.has(glob) && matchesTracked(glob)
        ? [
            `${rule.path}: anticipates "${glob}", which matches a tracked file, so it belongs in ` +
              '"paths" — move it there',
          ]
        : [];
    });
  });
};
