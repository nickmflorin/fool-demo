import type { SourceToken } from '../tokens.mts';
import type { RewritableKind } from './constants.mts';
import type ts from 'typescript';

import { RewritableKinds } from './constants.mts';

/**
 * Defines a comment split at its first `@example` tag into the prose before the tag and the text
 * from the tag on.
 */
export interface CommentParts {
  readonly example: string;
  readonly prose: string;
}

/**
 * Narrows a syntax kind to one of the token kinds a change in layout alone may rewrite.
 */
export const isRewritableKind = (kind: ts.SyntaxKind): kind is RewritableKind =>
  RewritableKinds.includes(kind as RewritableKind);

/**
 * Defines a code token by its index among a script's code tokens, beside the script's text.
 */
export interface IsRewritableTokenOptions {
  readonly code: readonly SourceToken[];
  readonly index: number;
  readonly text: string;
}
