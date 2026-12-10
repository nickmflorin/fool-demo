import { MaxLineWidth } from '@tooling/monorepo/config/sweeps';

import type {
  Emit,
  HandlerLang,
  SkipSink,
  StripSink,
  TransformOptions,
  TransformResult,
} from './types.mts';

import { handlerFor } from './handlers.mts';
import { JournalPrefix } from './scope.mts';

interface FenceBase {
  readonly close: number;
  readonly content: string[];
  readonly indent: string;
  readonly open: number;
}

type Fence =
  | (FenceBase & { readonly lang: HandlerLang; readonly skip: null })
  | (FenceBase & { readonly lang: HandlerLang | null; readonly skip: string });

interface MarkdownTransformOptions extends Pick<TransformOptions, 'expand' | 'refsAuto' | 'wrap'> {
  readonly onSkip?: SkipSink;
  readonly onStrip?: StripSink;
  readonly path: string;
}

interface MarkdownAnalyzeOptions {
  readonly emit: Emit;
  readonly path: string;
}

interface SkipReasonInput {
  readonly content: readonly string[];
  readonly indent: string;
  readonly info: string;
  readonly path: string;
  readonly previousLine: null | string;
}

interface UnsupportedSkipInput {
  readonly path: string;
  readonly word: string;
}

export const FenceLanguages: ReadonlyMap<string, HandlerLang> = new Map<string, HandlerLang>([
  ['ts', 'ts'],
  ['typescript', 'ts'],
  ['mts', 'mts'],
  ['cts', 'cts'],
  ['tsx', 'tsx'],
  ['js', 'js'],
  ['javascript', 'js'],
  ['mjs', 'mjs'],
  ['cjs', 'cjs'],
  ['jsx', 'jsx'],
  ['jsonc', 'jsonc'],
  ['json5', 'json5'],
  ['css', 'css'],
  ['yaml', 'yaml'],
  ['yml', 'yaml'],
  ['toml', 'toml'],
  ['bash', 'shell'],
  ['sh', 'shell'],
  ['shell', 'shell'],
  ['zsh', 'shell'],
  ['dockerfile', 'shell'],
  ['gitignore', 'ignore'],
]);

const FenceOpenPattern = /^( *)(`{3,}|~{3,})(.*)$/;
/**
 * Defines the pattern that ends the first word of a fence's info string, which names the fence's
 * language.
 */
export const FenceInfoWordSeparatorPattern = /[\s{,]/;
const DisallowedPattern = /disallowed/i;
const DisallowedWordPattern = /\bdisallowed\b/i;
const DisallowedSkip = 'Disallowed demonstration';

const unsupportedSkipOf = ({ path, word }: UnsupportedSkipInput): string => {
  if (path.startsWith(JournalPrefix)) {
    return 'journal';
  }
  return word ? `language ${word}` : 'untagged';
};

const skipReasonOf = ({
  content,
  indent,
  info,
  path,
  previousLine,
}: SkipReasonInput): null | string => {
  if (path.startsWith(JournalPrefix)) {
    return 'journal';
  }
  if (
    DisallowedPattern.test(info) ||
    (previousLine !== null && DisallowedPattern.test(previousLine)) ||
    content.some(line => DisallowedWordPattern.test(line))
  ) {
    return DisallowedSkip;
  }
  if (content.some(line => line !== '' && !line.startsWith(indent))) {
    return 'content outdented from the fence';
  }
  return content.some(line => line !== '' && line.trim() === '') ? 'whitespace-only line' : null;
};

const fencesOf = (lines: readonly string[], path: string): Fence[] => {
  const fences: Fence[] = [];
  for (let index = 0; index < lines.length; index++) {
    const match = FenceOpenPattern.exec(lines[index]);
    if (match === null) {
      continue;
    }
    const [, indent, mark, info] = match;
    if (mark.startsWith('`') && info.includes('`')) {
      continue;
    }
    const closePattern = new RegExp(`^ *\\${mark[0]}{${mark.length},}\\s*$`);
    let close = index + 1;
    while (close < lines.length && !closePattern.test(lines[close])) {
      close++;
    }
    if (close >= lines.length) {
      break;
    }
    const [firstWord] = info.trim().split(FenceInfoWordSeparatorPattern);
    const word = firstWord.toLowerCase();
    const lang = FenceLanguages.get(word) ?? null;
    let previous = index - 1;
    while (previous >= 0 && lines[previous].trim() === '') {
      previous--;
    }
    const content = lines.slice(index + 1, close);
    const base: FenceBase = { close, content, indent, open: index };
    if (lang === null) {
      fences.push({ ...base, lang, skip: unsupportedSkipOf({ path, word }) });
    } else {
      const skip = skipReasonOf({
        content,
        indent,
        info,
        path,
        previousLine: previous >= 0 ? lines[previous] : null,
      });
      fences.push(skip === null ? { ...base, lang, skip } : { ...base, lang, skip });
    }
    index = close;
  }
  return fences;
};

export const transformMd = (
  text: string,
  { expand, onSkip, onStrip, path, refsAuto, wrap }: MarkdownTransformOptions,
): TransformResult => {
  const lines = text.split('\n');
  let reflowed = 0;
  let stripped = 0;
  const out = [...lines];
  for (const fence of fencesOf(lines, path).toReversed()) {
    if (fence.skip !== null) {
      if (fence.skip === DisallowedSkip) {
        onSkip?.({
          form: 'fence',
          line: fence.open + 1,
          reason: 'fence: Disallowed demonstration',
        });
      }
      continue;
    }
    const handler = handlerFor(fence.lang);
    const inner = fence.content.map(line => line.slice(fence.indent.length)).join('\n');
    const result = handler.transform(inner, {
      allowParseErrors: true,
      expand,
      fence: true,
      firstLine: fence.open + 1,
      maxWidth: MaxLineWidth - fence.indent.length,
      onSkip,
      onStrip,
      refsAuto,
      strip: true,
      wrap,
    });
    if (result.type === 'error') {
      onSkip?.({
        form: 'fence',
        line: fence.open + 1,
        reason: `fence ${fence.lang}: ${result.error}`,
      });
      continue;
    }
    if (result.type === 'failed') {
      return { failed: `fence at line ${fence.open + 1}: ${result.failed}`, type: 'failed' };
    }
    if (result.out === inner) {
      continue;
    }
    const proof = handler.prove({ after: result.out, before: inner });
    if (proof !== null) {
      return { failed: `fence at line ${fence.open + 1}: ${proof}`, type: 'failed' };
    }
    reflowed += result.reflowed;
    stripped += result.stripped;
    out.splice(
      fence.open + 1,
      fence.content.length,
      ...result.out.split('\n').map(line => (line === '' ? '' : fence.indent + line)),
    );
  }
  return { out: out.join('\n'), reflowed, stripped, type: 'done' };
};

export const analyzeMd = (text: string, { emit, path }: MarkdownAnalyzeOptions): void => {
  for (const fence of fencesOf(text.split('\n'), path)) {
    if (fence.skip !== null) {
      continue;
    }
    handlerFor(fence.lang).analyze(
      fence.content.map(line => line.slice(fence.indent.length)).join('\n'),
      {
        emit: (type, entry) => {
          emit(type, { ...entry, inFence: true });
        },
        firstLine: fence.open + 1,
        inMarkdown: true,
        path,
      },
    );
  }
};
