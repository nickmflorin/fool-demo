/* Checks the rule library, its index and its two mirrors against each other, so a rule edited in
   one place can't quietly drift from the others.

     yarn rules:check    every rule, committed and local; a committed finding fails the run, and a
                         local one is reported beneath the verdict and fails nothing

   Every prescriptive rule has one source and three faces:

     .rule-library/<path>.md                  the source: one body, one frontmatter
     .claude/rules/<path>.md  ->  .rule-library/...   the index: a symlink, present for a rule that
                                                     attaches when a matching file is read
     .github/instructions/<path>.instructions.md     the Copilot mirror, generated from the source
     docs/wiki/practices/<path>.md                   the argued page, reconciled by digest; it may
                                                     sit at another stem and argue several rules

   The harness scans `.claude/rules/` and nothing else, so the index decides whether a rule is
   loaded on a read. A rule that only matters while writing keeps its body and loses its link, and a
   hook hands the agent the library path when a matching file is written.

   The invariants:

     1. Every library rule is argued on one wiki page, its own stem's or another's; every wiki page
        argues a rule or names the tool that enforces its convention; and every mirror has a
        library rule. A review lens, a file under `review-focus/`, is the one rule with no page. A
        rule whose every line is an agent-only region has no mirror, since the mirror would attach
        and say nothing, and neither does a rule no Copilot feature reads
     2. The library and the mirror carry identical bodies outside the library's agent-only regions,
        and only the library carries regions at all
     3. Their frontmatter agrees: the same globs in the same order, the same description, and the
        `excludeAgent` the library's `operations` and `review` map to
     4. Every library rule carries one `<!-- Parity: -->` comment naming the wiki page that argues
        it, and every mirror carries the generated marker naming the library file it was built from
     5. Every library rule declares a description and, where it declares `paths` at all, a glob list
        something can be read out of; the always-on tier is the absence of the key
     6. Every wiki page pins each library body it argues as last reconciled, with an unnamed
        Rule-sync pin for the rule at its own stem and one naming the stem for any other rule,
        whose Parity comment names the page back; it carries one pin per rule, every Enforced-by
        comment names a checker in the forms a rule's `enforced-by` entry takes, and no region
        marker
     7. Every rule declares `operations`, drawn from `read`, `write`, `create`, `plan` and `fence`,
        and `review`, drawn from `claude` and `copilot`, with no default for either; at least one of
        the two is non-empty unless a hook hands the rule to the agent, and a lens declares no
        operation and names its reviewers; a rule naming `fence` declares `paths`
     8. The index is sound: every entry under `.claude/rules/` is a symlink resolving into the
        library at the same relative path, every library rule that attaches on read has one, and no
        rule that opts out of read attachment does. A regular file there is what a Windows checkout
        without `core.symlinks` produces, and the harness would load it as a one-line rule
     9. For a local rule alone, every repository path its prose names outside its fenced examples
        exists
    10. The judgment a rule records behind its review list holds: a rule its checkers enforce
        completely names no reviewer, and every checker its
        `enforced-by` names is an ESLint rule some configuration enables or a script some manifest
        declares
    11. An `excludePaths` subtracts something: it is a readable block list, it sits beside `paths`,
        and each of its globs matches a tracked file
    12. An `anticipates` holds only globs that match no tracked file, none of them also in `paths`
    13. A committed rule nests `reviewers`, `classifications`, `severity` and `grounded-in` under
        `review`, and names at least one distinct registry classification, never an ancestor beside
        its descendant; a severity is a rung or a list of bands drawn from the registry's rungs, and
        only a lens declares `grounded-in`. A local rule may use only registry classifications

   Invariants 2, 3 and 8 are the substance. The index and the mirror are auto-attached by glob, so a
   divergence there is a behavioral defect: two assistants working the same file are handed
   different instructions, and nothing in either tool reports it.

   An agent-only region is the one place the two bodies may differ. A rule about a hook Claude Code
   runs is still a rule Copilot should read the rest of, so the paragraph one agent alone can act on
   is fenced:

     <!-- only: claude -->
     The `prefer-haiku-explore` hook enforces this in agent sessions.
     <!-- /only -->

   The fenced lines are dropped when the mirror is generated and before the bodies are compared, and
   the text outside every region is still held byte for byte. A region is never a place to keep a
   second copy of a rule.

   The wiki body is deliberately not compared. That tree argues why a convention exists while the
   rule states what to do, a difference of voice, not of substance. Only the library and its mirror,
   which are meant to be literal copies, are compared byte for byte.

   This must never fail open: a file the walk sees but cannot attach (wrong suffix, no frontmatter)
   is an error, never a silent skip.

   A `.local.`-marked file is one machine's rule: gitignored, and outside every invariant above, so
   the committed corpus skips it in every tree. The same run checks those files as a set of their
   own (frontmatter, operations, regions, their mirrors and index links, and every repository path
   their prose names), with the wiki page and its Rule-sync marker exempt. Their findings never fail
   the run, since a local rule binds one machine and a gate that blocked on it would hold work that
   never touched it. A tracked file carrying the marker is a committed error, since it would
   otherwise escape both. */
