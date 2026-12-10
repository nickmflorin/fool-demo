import type { ProofInput } from '../proofs/index.mts';
import type { ProofKind, ProofOutcome } from '../proofs/prove.mts';

/**
 * Defines the languages of script files, which share the slash and block comment forms.
 */
export type ScriptLang =
  | 'cjs'
  | 'cts'
  | 'js'
  | 'json5'
  | 'jsonc'
  | 'jsx'
  | 'mjs'
  | 'mts'
  | 'ts'
  | 'tsx';

/**
 * Defines the languages whose comments open with a hash.
 */
export type HashLang = 'ignore' | 'shell' | 'toml' | 'yaml';

/**
 * Defines the languages a comment handler transforms: hash, script and stylesheet languages.
 */
export type HandlerLang = 'css' | HashLang | ScriptLang;

/**
 * Defines the languages a file may be classified as: every handler language and markdown.
 */
export type FileLang = 'md' | HandlerLang;

/**
 * Defines the names of the queues a run records its findings in.
 */
export type QueueName =
  | 'case'
  | 'durable'
  | 'excluded'
  | 'failed'
  | 'history'
  | 'inline'
  | 'ledger'
  | 'refs'
  | 'skipped'
  | 'stripped'
  | 'todos';

/**
 * Defines one record in a queue, a map of field names to scalar or string-list values.
 */
export type QueueEntry = Readonly<
  Record<string, boolean | null | number | readonly string[] | string>
>;

/**
 * Defines one comment of a file as a sweep finds it, the input a queue entry is built from.
 */
export interface QueuedComment {
  readonly endLine: number;
  readonly path: string;
  readonly startLine: number;
  readonly text: string;
}

/**
 * Defines the callback that records an entry in a named queue.
 */
export type Emit = (type: QueueName, entry: QueueEntry) => void;

/**
 * Defines a comment the reflow left unchanged: its line, its form, why it was left and whether only
 * part of it was.
 */
export interface SkipInfo {
  readonly form: string;
  readonly line: number;
  readonly partial?: true;
  readonly reason: string;
}

/**
 * Defines a text before and after a reference was stripped from it.
 */
export interface StripText {
  readonly after: string;
  readonly before: string;
}

/**
 * Defines a stripped text with the line it came from.
 */
export interface StripEntry extends StripText {
  readonly line: number;
}

/**
 * Defines the callback that receives each comment the reflow left unchanged.
 */
export type SkipSink = (skip: SkipInfo) => void;

/**
 * Defines the callback that receives each reference strip.
 */
export type StripSink = (strip: StripEntry) => void;

/**
 * Defines a file's text before and after a transform, as a handler's proof reads it.
 */
export interface TextPair {
  readonly after: string;
  readonly before: string;
}

export interface TransformOptions {
  readonly allowParseErrors?: boolean;
  readonly expand?: boolean;
  readonly fence?: boolean;
  readonly firstLine?: number;
  readonly maxWidth?: number;
  readonly onSkip?: SkipSink;
  readonly onStrip?: StripSink;
  readonly refsAuto?: boolean;
  readonly strip: boolean;
  readonly wrap?: boolean;
}

export interface AnalyzeOptions {
  readonly emit: Emit;
  readonly firstLine?: number;
  readonly inMarkdown?: boolean;
  readonly path: string;
}

/**
 * Defines the outcome of a transform: the rewritten text with its counts, a parse error or a failed
 * proof.
 */
export type TransformResult =
  | {
      readonly error: string;
      readonly failed?: never;
      readonly out?: never;
      readonly reflowed?: never;
      readonly stripped?: never;
      readonly type: 'error';
    }
  | {
      readonly error?: never;
      readonly failed: string;
      readonly out?: never;
      readonly reflowed?: never;
      readonly stripped?: never;
      readonly type: 'failed';
    }
  | {
      readonly error?: never;
      readonly failed?: never;
      readonly out: string;
      readonly reflowed: number;
      readonly stripped: number;
      readonly type: 'done';
    };

/**
 * Defines the proof a handler returns for one kind of sweep, run over a single file.
 */
export type FileProver = (input: ProofInput) => ProofOutcome;

/**
 * Defines the operations a language's comment handler offers: transform, prove and analyze.
 */
export interface Handler {
  readonly analyze: (text: string, options: AnalyzeOptions) => void;
  readonly prove: (pair: TextPair) => null | string;
  readonly proveFor: (kind: null | ProofKind) => FileProver | null;
  readonly transform: (text: string, options: TransformOptions) => TransformResult;
}

/**
 * Defines an object type whose listed keys must be absent, so a union's members are told apart.
 */
export type Absent<Keys extends string> = Readonly<Partial<Record<Keys, never>>>;

/**
 * Defines which constructs a comment body recognizes: JSDoc tags and fenced code.
 */
export interface BodyMode {
  readonly fence: boolean;
  readonly tags: boolean;
}
