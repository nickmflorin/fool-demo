import { JavaScriptExtensions, TypeScriptExtensions } from './extensions.mts';

/**
 * Defines the kinds of sweep, each with its settings in {@link SweepKinds}.
 */
export const SweepKind = Object.freeze({
  Code: 'code',
  Comment: 'comment',
  Jsdoc: 'jsdoc',
  Prose: 'prose',
} as const);

export type SweepKind = (typeof SweepKind)[keyof typeof SweepKind];

interface SweepKindBase {
  readonly extensions: readonly string[];
  readonly profile: 'code' | 'prose';
  readonly shardSize: number;
}

/**
 * Defines the settings {@link SweepKinds} records for one kind of sweep.
 */
export type SweepKindModel = SweepKindBase &
  (
    | {
        readonly agent: string;
        readonly fixNames: readonly string[];
      }
    | {
        readonly agent?: never;
        readonly fixNames?: never;
      }
  );

/**
 * Defines how many items a shard holds by default.
 */
export const DefaultSweepShardSize = 230;

/**
 * Defines the file name of the ledger under a sweep's output directory.
 */
export const LedgerName = 'ledger.tsv';

/**
 * Defines the file name of the brief a sweep writes for each area.
 */
export const BriefName = 'brief.json';

/**
 * Defines the widest line a reflow writes by default, in columns, with a tab counting as two.
 */
export const MaxLineWidth = 100;

const ScriptExtensions = [...TypeScriptExtensions, ...JavaScriptExtensions] as const;

/**
 * Defines the settings of each {@link SweepKind}.
 */
export const SweepKinds = {
  [SweepKind.Code]: {
    extensions: [...ScriptExtensions, 'json'],
    profile: 'code',
    shardSize: DefaultSweepShardSize,
  },
  [SweepKind.Comment]: {
    extensions: [...ScriptExtensions, 'css', 'scss', 'jsonc', 'json5', 'md', 'yaml', 'yml', 'toml'],
    profile: 'prose',
    shardSize: DefaultSweepShardSize,
  },
  [SweepKind.Jsdoc]: {
    agent: 'jsdoc-rewriter',
    extensions: ScriptExtensions,
    fixNames: [
      'existence',
      'vantage',
      'tags',
      'shape',
      'sentences',
      'lists',
      'how',
      'extract',
      'durable',
      'link',
    ],
    profile: 'prose',
    shardSize: DefaultSweepShardSize,
  },
  [SweepKind.Prose]: {
    agent: 'prose-rewriter',
    extensions: ['md'],
    fixNames: [
      'sentences',
      'lists',
      'fragments',
      'pointers',
      'terms',
      'examples',
      'structure',
      'conflicts',
      'redundancy',
      'durable',
    ],
    profile: 'prose',
    shardSize: 1500,
  },
} as const satisfies Record<SweepKind, SweepKindModel>;

/**
 * Defines the path prefixes every sweep leaves out, whatever its scope.
 */
export const FixedExclusions: readonly string[] = [
  'docs/engineering-journal',
  'docs/business',
  'docs/protocols',
  'docs/assets',
  '.github/instructions',
];

/**
 * Defines the folder names that exclude any path holding one as a segment.
 */
export const ExcludedPathSegments: ReadonlySet<string> = new Set([
  'node_modules',
  'migrations',
  '.yarn',
  'dist',
  'build',
  'vendor',
  'third_party',
  '__snapshots__',
  'generated',
]);

/**
 * Defines the lockfile names a sweep leaves out.
 */
export const ExcludedBaseNames: ReadonlySet<string> = new Set([
  'yarn.lock',
  'package-lock.json',
  'pnpm-lock.yaml',
  'bun.lock',
  'uv.lock',
  'poetry.lock',
  'Cargo.lock',
]);

/**
 * Defines the file name fragments that mark a file as generated or vendored.
 */
export const ExcludedNameMarkers: readonly string[] = [
  '.generated.',
  '.gen.',
  '.min.',
  '.snap',
  '.bundle.',
];

/**
 * Defines the path fragment that marks a file as local to one machine, which a sweep leaves out.
 */
export const LocalMarker = '.local.';

/**
 * Defines the pattern that marks a file's header as generated.
 *
 * The tag `@generated` matches anywhere. The phrases "auto-generated" and "automatically generated"
 * match only after a comment marker on the same line.
 */
export const GeneratedHeaderPattern =
  /@generated|(?<=^[ \t]*(?:\/\/|\/\*|\*|#|<!--|--)[^\n]*)(?:auto-?generated|automatically generated)/im;

/**
 * Defines the pattern of the warning against hand edits that a generated file's header carries.
 */
export const DoNotEditPattern = /DO NOT EDIT/;

/**
 * Defines how many bytes from the start of a file a sweep reads as its header.
 */
export const HeadByteCount = 1200;

/**
 * Defines the dotfiles a comment sweep rewrites although no extension it covers names them.
 */
export const IgnoreFileNames: ReadonlySet<string> = new Set([
  '.gitignore',
  '.dockerignore',
  '.prettierignore',
  '.gitattributes',
  '.nvmrc',
  '.npmignore',
  '.eslintignore',
]);

/**
 * Defines the pattern that admits any other `.*ignore` file to a comment sweep.
 */
export const IgnoreFilePattern = /^\.\w+ignore$/;

const DirectiveTags: readonly RegExp[] = [
  /eslint/,
  /@ts-/,
  /istanbul\s/,
  /c8\s/,
  /v8\s/,
  /prettier-ignore/,
  /cspell/,
  /#?region\b/,
  /#?endregion\b/,
  /@jsx/,
  /[#@]__PURE__/,
  /webpack/,
  /@vite-ignore/,
  /# sourceMappingURL/,
  /@ sourceURL/,
  /stylelint-/,
  /biome-ignore/,
  /global\b/,
  /globals\s/,
  /jshint/,
  /@license/,
  /@preserve/,
  /@vitest-environment/,
  /@jest-environment/,
  /noqa/,
  /type:\s*ignore/,
  /pyright:/,
  /shellcheck/,
  /hadolint/,
  /syntax=/,
  /escape=/,
  /yaml-language-server:/,
  /-\*- coding/,
  /frozen_string_literal/,
  /@type\b/,
  /@satisfies\b/,
  /@typedef\b/,
  /@inheritDoc/,
  /@internal\s*$/,
];

const StylesheetDirectiveTags: readonly RegExp[] = [
  /stylelint-/,
  /prettier-ignore/,
  /cspell[:-]/,
  /#?region/,
  /#?endregion/,
  /@license/,
  /@preserve/,
];

const alternationOf = (tags: readonly RegExp[]): string => tags.map(tag => tag.source).join('|');

/**
 * Defines the patterns that recognize a comment or line a tool reads rather than a person, such
 * as a lint directive, a shebang line or a triple-slash reference.
 */
export const CommentDirectives = {
  body: new RegExp(`^(?:${alternationOf(DirectiveTags)})`),
  marked: new RegExp(`^(?:\\/\\/|\\/\\*+|#)\\s*(?:${alternationOf(DirectiveTags)})`),
  reference: /^\/\/\/\s*<reference/,
  shebang: /^#!/,
  stylesheet: new RegExp(`^\\/\\*!|^\\/\\*\\s*(?:${alternationOf(StylesheetDirectiveTags)})`),
} as const;
