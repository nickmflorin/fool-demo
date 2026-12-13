import type { FindingTool, Severity } from '../mission-control/src/events.ts';

export interface Rule {
  id: string;
  title: string;
  topic: string;
}

const TopicOfFolder: Record<string, string> = {
  architecture: 'Architecture',
  'code-organization': 'Code Organization',
  commenting: 'Commenting',
  documentation: 'Documentation',
  'error-handling': 'Error Handling',
  style: 'Style',
  testing: 'Testing',
  typescript: 'TypeScript',
  workflow: 'Workflow',
};

const rule = (id: string, title: string): Rule => {
  const folder = id.split('/').at(-2) ?? id;
  return { id, title, topic: TopicOfFolder[folder] ?? folder };
};

/**
 * Defines how many rules the library holds under each topic, the most a node can read under it.
 */
export const LibraryCounts: Readonly<Record<string, number>> = {
  Architecture: 7,
  'Code Organization': 12,
  Commenting: 19,
  Documentation: 22,
  'Error Handling': 4,
  Style: 10,
  Testing: 7,
  TypeScript: 26,
  Workflow: 36,
};

/**
 * Defines real rules of the library, by the topic (folder) an agent loads them under.
 */
export const RuleBook: Record<string, readonly Rule[]> = {
  Architecture: [
    rule('architecture/domain-placement', 'Domain Placement'),
    rule('architecture/validation-doctrine', 'Validation Doctrine'),
  ],
  'Code Organization': [
    rule('code-quality/code-organization/module-depth', 'Module Depth'),
    rule('code-quality/code-organization/file-names', 'File Names'),
    rule('code-quality/code-organization/barrels', 'Barrels'),
    rule('code-quality/code-organization/modularization', 'Modularization'),
    rule('code-quality/code-organization/relative-imports', 'Relative Imports'),
  ],
  Commenting: [rule('code-quality/style/commenting/comments', 'Comments')],
  Documentation: [
    rule('documentation/prose-style', 'Prose Style'),
    rule('documentation/complete-sentences', 'Complete Sentences'),
    rule('documentation/section-structure', 'Section Structure'),
    rule('documentation/document-placement', 'Document Placement'),
  ],
  'Error Handling': [
    rule('code-quality/error-handling/custom-errors', 'Custom Errors'),
    rule('code-quality/error-handling/result-pattern', 'Result Pattern'),
    rule('code-quality/error-handling/surfacing', 'Surfacing'),
    rule('code-quality/error-handling/try-scope', 'Try Scope'),
  ],
  Style: [
    rule('code-quality/style/variable-naming', 'Variable Naming'),
    rule('code-quality/style/function-declarations', 'Function Declarations'),
    rule('code-quality/style/lookup-misses', 'Lookup Misses'),
    rule('code-quality/style/strings', 'Strings'),
  ],
  Testing: [
    rule('code-quality/testing/spec-placement', 'Spec Placement'),
    rule('code-quality/testing/spec-structure', 'Spec Structure'),
    rule('code-quality/testing/assertion-style', 'Assertion Style'),
    rule('code-quality/testing/safety-standards', 'Safety Standards'),
  ],
  TypeScript: [
    rule('code-quality/typescript/function-signatures', 'Function Signatures'),
    rule('code-quality/typescript/exhaustiveness', 'Exhaustiveness'),
    rule('code-quality/typescript/discriminated-unions', 'Discriminated Unions'),
    rule('code-quality/typescript/conditional-branching', 'Conditional Branching'),
    rule('code-quality/typescript/indexed-access', 'Indexed Access'),
    rule('code-quality/typescript/compile-time-errors', 'Compile-Time Errors'),
  ],
  Workflow: [
    rule('workflow/change-scope', 'Change Scope'),
    rule('workflow/defects-in-the-diff', 'Defects in the Diff'),
  ],
};

/**
 * Describes a problem a check can find in a write, and who repairs it.
 */
export interface FindingShape {
  by: 'agent' | 'autofix' | 'formatter';
  defect?: string;
  message: string;
  rule: string;
  stage: 'after-write' | 'commit' | 'push' | 'stop';
  tool: FindingTool;
}

/**
 * Defines the ESLint defects a run plants at the end of a turn, where it plants one for sure.
 */
