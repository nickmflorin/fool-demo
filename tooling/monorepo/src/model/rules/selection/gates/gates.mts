/**
 * Decides which write-only rules a write can break, from the statements or markdown blocks of the
 * file the write changes, read in the file as the write leaves it.
 *
 * A gate stands only for a rule about a construct a pattern can find in the file, such as a margin
 * utility or a `memo` component, because a file that does not carry the construct cannot break the
 * rule. A rule about what the code means can be broken by a write that carries nothing a pattern
 * recognizes, so it has no gate here and holds every write its globs select until it has been read.
 */
import type { ScannedText, WrittenText } from './types.mts';
import type { DeclarationKind } from '../../../../config/jsdoc.mts';
import type { GatedRule, TextGatedRule } from '../../../../config/rules.mts';
import type ts from 'typescript';

import { isJsxPath, isScriptPath } from '../../../../config/extensions.mts';
import { BlockGatedRules, RuleId, TextGatedRules } from '../../../../config/rules.mts';
import { isStaticImportStatement } from '../../../../imports/static-imports.mts';
import { changesOnlyStatements, touchedUnitsOf } from '../../../../source/changes.mts';
import { blankLiterals, withoutComments } from '../../../../source/code-view.mts';
import { parseJsdocBlocks } from '../../../jsdoc/blocks.mts';

import { TextDetectors } from './detectors.mts';
import { changedKeysOf } from './manifest.mts';

/**
 * Defines the JSDoc leaves a block gates, by the kind of declaration beneath it.
 *
 * Every other leaf decides whether its declaration earns a block at all, so a declaration with no
 * block is where that decision is made and those leaves hold on path alone. A block whose
 * declaration cannot be classified gates the file and component leaves, since either could govern
 * it.
 */
const GatedLeavesByKind: Record<DeclarationKind, readonly GatedRule[]> = {
  accessor: [],
  class: [],
  component: [RuleId.JsdocComponents],
  constant: [],
  enum: [],
  'enum-member': [],
  file: [RuleId.JsdocFile],
  function: [],
  hook: [],
  local: [],
  member: [],
  method: [],
  'record-type': [],
  type: [],
  unknown: [RuleId.JsdocComponents, RuleId.JsdocFile],
  'utility-type': [],
};

/**
 * Defines the stem of every rule a gate can hold a write on, each once.
 */
export const GateStems: readonly GatedRule[] = [
  ...new Set([...BlockGatedRules, ...TextGatedRules]),
];

/**
 * Defines the prose-scoped gates whose construct is a declaration, a component or a class-list
 * constant, which a write exercises by adding the declaration with no block. Every other
 * prose-scoped gate fires only where a comment is present.
 */
export const ProseDeclarationGates = [
  RuleId.JsdocComponents,
  RuleId.JsdocExtractionClassLists,
] as const satisfies readonly GatedRule[];

/**
 * Narrows a rule stem read from the library to one a gate can hold a write on.
 *
 * @param {string} stem The rule's stem: library-relative, without the suffix.
 *
 * @returns {boolean} Whether a gate stands for the rule.
 */
export const isGatedStem = (stem: string): stem is GatedRule =>
  GateStems.includes(stem as GatedRule);

/**
 * Defines the rules whose gate reads a fact of the whole file rather than a construct a write
 * makes, so they read the file whatever the write changes.
 *
 * An import or a destructuring of `process` at the top of a file stands for an environment read
 * anywhere below it, in a statement that carries neither. A top-level `await` reaches the same way:
 * an edit adding a module-scope `const s = load()` above it touches a statement with no async
 * token.
 */
const WholeFileRules: ReadonlySet<TextGatedRule> = new Set([
  RuleId.AgentFrontmatter,
  RuleId.AsyncConcurrency,
  RuleId.EnvironmentVariables,
  RuleId.MenuItemLabels,
]);

