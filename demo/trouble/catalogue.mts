/* cspell:ignore recieve quantitiy quantites expirey availible seperate untill
   cspell:ignore whcih itmes retuns opend dayz */
/**
 * The catalogue of defects the trouble injector plants, each tied to the stage of the machinery
 * that catches it first and to who resolves it. Every transform is pure: it takes a file's text and
 * returns the text with one defect in it, or null where the defect has nowhere to go.
 */

export type Stage = 'after-write' | 'ci' | 'commit' | 'push' | 'stop' | 'write-gate';

export type FindingTool =
  | 'cspell'
  | 'eslint'
  | 'jsdoc'
  | 'prettier'
  | 'rules'
  | 'tests'
  | 'typescript'
  | 'validators';

export type FixedBy = 'agent' | 'autofix' | 'formatter';

/**
 * One planted defect: the new text, the one-based line it sits on, and a marker whose presence in
 * the file says the defect is still there.
 */
export interface Injection {
  readonly line: number;
  readonly marker: string;
  readonly source: string;
}

export interface Defect {
  readonly apply: (source: string, path: string) => Injection | null;
  /**
   * Who resolves it once it is caught.
   */
  readonly by: FixedBy;
  readonly id: string;
  /**
   * Whether `trouble plant` can commit it onto a branch.
   */
  readonly plantable: boolean;
  /**
   * The rule the finding carries, as the tool names it.
   */
  readonly rule: string;
  /**
   * The stage that catches it first.
   */
  readonly stage: Stage;
  readonly title: string;
  readonly tool: FindingTool;
  /**
   * Whether the write-time hook may plant it in a file an agent just wrote.
   */
  readonly writeTime: boolean;
}

const isTestPath = (path: string): boolean => /\.(test|spec)\.m?[jt]sx?$/.test(path);

const isCommentLine = (line: string): boolean => /^\s*(\/\/|\/\*|\*)/.test(line);

/**
 * Replaces the first line a predicate picks with the lines a transform returns.
 */
/**
 * The 1-based lines a defect may land on while `applyDefect` runs, or null for any line.
 */
let scope: null | ReadonlySet<number> = null;

const inScope = (index: number): boolean => scope === null || scope.has(index + 1);

/**
 * Applies a defect to a source, landing it only on the given lines (1-based) where they are given,
 * so a plant in an Edit sits on a line that edit wrote rather than on code the agent never touched.
 */
export const applyDefect = (
  defect: Defect,
  source: string,
  path: string,
  within: null | ReadonlySet<number> = null,
): Injection | null => {
  scope = within;
  try {
    return defect.apply(source, path);
  } finally {
    scope = null;
  }
};

const replaceLine = (
  source: string,
  pick: (line: string, index: number, lines: readonly string[]) => boolean,
  transform: (line: string) => null | string,
  markerOf: (replaced: string) => string = replaced => replaced,
): Injection | null => {
  const lines = source.split('\n');
  for (const [index, line] of lines.entries()) {
    if (!inScope(index) || !pick(line, index, lines)) {
      continue;
    }
    const replaced = transform(line);
    if (replaced === null || replaced === line) {
      continue;
    }
    const marker = markerOf(replaced);
    if (source.includes(marker)) {
      continue;
    }
    lines[index] = replaced;
    return { line: index + 1, marker, source: lines.join('\n') };
  }
  return null;
};

const insertAfter = (
  source: string,
  pick: (line: string, index: number, lines: readonly string[]) => boolean,
  inserted: (line: string) => string,
): Injection | null => {
  const lines = source.split('\n');
  const index = lines.findIndex((line, at) => inScope(at) && pick(line, at, lines));
  if (index < 0) {
    return null;
  }
  const line = inserted(lines[index] ?? '');
  if (source.includes(line)) {
    return null;
  }
  lines.splice(index + 1, 0, line);
  return { line: index + 2, marker: line, source: lines.join('\n') };
};

const indentOf = (line: string): string => /^\s*/.exec(line)?.[0] ?? '';

const freshName = (source: string, base: string): string => {
  let name = base;
  for (let suffix = 2; new RegExp(`\\b${name}\\b`).test(source); suffix += 1) {
    name = `${base}${String(suffix)}`;
  }
  return name;
};