export const PlantedLintDefects: readonly string[] = [
  'explicit-any',
  'let-const',
  'loose-equality',
  'unused-variable',
];

/**
 * Defines the write-time problems, keyed by the trouble injector's catalogue id.
 */
export const WriteFindings: readonly FindingShape[] = [
  {
    by: 'formatter',
    defect: 'format-slip',
    message: 'stray spaces and double quotes',
    rule: 'prettier',
    stage: 'after-write',
    tool: 'prettier',
  },
  {
    by: 'autofix',
    defect: 'let-const',
    message: "'total' is never reassigned. Use 'const' instead",
    rule: 'prefer-const',
    stage: 'stop',
    tool: 'eslint',
  },
  {
    by: 'agent',
    defect: 'unused-variable',
    message: "'previous' is assigned a value but never used",
    rule: '@typescript-eslint/no-unused-vars',
    stage: 'stop',
    tool: 'eslint',
  },
  {
    by: 'agent',
    defect: 'loose-equality',
    message: "Expected '===' and instead saw '=='",
    rule: 'eqeqeq',
    stage: 'stop',
    tool: 'eslint',
  },
  {
    by: 'agent',
    defect: 'misspelling',
    // cspell:disable-next-line
    message: 'Unknown word: "quantites"',
    rule: 'unknown-word',
    stage: 'stop',
    tool: 'cspell',
  },
  {
    by: 'agent',
    defect: 'type-error',
    message: "Argument of type 'Quantity | undefined' is not assignable to 'Quantity'",
    rule: 'TS2345',
    stage: 'push',
    tool: 'typescript',
  },
  {
    by: 'agent',
    defect: 'explicit-any',
    message: 'Unexpected any. Specify a different type',
    rule: '@typescript-eslint/no-explicit-any',
    stage: 'stop',
    tool: 'eslint',
  },
  {
    by: 'agent',
    message: 'a new spec sits beside its source instead of under tests/',
    rule: 'spec-placement',
    stage: 'commit',
    tool: 'rules',
  },
];

/**
 * Describes a review finding a lens, a rule slice or the test reviewer may raise.
 */
export interface FindingSeed {
  body: string;
  severity: Severity;
  title: string;
}

export const LensNames = ['correctness', 'error handling', 'naming'] as const;

/**
 * Defines the generic findings a reviewer raises on any change, by the worker that raises them.
 */
export const GenericFindings: Record<string, readonly FindingSeed[]> = {
  correctness: [
    {
      body: 'This returns early for an empty list, so the total is `undefined` rather than zero.',
      severity: 'high',
      title: 'empty input returns undefined',
    },
    {
      body: 'The comparison runs before the conversion, so mixed units compare raw amounts.',
      severity: 'medium',
      title: 'compares before converting units',
    },
  ],
  'error handling': [
    {
      body:
        'A lookup miss throws a bare `Error`; ' +
        'the package raises `PantryError` everywhere else.',
      severity: 'medium',
      title: 'bare Error on a lookup miss',
    },
  ],
  naming: [
    {
      body: '`amt` reads as a typo; the rest of the module says `amount`.',
      severity: 'low',
      title: 'unclear name `amt`',
    },
    {
      body: 'The helper takes four positional arguments; an options object would name them.',
      severity: 'low',
      title: 'four positional arguments',
    },
  ],
  rules: [
    {
      body: 'This switch has no `default` that proves exhaustiveness (Exhaustiveness).',
      severity: 'medium',
      title: 'switch is not exhaustive',
    },
    {
      body: 'The JSDoc opens with a caption; a function opens on a predicate (Comments).',
      severity: 'low',
      title: 'JSDoc opens with a caption',
    },
    {
      body: 'The new file name does not say what it holds (File Names).',
      severity: 'low',
      title: 'file name too generic',
    },
  ],
  tests: [
    {
      body: 'No spec covers the boundary itself, only either side of it.',
      severity: 'medium',
      title: 'boundary has no spec',
    },
    {
      body: 'The spec asserts `toBeTruthy`; the rule asks for the exact value.',
      severity: 'low',
      title: 'loose assertion',
    },
  ],
  types: [
    {
      body: 'The result is cast with `as`; a type guard would let the compiler check it.',
      severity: 'medium',
      title: 'cast instead of a guard',
    },
  ],
};
