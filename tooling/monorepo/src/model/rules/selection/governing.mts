import { resolve } from 'node:path';

import { readText } from '@tooling/lib/files';
import { fencedSnippets } from '@tooling/lib/markdown';

import type { ILibraryRule } from '../types.mts';
import type { WritingContext } from '../write/pending-write.mts';

import { isMachineWrittenPath } from '../../../config/paths.mts';
import { MainContextName, RuleCorpora } from '../../../config/rules.mts';
import { isDesignDocument, isDesignRecord } from '../../../journal/design-documents.mts';
import { libraryEntries } from '../library.mts';

import { fenceRulesFor, isRuleTreePath } from './code-fences.mts';
import { gatedStemsFor, isGatedStem } from './gates/index.mts';

/**
 * Defines the checkout {@link writeScopedRulesFor} scans.
 */
export interface WriteScopedRulesOptions {
  /**
   * The context the write runs in, whose rules are listed: `main`, or an agent type. A rule whose
   * `audience` leaves it out is dropped, unless a markdown page's path selects it.
   *
   * @default MainContextName
   */
  readonly contextName?: string;
  /**
   * Whether the write creates the file rather than changing one that is already there.
   */
  readonly creating: boolean;
  /**
   * The checkout the file sits in, whose library is scanned.
   */
  readonly root: string;
  /**
   * The file's text as the write leaves it, whose code blocks select the rules naming `fence`.
   */
  readonly text: string;
}

/**
 * Defines the library a write is matched against, and whether the write creates its file.
 */
export interface ScopedEntriesOptions {
  readonly creating: boolean;
  /**
   * The library the checkout holds.
   */
  readonly entries: readonly ILibraryRule[];
}

/**
 * Defines what {@link governingSelectionFor} selects from.
 */
export interface GoverningSelectionOptions extends ScopedEntriesOptions {
  /**
   * The context the write runs in, whose rules are selected.
   *
   * @default MainContextName
   */
  readonly contextName?: string;
  /**
   * The file's text as the write leaves it.
   */
  readonly text: string;
}

/**
 * Defines the rules that govern a write to one file, and those it is held on, as the write gate
 * selects them.
 */
export interface GoverningSelection {
  /**
   * The rules a markdown page's code blocks select, each already exercised by the block that
   * selected it.
   */
  readonly fenced: readonly ILibraryRule[];
  /**
   * The matching rules the write is held on: each but those a model pass over the diff checks
   * after the write and those whose checkers enforce every case of them.
   */
  readonly governing: readonly ILibraryRule[];
  /**
   * Every rule the path or a code block selects, each once.
   */
  readonly matching: readonly ILibraryRule[];
}

const scopedEntriesFor = (
  repoPath: string,
  { creating, entries }: ScopedEntriesOptions,
): ILibraryRule[] =>
  entries.filter(
    entry =>
      !entry.loadsOnRead && entry.attachment.attachesToWrite(creating) && entry.matches(repoPath),
  );

/**
 * Selects the rules that govern a write to one file: the rules whose paths match it, for every
 * context on a markdown page and for the writing context elsewhere, and on a markdown page the
 * rules its code blocks select for the writing context. The write is held on each of them but the
 * rules a model pass over the diff checks after the write and the rules whose checkers enforce
 * every case of them.
 *
 * @param {string} repoPath The file's path, relative to its checkout.
 * @param {GoverningSelectionOptions} options
 *   The library, whether the file is new, and its text as the write leaves it.
 *
 * @returns {GoverningSelection}
 *   The fenced rules, every matching rule once, and the governing rules among them.
 */
export const governingSelectionFor = (
  repoPath: string,
  { contextName = MainContextName, creating, entries: allEntries, text }: GoverningSelectionOptions,
): GoverningSelection => {
  const isMarkdownPage = repoPath.endsWith('.md');
  const audienceEntries = allEntries.filter(entry => entry.audienceIncludes(contextName));
  const isFencedPage =
    isMarkdownPage &&
    !isRuleTreePath(repoPath) &&
    !isDesignDocument(repoPath) &&
    !isDesignRecord(repoPath);
  const fenced = isFencedPage ? fenceRulesFor(audienceEntries, fencedSnippets(text)) : [];
  const scoped = scopedEntriesFor(repoPath, {
    creating,
    entries: allEntries.filter(entry => entry.bindsContextOn(repoPath, contextName)),
  });
  const matching = [...new Map([...scoped, ...fenced].map(entry => [entry.stem, entry])).values()];
  return {
    fenced,
    governing: matching.filter(
      entry => !entry.frontMatter.isCheckedAfterWrite && !entry.frontMatter.isCheckedByTool,
    ),
    matching,
  };
};

/**
 * Defines what {@link diffRulesFor} selects from: the library, and the file's text.
 */
export interface DiffRulesOptions {
  readonly entries: readonly ILibraryRule[];
  readonly text: string;
}

/**
 * Selects the rules a model pass over the diff checks one file against: the diff-class rules its
 * path or its code blocks select, less each gated rule whose construct its text does not carry,
 * except in a design document.
 */
