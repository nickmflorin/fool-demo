import type {
  Emit,
  FileLang,
  SkipInfo,
  SkipSink,
  StripEntry,
  StripSink,
  TransformOptions,
  TransformResult,
} from './types.mts';

import { handlerFor } from './handlers.mts';
import { analyzeMd, transformMd } from './markdown.mts';

export interface ProcessInput extends Pick<TransformOptions, 'expand' | 'refsAuto' | 'wrap'> {
  readonly lang: FileLang;
  readonly path: string;
  readonly text: string;
}

export interface ProcessResult {
  readonly error: null | string;
  readonly failed: null | string;
  readonly firstPass?: string;
  readonly out: string;
  readonly reflowed: number;
  readonly secondPass?: string;
  readonly skips: SkipInfo[];
  readonly stripped: number;
  readonly strips: StripEntry[];
}

interface PassInput extends ProcessInput {
  readonly onSkip?: SkipSink;
  readonly onStrip?: StripSink;
}

interface AnalyzeInput extends ProcessInput {
  readonly emit: Emit;
}

const StackLinesKept = 3;

const runPass = ({
  expand,
  lang,
  onSkip,
  onStrip,
  path,
  refsAuto,
  text,
  wrap,
}: PassInput): TransformResult =>
  lang === 'md'
    ? transformMd(text, { expand, onSkip, onStrip, path, refsAuto, wrap })
    : handlerFor(lang).transform(text, {
        expand,
        onSkip,
        onStrip,
        refsAuto,
        strip: lang !== 'css',
        wrap,
      });

const proofOf = ({
  lang,
  out,
  text,
}: {
  readonly lang: FileLang;
  readonly out: string;
  readonly text: string;
}): null | string => (lang === 'md' ? null : handlerFor(lang).prove({ after: out, before: text }));

const crashReason = (error: unknown): string => {
  const stack =
    error instanceof Error
      ? error.stack?.split('\n').slice(0, StackLinesKept).join(' | ')
      : undefined;
  return `crash: ${stack ?? 'undefined'}`;
};

export const processText = (input: ProcessInput): ProcessResult => {
  const { text } = input;
  const skips: SkipInfo[] = [];
  const strips: StripEntry[] = [];
  try {
    const first = runPass({ ...input, onStrip: entry => strips.push(entry) });
    if (first.type === 'error') {
      return {
        error: first.error,
        failed: null,
        out: text,
        reflowed: 0,
        skips,
        stripped: 0,
        strips,
      };
    }
    if (first.type === 'failed') {
      return {
        error: null,
        failed: first.failed,
        out: text,
        reflowed: 0,
        skips,
        stripped: 0,
        strips,
      };
    }
    let out = first.out;
    let failed: null | string = null;
    let firstPass: string | undefined;
    let secondPass: string | undefined;
    if (out !== text) {
      const proof = proofOf({ lang: input.lang, out, text });
      if (proof !== null) {
        failed = `proof: ${proof}`;
        out = text;
      }
    }
    if (failed === null) {
      const second = runPass({ ...input, onSkip: skip => skips.push(skip), text: out });
      if (second.type !== 'done') {
        failed = `second pass: ${second.error ?? second.failed}`;
        out = text;
      } else if (second.out !== out) {
        failed = 'not idempotent';
        secondPass = second.out;
        firstPass = out;
        out = text;
        skips.length = 0;
      }
    }
    if (out === text) {
      strips.length = 0;
    }
    return {
      error: null,
      failed,
      out,
      reflowed: out === text ? 0 : first.reflowed,
      skips,
      stripped: out === text ? 0 : first.stripped,
      strips,
      ...(firstPass === undefined ? {} : { firstPass }),
      ...(secondPass === undefined ? {} : { secondPass }),
    };
  } catch (error) {
    return {
      error: null,
      failed: crashReason(error),
      out: text,
      reflowed: 0,
      skips,
      stripped: 0,
      strips,
    };
  }
};

export const analyzeText = ({ emit, lang, path, text }: AnalyzeInput): void => {
  if (lang === 'md') {
    analyzeMd(text, { emit, path });
  } else {
    handlerFor(lang).analyze(text, { emit, path });
  }
};
