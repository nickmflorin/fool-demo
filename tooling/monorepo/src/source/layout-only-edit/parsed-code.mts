import ts from 'typescript';

import type { ScriptTexts } from '../edit-kinds.mts';
import type { SourceComment, SourceToken } from '../tokens.mts';
import type { IsRewritableTokenOptions } from './types.mts';

import { sourceFileOf } from '../statements.mts';
import { SourceTokens } from '../tokens.mts';

import { CommentOpener, OwnLineBefore, Segment } from './constants.mts';
import { isRewritableKind } from './types.mts';

const isCommentScanMisread = (text: string, comments: readonly SourceComment[]): boolean => {
  const scanned = Array.from(text.matchAll(Segment)).flatMap(segment =>
    CommentOpener.test(segment[0]) ? [segment.index] : [],
  );
  return JSON.stringify(scanned) !== JSON.stringify(comments.map(comment => comment.start));
};

const isRewritableToken = (
  token: SourceToken,
  { code, index, text }: IsRewritableTokenOptions,
): boolean => {
  if (!isRewritableKind(token.kind)) {
    return false;
  }
  switch (token.kind) {
    case ts.SyntaxKind.CommaToken:
    case ts.SyntaxKind.StringLiteral: {
      return true;
    }
    case ts.SyntaxKind.JsxText: {
      return token.text === '' && OwnLineBefore.test(text.slice(0, token.start));
    }
    case ts.SyntaxKind.PlusToken: {
      return (
        index > 0 &&
        [code.at(index - 1), code.at(index + 1)].every(
          neighbor => neighbor?.kind === ts.SyntaxKind.StringLiteral,
        )
      );
    }
  }
};

const parsedCodeOf = (path: string, text: string): string | undefined => {
  const { code, comments } = SourceTokens.ofFile(sourceFileOf(text, path));
  if (isCommentScanMisread(text, comments)) {
    return undefined;
  }
  return JSON.stringify(
    code.flatMap((token, index) =>
      isRewritableToken(token, { code, index, text }) ? [] : [[token.kind, token.text]],
    ),
  );
};

export const isParsedAlike = (path: string, { after, before }: ScriptTexts): boolean => {
  const code = parsedCodeOf(path, before);
  return code !== undefined && code === parsedCodeOf(path, after);
};