const FormatSlip: Defect = {
  apply: source =>
    replaceLine(
      source,
      line => !isCommentLine(line) && /^\s*(export\s+)?(const|let)\s+\w+[^=]* = .*;$/.test(line),
      line => line.replace(' = ', '   =   ').replaceAll(/'([^'"\\]*)'/g, '"$1"'),
    ),
  by: 'formatter',
  id: 'format-slip',
  plantable: false,
  rule: 'prettier',
  stage: 'after-write',
  title: 'A formatting slip: stray spaces and double quotes',
  tool: 'prettier',
  writeTime: true,
};

const LetForConst: Defect = {
  apply: source =>
    replaceLine(
      source,
      line => /^\s+const \w+ = /.test(line) || /^(export )?const \w+ = /.test(line),
      line => line.replace(/\bconst (\w+) = /, 'let $1 = '),
    ),
  by: 'autofix',
  id: 'let-const',
  plantable: true,
  rule: 'prefer-const',
  stage: 'stop',
  title: 'A `let` that is never reassigned',
  tool: 'eslint',
  writeTime: true,
};

const UnusedVariable: Defect = {
  apply: source => {
    const name = freshName(source, 'draftTotal');
    return insertAfter(
      source,
      line =>
        !isCommentLine(line) &&
        /(=>|\bfunction\b[^(]*\([^)]*\)[^{]*)\s*\{$/.test(line) &&
        !/^\s*(if|for|while|switch)\b/.test(line),
      line => `${indentOf(line)}  const ${name} = 0;`,
    );
  },
  by: 'agent',
  id: 'unused-variable',
  plantable: true,
  rule: '@typescript-eslint/no-unused-vars',
  stage: 'stop',
  title: 'A variable assigned and never used',
  tool: 'eslint',
  writeTime: true,
};

const FloatingPromise: Defect = {
  apply: source =>
    insertAfter(
      source,
      line =>
        !isCommentLine(line) &&
        /(=>|\bfunction\b[^(]*\([^)]*\)[^{]*)\s*\{$/.test(line) &&
        !/^\s*(if|for|while|switch|describe)\b/.test(line) &&
        !/\bdescribe\(/.test(line),
      line => `${indentOf(line)}  Promise.resolve(${/\((\w+)[:,)]/.exec(line)?.[1] ?? 'null'});`,
    ),
  by: 'agent',
  id: 'floating-promise',
  plantable: true,
  rule: '@typescript-eslint/no-floating-promises',
  stage: 'commit',
  title: 'A promise left floating (only the typed lint at a commit sees it)',
  tool: 'eslint',
  writeTime: true,
};

const ExplicitAny: Defect = {
  apply: source =>
    replaceLine(
      source,
      line => !isCommentLine(line) && /(=>|\bfunction\b)/.test(line),
      line => line.replace(/\((\w+): (string|number|boolean|[A-Z]\w*)([,)])/, '($1: any$3'),
    ),
  by: 'agent',
  id: 'explicit-any',
  plantable: true,
  rule: '@typescript-eslint/no-explicit-any',
  stage: 'stop',
  title: 'A parameter typed `any`',
  tool: 'eslint',
  writeTime: true,
};

const LooseEquality: Defect = {
  apply: source =>
    replaceLine(
      source,
      line => !isCommentLine(line) && / [!=]== /.test(line),
      line => line.replace(/ ([!=])== /, ' $1= '),
    ),
  by: 'agent',
  id: 'loose-equality',
  plantable: true,
  rule: 'eqeqeq',
  stage: 'stop',
  title: 'A loose `==` comparison',
  tool: 'eslint',
  writeTime: true,
};

/**
 * Defines the words the misspelling defect swaps, most distinctive first.
 */
export const Misspellings: readonly (readonly [string, string])[] = [
  ['receive', 'recieve'],
  ['quantity', 'quantitiy'],
  ['quantities', 'quantites'],
  ['expiry', 'expirey'],
  ['available', 'availible'],
  ['separate', 'seperate'],
  ['until', 'untill'],
  ['which', 'whcih'],
  ['items', 'itmes'],
  ['returns', 'retuns'],
  ['opened', 'opend'],
  ['days', 'dayz'],
];

const misspelledLine = (line: string): null | string => {
  for (const [word, wrong] of Misspellings) {
    const pattern = new RegExp(`\\b${word}\\b`, 'i');
    const match = pattern.exec(line);
    if (match !== null) {
      const found = match[0];
      const replacement = /^[A-Z]/.test(found)
        ? `${wrong.charAt(0).toUpperCase()}${wrong.slice(1)}`
        : wrong;
      return line.replace(pattern, replacement);
    }
  }
  return null;
};

const Misspelling: Defect = {
  apply: source =>
    replaceLine(source, line => isCommentLine(line), misspelledLine) ??
    replaceLine(
      source,
      line =>
        /'[^']*\b[a-z]{3,}\b[^']*'/.test(line) &&
        !/^\s*import\b|\bfrom\s+'|\b(import|require)\(/.test(line),
      line => {
        for (const literal of line.match(/'[^']*'/g) ?? []) {
          const misspelled = misspelledLine(literal);
          if (misspelled !== null) {
            return line.replace(literal, misspelled);
          }
        }
        return null;
      },
    ),
  by: 'agent',
  id: 'misspelling',
  plantable: true,
  rule: 'unknown-word',
  stage: 'stop',
  title: 'A misspelled word in a comment or a message',
  tool: 'cspell',
  writeTime: true,
};

const JsdocOpener: Defect = {
  apply: (source, path) => {
    if (isTestPath(path)) {
      return null;
    }
    const lines = source.split('\n');
    for (const [index, line] of lines.entries()) {
      if (!/^\s*\* Defines /.test(line)) {
        continue;
      }
      const replaced = line.replace('* Defines the ', '* The ').replace('* Defines ', '* The ');
      lines[index] = replaced;
      return { line: index + 1, marker: replaced, source: lines.join('\n') };
    }
    const declaration = lines.findIndex(
      (line, index) =>
        /^export const (\w+) = (?!.*=>)(?!\s*\().+/.test(line) &&
        !(lines[index - 1] ?? '').trim().endsWith('*/'),
    );
    if (declaration < 0) {
      return null;
    }
    const name = /^export const (\w+)/.exec(lines[declaration] ?? '')?.[1] ?? 'value';
    const block = ['/**', ` * The ${name} value.`, ' */'];
    lines.splice(declaration, 0, ...block);
    return { line: declaration + 2, marker: block[1] ?? '', source: lines.join('\n') };
  },
  by: 'agent',
  id: 'jsdoc-opener',
  plantable: true,
  rule: 'jsdoc-shape',
  stage: 'stop',
  title: 'A JSDoc block on a constant that does not open on "Defines"',
  tool: 'jsdoc',
  writeTime: true,
};

const TypeError: Defect = {
  apply: (source, path) => {
    if (isTestPath(path)) {
      return null;
    }
    const swapped = replaceLine(
      source,
      line => !isCommentLine(line) && /\.reduce\(.*, 0\)/.test(line),
      line => line.replace(/, 0\)/, ", '0')"),
    );
    if (swapped !== null) {
      return swapped;
    }
    const line = "export const plannedCount: number = 'none';";
    if (source.includes(line)) {
      return null;
    }
    const text = source.endsWith('\n') ? `${source}${line}\n` : `${source}\n${line}\n`;
    return { line: text.split('\n').length - 1, marker: line, source: text };
  },
  by: 'agent',
  id: 'type-error',
  plantable: true,
  rule: 'TS2322',
  stage: 'ci',
  title: 'A value of the wrong type',
  tool: 'typescript',
  writeTime: false,
};

const FailingAssertion: Defect = {
  apply: (source, path) => {
    if (!isTestPath(path)) {
      return null;
    }
    return replaceLine(
      source,
      line => /\.toBe\((true|false|-?\d+)\)/.test(line),
      line =>
        line.replace(/\.toBe\((true|false|-?\d+)\)/, (_whole, value: string) => {
          if (value === 'true') {
            return '.toBe(false)';
          }
          if (value === 'false') {
            return '.toBe(true)';
          }
          return `.toBe(${String(Number(value) + 1)})`;
        }),
    );
  },
  by: 'agent',
  id: 'failing-assertion',
  plantable: true,
  rule: 'assertion',
  stage: 'ci',
  title: 'An assertion that expects the wrong value',
  tool: 'tests',
  writeTime: false,
};

const GateHold: Defect = {
  apply: () => null,
  by: 'agent',
  id: 'gate-hold',
  plantable: false,
  rule: 'write-gate',
  stage: 'write-gate',
  title:
    'A write to a file whose rules are unread (happens on its own on the first write to each file)',
  tool: 'rules',
  writeTime: false,
};

/**
 * Defines every defect, in the order the write-time injector rotates through them.
 */
export const Catalogue: readonly Defect[] = [
  FormatSlip,
  LetForConst,
  Misspelling,
  UnusedVariable,
  LooseEquality,
  JsdocOpener,
  ExplicitAny,
  FloatingPromise,
  TypeError,
  FailingAssertion,
  GateHold,
];

export const defectNamed = (id: string): Defect | undefined =>
  Catalogue.find(defect => defect.id === id);

/**
 * Defines the folders of the dummy product, the only code the injector ever changes.
 */
export const ProductRoots: readonly string[] = [
  'packages/units/',
  'packages/pantry/',
  'services/api/',
  'clis/larder/',
];

/**
 * Checks whether a repository-relative path is product code the injector may change.
 */
export const isProductFile = (path: string): boolean =>
  ProductRoots.some(root => path.startsWith(root)) &&
  /\.m?ts$/.test(path) &&
  !path.includes('/node_modules/') &&
  !path.endsWith('.d.ts') &&
  !/(^|\/)(vitest|eslint)\.config/.test(path);
