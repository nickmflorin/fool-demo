import { extname, join } from 'node:path';

import { messageOf } from '@larder/node-lib/errors';
import { stdout } from '@larder/node-lib/output/stdout';
import { InvalidFileError } from '@tooling/lib/errors';
import { fencedBlocks, fencedSnippets } from '@tooling/lib/markdown';
import { escapeRegExp } from '@tooling/lib/regexp';
import { ProgrammingFamily, ProgrammingFamilyExtensions } from '@tooling/monorepo/config/rules';
import type { TextSpan } from '@tooling/monorepo/markdown';
import {
  fileTreesOf,
  isFilePath,
  repositoryPathMentionsIn,
  repositoryPathsIn,
} from '@tooling/monorepo/markdown';
import type { IRepository } from '@tooling/monorepo/model';

import type { DocumentSignals } from './types.mts';

import { spansOverlap } from './edit-placement.mts';
import { SelectionScope } from './types.mts';

/**
 * Defines the programming-language families the language signal reads.
 *
 * A shell, configuration or data block in a design document most often shows a command or a setting
 * rather than code that lands in a file, so it names no target the document should give.
 */
const ProgramFamilies = [
  ProgrammingFamily.Go,
  ProgrammingFamily.Javascript,
  ProgrammingFamily.Python,
  ProgrammingFamily.Rust,
] as const satisfies readonly ProgrammingFamily[];

const ProgramExtensions: ReadonlySet<string> = new Set(
  ProgramFamilies.flatMap(family => ProgrammingFamilyExtensions[family]),
);

const ExtensionFamilies = [
  ['cjs', 'js', 'mjs'],
  ['cts', 'mts', 'ts'],
];

const extensionsAlike = (extension: string): readonly string[] =>
  ExtensionFamilies.find(family => family.includes(extension)) ?? [extension];

const contains = (outer: TextSpan, inner: TextSpan): boolean =>
  outer.start <= inner.start && inner.end <= outer.end;

/**
 * Lists the files held by the file trees a write touches, read off the document as the write leaves
 * it.
 *
 * A branch line appended to a tree the document already opens carries no root line of its own, so
 * the tree is read whole and counted only where one of the write's spans overlaps it.
 *
 * @param {string} document The document as the write leaves it.
 * @param {{ readonly spans: readonly TextSpan[] }} options
 *   The spans of the document the added text occupies.
 *
 * @returns {string[]} Each file of each touched tree, in the order the document names them.
 */
export const touchedTreePaths = (
  document: string,
  { spans }: { readonly spans: readonly TextSpan[] },
): string[] =>
  fileTreesOf(document)
    .filter(tree => spans.some(span => spansOverlap(span, tree)))
    .flatMap(tree => tree.paths);

interface WorkspaceOptions {
  /**
   * The checkout the workspace's folder is relative to.
   */
  readonly repository: IRepository;
}

/**
 * Reads a workspace's package name, or null where its manifest is absent, as a sparse checkout
 * leaves it, is not JSON, or declares no name.
 */
const workspaceNameOf = (folder: string, { repository }: WorkspaceOptions): null | string => {
  const { data, error } = repository.declaredName(folder);
  if (error instanceof InvalidFileError) {
    const manifest = join(repository.root, folder, 'package.json');
    stdout.warn(`The design-document-rules hook ignored ${manifest}: ${messageOf(error)}`);
  }
  return data ?? null;
};

interface NamesWorkspaceOptions extends WorkspaceOptions {
  readonly text: string;
}

/**
 * Reports whether a document names a workspace, by its folder standing alone or by a scoped package
 * name.
 *
 * An unscoped package name such as `auth` is an ordinary word, so prose that uses the word would
 * name the workspace; that workspace is named by its folder alone.
 */
const namesWorkspace = (folder: string, { repository, text }: NamesWorkspaceOptions): boolean => {
  const name = workspaceNameOf(folder, { repository });
  const byFolder = new RegExp(String.raw`(?<![\w./@-])${escapeRegExp(folder)}/?(?![\w/-]|\.\w)`);
  const byName =
    name?.startsWith('@') === true
      ? new RegExp(String.raw`(?<![\w@/-])${escapeRegExp(name)}(?![\w-])`)
      : null;
  return byFolder.test(text) || byName?.test(text) === true;
};

/**
 * Defines the checkout {@link documentSignals} resolves workspaces against.
 */