export const diffRulesFor = (
  repoPath: string,
  { entries, text }: DiffRulesOptions,
): readonly ILibraryRule[] => {
  const diffEntries = entries.filter(entry => entry.frontMatter.isCheckedAfterWrite);
  const isFencedPage =
    repoPath.endsWith('.md') &&
    !isRuleTreePath(repoPath) &&
    !isDesignDocument(repoPath) &&
    !isDesignRecord(repoPath);
  const fenced = isFencedPage ? fenceRulesFor(diffEntries, fencedSnippets(text)) : [];
  const exercised = new Set<string>([
    ...gatedStemsFor({ repoPath, text }),
    ...fenced.map(entry => entry.stem),
  ]);
  const holdsDesignDocument = isDesignDocument(repoPath);
  const matched = [...diffEntries.filter(entry => entry.matches(repoPath)), ...fenced];
  return [...new Map(matched.map(entry => [entry.stem, entry])).values()].filter(
    entry => holdsDesignDocument || exercised.has(entry.stem) || !isGatedStem(entry.stem),
  );
};

const selectionIn = (
  repoPath: string,
  { contextName, creating, root, text }: WriteScopedRulesOptions,
): GoverningSelection =>
  governingSelectionFor(repoPath, {
    contextName,
    creating,
    entries: libraryEntries(root, { corpora: RuleCorpora }),
    text,
  });

const heldAmong = (
  repoPath: string,
  options: GoverningSelectionOptions,
): readonly ILibraryRule[] => {
  const { fenced, governing } = governingSelectionFor(repoPath, options);
  const exercised = new Set<string>([
    ...gatedStemsFor({ repoPath, text: options.text }),
    ...fenced.map(entry => entry.stem),
  ]);
  const holdsDesignDocument = isDesignDocument(repoPath);
  return governing.filter(
    entry => holdsDesignDocument || exercised.has(entry.stem) || !isGatedStem(entry.stem),
  );
};

/**
 * Lists the rules that govern this write: each rule that attaches on this write and not on read,
 * whose `paths` match the file and whose `excludePaths` do not, and on a markdown page outside the
 * rule trees, the design documents and the records kept beside them, each rule naming `fence` that
 * one of its code blocks selects.
 *
 * A rule naming `write` without `read` is the kind this hook exists for: one that attaches on read
 * is already in context by the time a matching file is written, and a review lens is the bundler's
 * alone. A rule naming `create` instead of `write` is handed over only where the write creates the
 * file, which is why the caller establishes that before asking.
 *
 * @param {string} repoPath The file's path, relative to its checkout.
 * @param {WriteScopedRulesOptions} options
 *   The checkout scanned, whether the file is new, and its text as the write leaves it.
 *
 * @returns {readonly ILibraryRule[]} The matching rules, in library order.
 */
export const writeScopedRulesFor = (
  repoPath: string,
  options: WriteScopedRulesOptions,
): readonly ILibraryRule[] => selectionIn(repoPath, options).matching;

/**
 * Lists the rules a write that leaves the file as `text` is held on: the rules
 * {@link writeScopedRulesFor} lists, less each rule a model pass over the diff checks after the
 * write and each rule whose checkers enforce every case of it. Each gated rule whose construct the
 * text does not carry is left out too, except in a design document, which the gate holds on every
 * other rule its path selects.
 *
 * A rule with no gate and a rule a code block selects stay, since the gate holds each whatever the
 * text; a rule declaring `applies-when` carries no gate, so it stays too, listed rather than held.
 * An Edit is held on the constructs it changes, so it may be held on fewer, or on a gated rule this
 * list dropped where it adds a construct the file does not carry yet; an edit of an existing file
 * that changes its import and re-export statements alone is held without the rules that have no
 * gate. This is what the write gate holds a whole-file write on, and a design document's write is
 * held by its own hook as well.
 *
 * @param {string} repoPath The file's path, relative to its checkout.
 * @param {WriteScopedRulesOptions} options
 *   The checkout scanned, whether the file is new, and the file's text as the write leaves it.
 *
 * @returns {readonly ILibraryRule[]} The held rules, in library order.
 */
export const heldRulesFor = (
  repoPath: string,
  { root, ...options }: WriteScopedRulesOptions,
): readonly ILibraryRule[] =>
  heldAmong(repoPath, { ...options, entries: libraryEntries(root, { corpora: RuleCorpora }) });

export interface RulesAheadOptions {
  readonly checkoutRoot: string;
  readonly context: Pick<WritingContext, 'carded' | 'name' | 'read'>;
  readonly entries: readonly ILibraryRule[];
  readonly gatedStems: ReadonlySet<string>;
}

export const rulesAheadOf = (
  repoPath: string,
  { checkoutRoot, context, entries, gatedStems }: RulesAheadOptions,
): readonly ILibraryRule[] => {
  if (isMachineWrittenPath(repoPath)) {
    return [];
  }
  const text = readText(resolve(checkoutRoot, repoPath));
  if (text === null) {
    return [];
  }
  return heldAmong(repoPath, {
    contextName: context.name,
    creating: false,
    entries,
    text,
  }).filter(
    rule =>
      !rule.hasAppliesWhen &&
      !gatedStems.has(rule.stem) &&
      !context.read.has(rule.stem) &&
      !context.carded.has(rule.card),
  );
};
