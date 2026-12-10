import type { RuleCorpus } from '@tooling/monorepo/config/rules';
import type {
  ILibraryRule,
  IRepository,
  IRuleFile,
  RuleTreeKey,
  TreeStems,
} from '@tooling/monorepo/model';
import {
  findStems,
  LibraryRule,
  Repository,
  RuleTreeKeys,
  RuleTrees,
} from '@tooling/monorepo/model';

/**
 * Defines what separates one corpus's contract from the other's.
 */
export interface CorpusSpec {
  /**
   * Whether every repository path a rule's prose names is required to exist.
   */
  readonly checksReferences: boolean;
  /**
   * Whether every rule has a wiki page, named by its parity comment and pinned by digest.
   */
  readonly twinned: boolean;
}

/**
 * Defines each corpus's contract, keyed by the corpus.
 *
 * A local rule has no wiki page, because nothing outside one machine reads it. Its references are
 * checked where a committed rule's are not, because nothing reviews a local rule, so a path that
 * moves out from under one is found here or not at all.
 */
const CorpusSpecs: Readonly<Record<RuleCorpus, CorpusSpec>> = {
  committed: { checksReferences: false, twinned: true },
  local: { checksReferences: true, twinned: false },
};

/**
 * Defines the corpus a parity run reads: the stems each tree holds and the rule files read, parsed
 * and split once, so each invariant shares them rather than re-reading every file.
 */
export interface ParityContext {
  /**
   * Every stem any tree holds, sorted.
   */
  readonly allStems: readonly string[];
  /**
   * The corpus under check.
   */
  readonly corpus: RuleCorpus;
  /**
   * The stems each tree holds.
   */
  readonly found: Readonly<Record<RuleTreeKey, Set<string>>>;
  /**
   * One error per file a tree holds under the wrong suffix.
   */
  readonly malformedErrors: readonly string[];
  /**
   * Reads and parses one rule-tree member, once, a library member as its {@link LibraryRule}.
   */
  readonly parsedFor: (tree: RuleTreeKey, stem: string) => IRuleFile;
  /**
   * The repository root the trees sit under.
   */
  readonly repository: IRepository;
  /**
   * Reads one library rule, once, for a stem the library holds.
   */
  readonly ruleFor: (stem: string) => ILibraryRule;
  /**
   * The contract the corpus is held to.
   */
  readonly spec: CorpusSpec;
}

/**
 * Walks every tree of a corpus under a repository root and prepares the shared reads that each
 * invariant of a parity run draws on.
 *
 * @param {string} repoRoot The repository root.
 * @param {RuleCorpus} corpus The corpus whose rules are checked.
 *
 * @returns {ParityContext} The stems found, the malformed files, and the caches.
 */
export const parityContextOf = (repoRoot: string, corpus: RuleCorpus): ParityContext => {
  const listings: Readonly<Record<RuleTreeKey, TreeStems>> = {
    instructions: findStems('instructions', repoRoot, corpus),
    rules: findStems('rules', repoRoot, corpus),
    wiki: CorpusSpecs[corpus].twinned
      ? findStems('wiki', repoRoot, corpus)
      : { malformed: [], stems: [] },
  };
  const found: Readonly<Record<RuleTreeKey, Set<string>>> = {
    instructions: new Set(listings.instructions.stems),
    rules: new Set(listings.rules.stems),
    wiki: new Set(listings.wiki.stems),
  };

  const allStems = [...new Set(RuleTreeKeys.flatMap(tree => [...found[tree]]))].sort();

  const rulesByStem = new Map<string, ILibraryRule>();

  /* Every caller walks stems the library holds, so the rule file is always there to read. */
  const ruleFor = (stem: string): ILibraryRule => {
    const cached = rulesByStem.get(stem);
    if (cached !== undefined) {
      return cached;
    }
    const rule = LibraryRule.at(repoRoot, { corpus, stem });
    rulesByStem.set(stem, rule);
    return rule;
  };

  const parsedFor = (tree: RuleTreeKey, stem: string): IRuleFile => {
    switch (tree) {
      case 'instructions':
        return ruleFor(stem).mirrorFile;
      case 'rules':
        return ruleFor(stem);
      case 'wiki':
        return ruleFor(stem).wikiFile;
    }
  };
  return {
    allStems,
    corpus,
    found,
    malformedErrors: RuleTreeKeys.flatMap(tree =>
      listings[tree].malformed.map(
        path =>
          `${RuleTrees[tree].dir}/${path}: does not end in "${RuleTrees[tree].suffix}", so the ` +
          `tree will never attach it`,
      ),
    ),
    parsedFor,
    repository: Repository.at(repoRoot),
    ruleFor,
    spec: CorpusSpecs[corpus],
  };
};
