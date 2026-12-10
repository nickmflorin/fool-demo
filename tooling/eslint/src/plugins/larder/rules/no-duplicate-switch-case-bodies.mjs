import { chainRootNameOf } from '../ast/member-chains.mjs';
import { exitsControlFlow } from '../ast/statements.mjs';

const unitsOf = cases => {
  const units = [];
  let pending = [];
  for (const switchCase of cases) {
    pending.push(switchCase);
    if (switchCase.consequent.length > 0) {
      units.push(pending);
      pending = [];
    }
  }
  return units;
};

const bodyOf = unit => unit.at(-1).consequent;

const unitTerminates = unit => exitsControlFlow(bodyOf(unit).at(-1));

const holdsDefault = unit => unit.some(switchCase => switchCase.test === null);

const isMergeable = unit => !holdsDefault(unit) && unitTerminates(unit);

const readsNarrowedRoot = (sourceCode, unit, rootName) =>
  bodyOf(unit).some(statement =>
    sourceCode
      .getTokens(statement)
      .some(
        token => token.type === 'Identifier' && (rootName === null || token.value === rootName),
      ),
  );

const bodyKeyOf = (sourceCode, unit) =>
  JSON.stringify(
    bodyOf(unit).flatMap(statement => sourceCode.getTokens(statement).map(token => token.value)),
  );

const colonOf = (sourceCode, switchCase) =>
  sourceCode.getTokenAfter(switchCase.test, token => token.value === ':');

const labelTextOf = (sourceCode, switchCase) =>
  sourceCode.text.slice(switchCase.range[0], colonOf(sourceCode, switchCase).range[1]);

const indentationOf = (sourceCode, node) => {
  const line = sourceCode.lines[node.loc.start.line - 1];
  return line.slice(0, line.length - line.trimStart().length);
};

const hasCommentWithin = (sourceCode, start, end) =>
  sourceCode.getAllComments().some(comment => comment.range[0] < end && comment.range[1] > start);

const removalRangeOf = (cases, duplicate) => [
  cases[cases.indexOf(duplicate[0]) - 1].range[1],
  duplicate.at(-1).range[1],
];

const canFix = (sourceCode, cases, units, duplicateIndex, originalIndex) => {
  if (duplicateIndex === 0 || !unitTerminates(units[duplicateIndex - 1])) {
    return false;
  }
  const isReorderSafe =
    duplicateIndex === originalIndex + 1 ||
    units
      .slice(originalIndex + 1, duplicateIndex + 1)
      .every(unit => unit.every(switchCase => switchCase.test?.type === 'Literal'));
  if (!isReorderSafe) {
    return false;
  }
  const [start, end] = removalRangeOf(cases, units[duplicateIndex]);
  return !hasCommentWithin(sourceCode, start, end);
};

const mergeFixOf = (sourceCode, cases, original, duplicate) => fixer => {
  const anchor = original.at(-1);
  const indentation = indentationOf(sourceCode, anchor);
  const labels = duplicate
    .map(switchCase => `\n${indentation}${labelTextOf(sourceCode, switchCase)}`)
    .join('');
  return [
    fixer.insertTextAfterRange(colonOf(sourceCode, anchor).range, labels),
    fixer.removeRange(removalRangeOf(cases, duplicate)),
  ];
};

/**
 * Defines the rule that reports a switch case whose terminating body repeats an earlier case's
 * body, and fixes it by listing the duplicate's labels with the original's.
 *
 * The rule leaves out a case holding `default`, a body that does not terminate and a body that
 * reads the switched object, whose type each label narrows differently. Where the discriminant has
 * no root name, as with a call, `this.x` or a literal, any body containing an identifier counts as
 * reading it.
 *
 * The fix is withheld, and the duplicate still reported, where the duplicate does not directly
 * follow its original and a label between them, or one of its own, is not a literal. A switch runs
 * the first case whose label matches, in source order, and a label that is not a literal, as under
 * `switch (true)`, can match the same value as a moved one, so the move can change which case runs.
 *
 * @type {import('eslint').Rule.RuleModule}
 */
export const NoDuplicateSwitchCaseBodiesRule = {
  create: context => ({
    SwitchStatement: node => {
      const units = unitsOf(node.cases);
      const originals = new Map();
      const rootName = chainRootNameOf(node.discriminant);
      units.forEach((unit, unitIndex) => {
        if (!isMergeable(unit) || readsNarrowedRoot(context.sourceCode, unit, rootName)) {
          return;
        }
        const key = bodyKeyOf(context.sourceCode, unit);
        const original = originals.get(key);
        if (original === undefined) {
          originals.set(key, unit);
          return;
        }
        context.report({
          data: { line: original[0].loc.start.line },
          fix: canFix(context.sourceCode, node.cases, units, unitIndex, units.indexOf(original))
            ? mergeFixOf(context.sourceCode, node.cases, original, unit)
            : null,
          messageId: 'duplicateBody',
          node: unit.at(-1),
        });
      });
    },
  }),
  meta: {
    docs: {
      description: 'Require switch cases that share a body to list their labels together.',
    },
    fixable: 'code',
    messages: {
      duplicateBody:
        'This case repeats the body of the case at line {{line}}. List the case labels together ' +
        'and write the body once. See ' +
        'docs/wiki/practices/code-quality/typescript/exhaustiveness.md.',
    },
    schema: [],
    type: 'suggestion',
  },
};