export interface DocumentSignalsOptions {
  /**
   * The checkout whose root manifest declares the workspaces.
   */
  readonly repository: IRepository;
}

/**
 * Reads what a design document makes concrete: the repository files it names, the workspaces it
 * names, and the programming languages its code blocks are written in.
 *
 * @param {string} text The document as the write leaves it.
 * @param {DocumentSignalsOptions} options The checkout the workspaces are declared in.
 *
 * @returns {DocumentSignals} Each signal's values, each once, in the order the document names them.
 */
export const documentSignals = (
  text: string,
  { repository }: DocumentSignalsOptions,
): DocumentSignals => ({
  languages: [
    ...new Set(
      fencedSnippets(text)
        .filter(({ extension }) => ProgramExtensions.has(extension))
        .map(({ language }) => language),
    ),
  ],
  paths: repositoryPathsIn(text),
  workspaces: repository.declaredWorkspacePaths.filter(folder =>
    namesWorkspace(folder, { repository, text }),
  ),
});

/**
 * Defines the checkout {@link selectionScopeOf} resolves workspaces against and the files the write
 * adds to a tree.
 */
export interface SelectionScopeOptions extends DocumentSignalsOptions {
  /**
   * The files the trees the write touches hold, which a branch line appended to an open tree adds
   * although the added text carries no root line of its own.
   */
  readonly treePaths: readonly string[];
}

/**
 * Chooses the signals a write is judged on from the text it adds: every signal where the text names
 * a path, a workspace or a programming-language code block, and the plan tier alone where it names
 * none, since a write that makes nothing concrete can break only the plan tier.
 *
 * @param {string} added The text the write adds, which for a whole-document write is the document.
 * @param {SelectionScopeOptions} options
 *   The checkout the workspaces are declared in, and the files the trees the write touches hold.
 *
 * @returns {Exclude<SelectionScope, typeof SelectionScope.Language>}
 *   The scope the write's selection runs.
 */
export const selectionScopeOf = (
  added: string,
  { repository, treePaths: touchedPaths }: SelectionScopeOptions,
): Exclude<SelectionScope, typeof SelectionScope.Language> => {
  const signals = documentSignals(added, { repository });
  return signals.paths.length > 0 ||
    touchedPaths.length > 0 ||
    signals.workspaces.length > 0 ||
    signals.languages.length > 0
    ? SelectionScope.Full
    : SelectionScope.Tier;
};

/**
 * Defines the write {@link mentionedPathsOf} reads.
 */
export interface MentionedPathsOptions {
  /**
   * The text the write adds, whose programming-language code blocks sketch every file of their
   * language family.
   */
  readonly added: string;
  /**
   * The spans of the document the added text occupies once the write is applied.
   */
  readonly spans: readonly TextSpan[];
}

/**
 * Lists the files a write names only in prose: each the added text names outside every code block
 * of the document, less each it also names inside one, each a file tree the write touches holds,
 * and each of the language family of a programming-language block the added text carries.
 *
 * The blocks and the trees are read off the whole document rather than the added text, so a line
 * added inside a block or a tree the document already opens is read as code although it carries no
 * fence or root line of its own. A file the added text names that no occurrence in the document
 * places is left out, so it holds.
 *
 * @param {string} document The document as the write leaves it.
 * @param {MentionedPathsOptions} options The added text and where it sits in the document.
 *
 * @returns {string[]} Each file once, in the order the document names it.
 */
export const mentionedPathsOf = (
  document: string,
  { added, spans }: MentionedPathsOptions,
): string[] => {
  const blocks = fencedBlocks(document);
  const sketchedExtensions = new Set(
    fencedSnippets(added)
      .map(({ extension }) => extension)
      .filter(extension => ProgramExtensions.has(extension))
      .flatMap(extensionsAlike),
  );
  const mentions = repositoryPathMentionsIn(document)
    .filter(mention => isFilePath(mention.path) && spans.some(span => spansOverlap(span, mention)))
    .map(mention => ({
      ...mention,
      isSketched:
        blocks.some(block => contains(block, mention)) ||
        sketchedExtensions.has(extname(mention.path).slice(1)),
    }));
  const sketched = new Set([
    ...mentions.filter(mention => mention.isSketched).map(mention => mention.path),
    ...touchedTreePaths(document, { spans }),
  ]);
  return [...new Set(mentions.map(mention => mention.path).filter(path => !sketched.has(path)))];
};
