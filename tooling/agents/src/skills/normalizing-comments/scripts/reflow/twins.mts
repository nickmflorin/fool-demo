import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { stdout } from '@larder/node-lib/output/stdout';

/**
 * Defines a page's text as it was read and as a reflow rewrote it.
 */
export interface ReflowedText {
  /**
   * The text the reflow produced, the same as the text read where nothing was reflowed.
   */
  readonly out: string;
  /**
   * The text as it was read, before the reflow.
   */
  readonly text: string;
}

export interface TwinDivergence {
  readonly divergedFences: number;
  readonly library: string;
  readonly wiki: string;
}

interface TwinInput {
  readonly outputs: ReadonlyMap<string, ReflowedText>;
  readonly root: string;
}

const LibraryPrefix = '.rule-library/';
const WikiPrefix = 'docs/wiki/practices/';
const OutputMarker = 'OUT:';
const FencePattern = /^( *)(`{3,})[^\n]*\n([\s\S]*?)\n\1\2\s*$/gm;

const fenceContentsOf = (text: string): Set<string> =>
  new Set([...text.matchAll(FencePattern)].map(match => match[3]));

const libraryPathOf = (path: string): string =>
  path.startsWith(WikiPrefix) ? `${LibraryPrefix}${path.slice(WikiPrefix.length)}` : path;

const reflowedTextOf = ({ outputs, root }: TwinInput, path: string): ReflowedText => {
  const reflowed = outputs.get(path);
  if (reflowed !== undefined) {
    return reflowed;
  }
  const text = readFileSync(join(root, path), 'utf8');
  return { out: text, text };
};

const divergenceOf = (library: string, input: TwinInput): null | TwinDivergence => {
  const wiki = `${WikiPrefix}${library.slice(LibraryPrefix.length)}`;
  if (!existsSync(join(input.root, library)) || !existsSync(join(input.root, wiki))) {
    return null;
  }
  const libraryText = reflowedTextOf(input, library);
  const wikiText = reflowedTextOf(input, wiki);
  const wikiFences = fenceContentsOf(wikiText.text);
  const shared = [...fenceContentsOf(libraryText.text)].filter(
    content => !content.startsWith(OutputMarker) && wikiFences.has(content),
  );
  const divergedFences = shared.filter(
    content => libraryText.out.includes(content) !== wikiText.out.includes(content),
  ).length;
  return divergedFences > 0 ? { divergedFences, library, wiki } : null;
};

/**
 * Finds the rule and wiki twin pairs among the reflowed pages in which a fenced block both pages
 * share was reflowed in one page and not in the other, and prints the count and a line per pair.
 */
export const twinCheck = (input: TwinInput): TwinDivergence[] => {
  const pairedLibraries = new Set(
    [...input.outputs.keys()]
      .filter(
        path =>
          (path.startsWith(LibraryPrefix) || path.startsWith(WikiPrefix)) && path.endsWith('.md'),
      )
      .map(libraryPathOf),
  );
  const twins = [...pairedLibraries].flatMap(library => divergenceOf(library, input) ?? []);
  stdout.write(`Twins: ${twins.length} pairs with a fence reflowed in one twin and not the other`);
  for (const twin of twins) {
    stdout.write(`TWIN ${twin.library} <> ${twin.wiki}: ${twin.divergedFences}`);
  }
  return twins;
};