const ExclusiveGates = {
  [RuleId.RelativeImports]: isStaticImportStatement,
  [RuleId.ToolingLayers]: isStaticImportStatement,
} satisfies Partial<Record<TextGatedRule, (statement: ts.Statement) => boolean>>;

export const isExclusiveWrite = ({ before, repoPath, text }: WrittenText): boolean =>
  changesOnlyStatements(text, {
    before,
    isUnit: statement => Object.values(ExclusiveGates).some(isConstruct => isConstruct(statement)),
    repoPath,
  });

const scannedOf = (
  write: WrittenText,
  { changedKeys, text }: Pick<ScannedText, 'changedKeys' | 'text'>,
): ScannedText => {
  const code = isScriptPath(write.repoPath) ? blankLiterals(text) : text;
  return {
    ...write,
    changedKeys,
    code,
    syntax: isScriptPath(write.repoPath) ? withoutComments(code) : code,
    text,
  };
};

/**
 * Lists the stems of the rules a write can break, in a stable order, from the JSDoc blocks and the
 * constructs in the statements or markdown blocks the write changes, or in the whole file where the
 * write creates it.
 *
 * @param {WrittenText} write The path and the file's text.
 *
 * @returns {GatedRule[]} The rule stems, each once, in the order they were found.
 */
export const gatedStemsFor = (write: WrittenText): GatedRule[] => {
  const stems = new Set<GatedRule>();
  const changedKeys = changedKeysOf(write);
  const whole = scannedOf(write, { changedKeys, text: write.text });
  const touched = scannedOf(write, { changedKeys, text: touchedUnitsOf(write.text, write) });
  if (isScriptPath(write.repoPath)) {
    for (const block of parseJsdocBlocks(touched.code, { isTsx: isJsxPath(write.repoPath) })) {
      for (const leaf of GatedLeavesByKind[block.kind]) {
        stems.add(leaf);
      }
    }
  }
  for (const rule of TextGatedRules) {
    if (TextDetectors[rule](WholeFileRules.has(rule) ? whole : touched)) {
      stems.add(rule);
    }
  }
  return [...stems];
};

/**
 * Defines the write a {@link GateTest} judges: its path and the text it touches.
 */
export interface GateProbe {
  /**
   * Whether the write stands for the whole file, which stands in for the hand-run audit's proxy for
   * a create.
   */
  readonly isWholeFile: boolean;
  readonly repoPath: string;
  readonly text: string;
}

/**
 * Defines a test that says whether a write exercises a rule, in place of the rule's own gate.
 */
export type GateTest = (probe: GateProbe) => boolean;

/**
 * Owns which rules are gated and which of them a write exercises, with the tests of chosen rules
 * replaced.
 *
 * A replay with proposed detectors is a second adapter beside production, and the table is the one
 * seam between them. The table covers gate membership as well as detectors, because a gateless rule
 * holds every governed write.
 */
export class GateTable {
  public static readonly Production = new GateTable(new Map());
  readonly #replaced: ReadonlyMap<string, GateTest>;

  private constructor(replaced: ReadonlyMap<string, GateTest>) {
    this.#replaced = replaced;
  }

  public isGated(stem: string): boolean {
    return this.#replaced.has(stem) || isGatedStem(stem);
  }

  public replacing(stem: string, test: GateTest): GateTable {
    return new GateTable(new Map([...this.#replaced, [stem, test]]));
  }

  public stemsFor(write: WrittenText): string[] {
    const stems = gatedStemsFor(write);
    if (this.#replaced.size === 0) {
      return stems;
    }
    const probe: GateProbe = {
      isWholeFile: write.before === undefined,
      repoPath: write.repoPath,
      text: touchedUnitsOf(write.text, write),
    };
    return [
      ...stems.filter(stem => !this.#replaced.has(stem)),
      ...[...this.#replaced].flatMap(([stem, test]) => (test(probe) ? [stem] : [])),
    ];
  }
}