import { ReminderRuleIds, RuleCorpus } from '@tooling/monorepo/config/rules';
import { Repository, RuleLibrary, RuleStem } from '@tooling/monorepo/model';

import type { Enforcers } from './enforcers.mts';

import { parityContextOf } from './context.mts';
import {
  libraryFrontMatterErrors,
  operationErrors,
  reviewJudgmentErrors,
  scopeErrors,
  triggerErrors,
} from './declarations.mts';
import {
  anticipationErrors,
  exclusionErrors,
  trackedLocalFiles,
  unmatchedPathErrors,
} from './exclusions.mts';
import { indexErrors, referenceErrors } from './links.mts';
import { markerErrors, wikiPageErrors } from './markers.mts';
import { regionErrors, treeMembershipErrors } from './membership.mts';
import { mirrorPairErrors } from './pairs.mts';

/**
 * Defines the checker's verdict.
 */
export interface ParityReport {
  /**
   * One line per invariant a tree breaks, empty where the trees are in parity.
   */
  readonly errors: string[];
}

/**
 * Defines the parts of a validation run a caller may set apart from the root and the corpus.
 */
export interface ValidateOptions {
  /**
   * The ESLint rules some configuration enables and the scripts some manifest declares, which every
   * `enforced-by` entry and every page's `Enforced-by` comment is verified against; where absent,
   * neither is verified.
   */
  readonly enforcers?: Enforcers;
  /**
   * The library rules a hook hands to the agent at the moment they apply, as paths from the
   * repository root, which may load on no operation and sit in no review.
   *
   * @default The library paths of the rules {@link ReminderRuleIds} lists.
   */
  readonly hookDelivered?: ReadonlySet<string>;
}

/**
 * Checks every invariant across the trees under a repository root.
 *
 * The root is a parameter so the tests can point this at a fixture: an end-to-end assertion that
 * only ever says "the real trees are clean" is satisfied by an implementation that checks nothing.
 * The local corpus is held to the same invariants apart from the wiki page, and to its references
 * besides; its report is the same shape, and the caller decides that nothing in it fails a run.
 */
export const validate = (
  repoRoot: string = Repository.current().root,
  corpus: RuleCorpus = RuleCorpus.Committed,
  {
    enforcers,
    hookDelivered = new Set(
      Object.values(ReminderRuleIds).map(id => RuleStem.of(id).paths.library),
    ),
  }: ValidateOptions = {},
): ParityReport => {
  const context = parityContextOf(repoRoot, corpus);
  return {
    errors: [
      ...context.malformedErrors,
      ...treeMembershipErrors(context),
      ...regionErrors(context),
      ...libraryFrontMatterErrors(context),
      ...mirrorPairErrors(context),
      ...markerErrors(context),
      ...wikiPageErrors(context, { enforcers }),
      ...operationErrors(context, hookDelivered),
      ...reviewJudgmentErrors(context, enforcers),
      ...scopeErrors(context),
      ...triggerErrors(context),
      ...[...context.found.rules].flatMap(stem => context.ruleFor(stem).reviewEngine.defects),
      ...indexErrors(context),
      ...referenceErrors(context),
    ],
  };
};

/**
 * Defines what a full parity run reports, split by whether it fails the run.
 */
export interface ParityFindings {
  /**
   * The committed corpus's defects, each of which fails the run.
   */
  readonly errors: string[];
  /**
   * The local corpus's defects and the advisories on how the committed rules use the classification
   * registry, all of which are reported and fail nothing.
   */
  readonly localFindings: string[];
}

/**
 * Runs every check `yarn rules:check` runs, so a caller reports the findings that command does.
 *
 * @param {string} repoRoot The repository root.
 * @param {Enforcers} enforcers The checkers every `enforced-by` entry is verified against.
 *
 * @returns {ParityFindings}
 *   The committed corpus's errors, and the local corpus's findings together with the classification
 *   advisories on the committed library.
 */
export const parityFindings = (repoRoot: string, enforcers: Enforcers): ParityFindings => ({
  errors: [
    ...validate(repoRoot, RuleCorpus.Committed, { enforcers }).errors,
    ...trackedLocalFiles(repoRoot),
    ...exclusionErrors(repoRoot, RuleCorpus.Committed),
    ...unmatchedPathErrors(repoRoot, RuleCorpus.Committed),
    ...anticipationErrors(repoRoot, RuleCorpus.Committed),
  ],
  localFindings: [
    ...validate(repoRoot, RuleCorpus.Local, { enforcers }).errors,
    ...exclusionErrors(repoRoot, RuleCorpus.Local),
    ...unmatchedPathErrors(repoRoot, RuleCorpus.Local),
    ...anticipationErrors(repoRoot, RuleCorpus.Local),
    ...RuleLibrary.at(repoRoot, RuleCorpus.Committed).classificationAdvisories,
  ],
});
