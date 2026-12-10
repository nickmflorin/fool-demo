import ts from 'typescript';

import type { LiteralNode } from './atoms.mts';

import { isStringChain, sourceFileOf } from '../../../../sweeps/index.mts';

/**
 * Defines a lone literal, or a sequence of adjacent string operands of one `+` chain, that is cut
 * into pieces as one unit.
 */
export interface StringRun {
  /**
   * The offset in the file just past the run's last operand.
   */
  readonly end: number;
  readonly literals: readonly LiteralNode[];
  /**
   * Whether the run is one literal standing alone rather than operands of a `+` chain.
   */
  readonly lone: boolean;
  /**
   * The run's first operand.
   */
  readonly node: ts.Node;
  /**
   * The reason the run is left as it is, or null where it may be rewritten.
   */
  readonly skip: null | string;
  /**
   * The offset in the file of the run's first character.
   */
  readonly start: number;
}

const SubstitutionMarker = '\u0001';
const SeparatorPattern = /[\s+()]/gu;

/**
 * Narrows a node to a string literal or a template literal, with or without substitutions.
 */
export const isLiteralNode = (node: ts.Node): node is LiteralNode =>
  ts.isStringLiteral(node) ||
  ts.isNoSubstitutionTemplateLiteral(node) ||
  ts.isTemplateExpression(node);

const isPlusBinary = (node: ts.Node): node is ts.BinaryExpression =>
  ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken;

/**
 * Flattens a left-nested `+` expression into its operands in source order, where any other
 * expression is its own one operand.
 */
export const operandsOf = (node: ts.Expression): ts.Expression[] =>
  isPlusBinary(node) ? [...operandsOf(node.left), node.right] : [node];

/**
 * Narrows a node to the outermost `+` of a left-nested chain, which no `+` holds as its left
 * operand.
 */
export const isPlusTreeRoot = (node: ts.Node): node is ts.BinaryExpression =>
  isPlusBinary(node) && !isPlusBinary(node.parent);

const literalLeavesOf = (node: ts.Node): LiteralNode[] => {
  if (isLiteralNode(node)) {
    return [node];
  }
  if (ts.isParenthesizedExpression(node)) {
    return literalLeavesOf(node.expression);
  }
  if (isPlusBinary(node)) {
    return [...literalLeavesOf(node.left), ...literalLeavesOf(node.right)];
  }
  return [];
};

/**
 * Tests whether a node is the direct right operand of a binary `+` expression.
 */
export const isRightOfPlus = (node: ts.Node): boolean =>
  isPlusBinary(node.parent) && node.parent.right === node;

/**
 * Counts the template substitutions in the literals a node is built from, its parenthesized and
 * nested `+` operands included.
 */
export const substitutionCountOf = (node: ts.Node): number =>
  literalLeavesOf(node).reduce(
    (count, literal) =>
      count + (ts.isTemplateExpression(literal) ? literal.templateSpans.length : 0),
    0,
  );

const isPrologueDirective = (node: ts.StringLiteral): boolean => {
  const statement = node.parent;
  if (!ts.isExpressionStatement(statement)) {
    return false;
  }
  const container = statement.parent;
  if (!ts.isSourceFile(container) && !ts.isBlock(container)) {
    return false;
  }
  if (ts.isBlock(container) && !ts.isFunctionLike(container.parent)) {
    return false;
  }
  return container.statements
    .slice(0, container.statements.indexOf(statement))
    .every(sibling => ts.isExpressionStatement(sibling) && ts.isStringLiteral(sibling.expression));
};

const isModuleSpecifierCall = (node: ts.Node): boolean =>
  ts.isCallExpression(node) &&
  (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
    (ts.isIdentifier(node.expression) && node.expression.text === 'require'));

const isConstAssertion = (node: ts.Node): boolean =>
  ts.isAsExpression(node) &&
  ts.isTypeReferenceNode(node.type) &&
  ts.isIdentifier(node.type.typeName) &&
  node.type.typeName.text === 'const';

const isNameOf = (parent: ts.Node, node: ts.Node): boolean =>
  ('name' in parent && parent.name === node) ||
  ('propertyName' in parent && parent.propertyName === node) ||
  ts.isComputedPropertyName(parent);

const ancestorReasonOf = (node: ts.Node): null | string => {
  for (let current: ts.Node = node.parent; ; current = current.parent) {
    if (
      ts.isImportDeclaration(current) ||
      ts.isExportDeclaration(current) ||
      ts.isExportAssignment(current) ||
      ts.isImportEqualsDeclaration(current) ||
      ts.isExternalModuleReference(current) ||
      ts.isModuleDeclaration(current) ||
      isModuleSpecifierCall(current)
    ) {
      return 'import';
    }
    if (ts.isTypeNode(current)) {
      return 'type-position';
    }
    if (ts.isEnumMember(current)) {
      return 'enum-member';
    }
    if (isConstAssertion(current)) {
      return 'const-assertion';
    }
    if (ts.isTaggedTemplateExpression(current)) {
      return 'tagged-template';
    }
    if (ts.isStatement(current) || ts.isFunctionLike(current) || ts.isClassLike(current)) {
      return null;
    }
  }
};

const loneReasonOf = (node: LiteralNode): null | string => {
  const { parent } = node;
  if (ts.isTaggedTemplateExpression(parent)) {
    return 'tagged-template';
  }
  if (ts.isJsxAttribute(parent)) {
    return 'jsx-attribute';
  }
  if (ts.isStringLiteral(node) && isPrologueDirective(node)) {
    return 'directive';
  }
  if (isNameOf(parent, node)) {
    return 'property-key';
  }
  return ancestorReasonOf(node);
};

const hasStrayText = (literals: readonly LiteralNode[], file: ts.SourceFile): boolean =>
  literals.some((literal, index) => {
    const next = literals.at(index + 1);
    return (
      next !== undefined &&
      file.text.slice(literal.end, next.getStart(file)).replace(SeparatorPattern, '') !== ''
    );
  });

/**
 * Lists every string run in a file, those inside template substitutions included, marking each run
 * the tool leaves as it is with the reason.
 */
export const runsOf = (file: ts.SourceFile): StringRun[] => {
  const runs: StringRun[] = [];

  const visitSubstitutions = (node: ts.Node): void => {
    for (const literal of literalLeavesOf(node)) {
      if (ts.isTemplateExpression(literal)) {
        for (const span of literal.templateSpans) {
          visit(span.expression);
        }
      }
    }
  };

  const addRun = (operands: readonly ts.Expression[], lone: boolean): void => {
    const literals = operands.flatMap(literalLeavesOf);
    const first = operands[0];
    const last = operands[operands.length - 1];
    const reason = lone ? loneReasonOf(literals[0]) : ancestorReasonOf(first);
    runs.push({
      end: last.end,
      literals,
      lone,
      node: first,
      skip: reason ?? (hasStrayText(literals, file) ? 'comment-in-chain' : null),
      start: first.getStart(file),
    });
    for (const operand of operands) {
      visitSubstitutions(operand);
    }
  };

  const visit = (node: ts.Node): void => {
    if (isLiteralNode(node)) {
      addRun([node], true);
      return;
    }
    if (isPlusTreeRoot(node)) {
      let pending: ts.Expression[] = [];
      for (const operand of operandsOf(node)) {
        if (isStringChain(operand)) {
          pending.push(operand);
          continue;
        }
        if (pending.length > 0) {
          addRun(pending, false);
          pending = [];
        }
        visit(operand);
      }
      if (pending.length > 0) {
        addRun(pending, false);
      }
      return;
    }
    ts.forEachChild(node, visit);
  };

  visit(file);
  return runs;
};

const HigherPrecedenceOperators: ReadonlySet<ts.SyntaxKind> = new Set([
  ts.SyntaxKind.AsteriskAsteriskToken,
  ts.SyntaxKind.AsteriskToken,
  ts.SyntaxKind.PercentToken,
  ts.SyntaxKind.SlashToken,
]);

/**
 * Tests whether a node replaced by a `+` chain must be parenthesized to keep the meaning of the
 * expression around it.
 */
export const needsParentheses = (node: ts.Node): boolean => {
  const { parent } = node;
  if (
    (ts.isPropertyAccessExpression(parent) ||
      ts.isElementAccessExpression(parent) ||
      ts.isCallExpression(parent)) &&
    parent.expression === node
  ) {
    return true;
  }
  if (
    ts.isPrefixUnaryExpression(parent) ||
    ts.isPostfixUnaryExpression(parent) ||
    ts.isTypeOfExpression(parent) ||
    ts.isVoidExpression(parent) ||
    ts.isAwaitExpression(parent) ||
    ts.isDeleteExpression(parent) ||
    ts.isNonNullExpression(parent) ||
    ts.isTypeAssertionExpression(parent)
  ) {
    return true;
  }
  if (ts.isBinaryExpression(parent)) {
    const operator = parent.operatorToken.kind;
    return (
      HigherPrecedenceOperators.has(operator) ||
      (operator === ts.SyntaxKind.MinusToken && parent.right === node)
    );
  }
  return false;
};

/**
 * Computes the text a sequence of literals concatenates to, with each template substitution kept as
 * its source text between marker characters.
 */
export const cookedOf = (literals: readonly LiteralNode[], file: ts.SourceFile): string =>
  literals
    .map(literal =>
      ts.isTemplateExpression(literal)
        ? literal.head.text +
          literal.templateSpans
            .map(
              span =>
                `${SubstitutionMarker}${span.expression.getText(file)}${SubstitutionMarker}` +
                span.literal.text,
            )
            .join('')
        : literal.text,
    )
    .join('');

/**
 * Computes the text a chain's source concatenates to, as {@link cookedOf} does, or null where the
 * source is not one string chain.
 */
export const cookedOfChainText = (chain: string): null | string => {
  const file = sourceFileOf(`(${chain});`, 'chain.ts');
  const [statement] = file.statements;
  if (file.statements.length !== 1 || !ts.isExpressionStatement(statement)) {
    return null;
  }
  return isStringChain(statement.expression)
    ? cookedOf(literalLeavesOf(statement.expression), file)
    : null;
};

const leadingOperandOf = (node: ts.Expression): ts.Expression =>
  isPlusBinary(node) ? leadingOperandOf(node.left) : node;

/**
 * Counts the template substitutions in the leading operand of a chain's source text, or in the
 * whole expression where it is not a `+` chain.
 *
 * Under ECMAScript's `+`, the left operand's conversion to a primitive (`Symbol.toPrimitive`,
 * `valueOf`, `toString`) runs after the right operand is evaluated, so the grouping decides whether
 * that conversion runs before or after a template substitution's side effects.
 */
export const leadingSubstitutionCountOfChainText = (chain: string): number =>
  sourceFileOf(`${chain};`, 'chain.ts').statements.reduce(
    (count, statement) =>
      count +
      (ts.isExpressionStatement(statement)
        ? substitutionCountOf(leadingOperandOf(statement.expression))
        : 0),
    0,
  );
