const SetOffTypes = new Set([
  'ClassDeclaration',
  'FunctionDeclaration',
  'TSDeclareFunction',
  'TSInterfaceDeclaration',
]);

const FunctionInitTypes = new Set(['ArrowFunctionExpression', 'FunctionExpression']);

const OverloadSignatureTypes = new Set(['TSDeclareFunction']);

/**
 * @typedef {(
 *   | import('estree').Directive
 *   | import('estree').ModuleDeclaration
 *   | import('estree').Statement
 * )} BodyStatement
 * @typedef {(
 *   | import('estree').Node
 *   | NonNullable<import('estree').ExportDefaultDeclaration['declaration']>
 * )} Declaration
 */

/**
 * @param {BodyStatement} statement A statement of a body, an export included.
 *
 * @returns {Declaration} The declaration the statement carries.
 */
const declarationOf = statement =>
  statement.type === 'ExportDefaultDeclaration' || statement.type === 'ExportNamedDeclaration'
    ? (statement.declaration ?? statement)
    : statement;

/**
 * @param {Declaration} declaration The declaration a statement carries.
 *
 * @returns {boolean} Whether each of its declarators is initialized with a function.
 */
const isFunctionBinding = declaration =>
  declaration.type === 'VariableDeclaration' &&
  (declaration.kind === 'const' || declaration.kind === 'let') &&
  declaration.declarations.every(
    declarator => declarator.init != null && FunctionInitTypes.has(declarator.init.type),
  );

/**
 * A single-line declaration may touch its neighbors, as the source-text convention allows.
 *
 * @param {BodyStatement} statement A statement of a body, an export included.
 *
 * @returns {boolean} Whether a blank line sets the statement off from its neighbors.
 */
const isSetOff = statement =>
  statement.loc != null &&
  statement.loc.start.line !== statement.loc.end.line &&
  (SetOffTypes.has(declarationOf(statement).type) ||
    isFunctionBinding(declarationOf(statement)) ||
    (statement.type === 'ExportDefaultDeclaration' &&
      FunctionInitTypes.has(statement.declaration.type)));

const nameOf = declaration => declaration.id?.name;

/**
 * TypeScript's convention keeps a function's overload signatures together and directly on its
 * implementation, so the pair owes no blank line. TypeScript also requires every signature of an
 * overload set to share one name, so a `declare function` followed by a function of another name
 * is two functions and owes one.
 *
 * @param {BodyStatement} previous The earlier statement of the pair.
 * @param {BodyStatement} next The statement directly after it.
 *
 * @returns {boolean}
 *   Whether the pair is an overload signature and the signature or implementation of the same name
 *   after it.
 */
const isOverloadSequence = (previous, next) =>
  OverloadSignatureTypes.has(declarationOf(previous).type) &&
  (OverloadSignatureTypes.has(declarationOf(next).type) ||
    declarationOf(next).type === 'FunctionDeclaration') &&
  nameOf(declarationOf(previous)) === nameOf(declarationOf(next));

/**
 * A following `return` is exempt, because the convention against a blank line before a `return`
 * ranks first.
 *
 * @param {BodyStatement} previous The earlier statement of the pair.
 * @param {BodyStatement} next The statement directly after it.
 *
 * @returns {boolean} Whether a blank line has to separate the two.
 */
const owesBlankLine = (previous, next) =>
  next.type !== 'ReturnStatement' &&
  !isOverloadSequence(previous, next) &&
  (isSetOff(previous) || isSetOff(next));

/**
 * Defines the rule that sets a multi-line function, overload signature, `declare function`, class
 * or interface, and a multi-line const or let bound to a function, off from its neighbors by one
 * blank line.
 *
 * The vendor's `padding-line-between-statements` has no selector for a const bound to a function:
 * `multiline-const` forced a blank line around every multi-line object or array const, and
 * `block-like` would pull in control flow. The developer decided the convention covers functions,
 * classes and interfaces alone, so the rule is written here.
 *
 * @type {import('eslint').Rule.RuleModule}
 */
export const BlankLineAroundDeclarationsRule = {
  create: context => {
    const { sourceCode } = context;

    /**
     * The blank line goes above an own-line comment after the earlier statement, because such a
     * comment leads the declaration it precedes rather than trailing the statement above it.
     *
     * @param {BodyStatement} previous The earlier statement of the pair.
     * @param {BodyStatement} next The statement directly after it.
     */
    const checkPair = (previous, next) => {
      if (!owesBlankLine(previous, next)) {
        return;
      }
      const lastToken = sourceCode.getLastToken(previous);
      const firstToken = sourceCode.getFirstToken(next);
      /* istanbul ignore next -- a parsed statement always has a first and a last token, so the
         null ESLint's types admit is never returned; it comes out if those types drop the null. */
      if (lastToken === null || firstToken === null) {
        return;
      }
      const between = [lastToken, ...sourceCode.getCommentsAfter(lastToken)];
      const spans = [...between, firstToken].flatMap(item => {
        /* istanbul ignore if -- every token and comment the parser yields carries a location; it
           comes out if ESLint's types make a comment's location required. */
        if (!item.loc) {
          return [];
        }
        return [item.loc];
      });
      const lineEndIndex = Math.max(
        between.findLastIndex(
          /* istanbul ignore next -- every token and comment the parser yields carries a location,
             so the optional chain never short-circuits; it comes out if ESLint's types make a
             comment's location required. */
          item => item.loc?.start.line === lastToken.loc.end.line,
        ),
        0,
      );
      const lineEnd = spans[lineEndIndex];
      const following = spans[lineEndIndex + 1];
      if (following.start.line - lineEnd.end.line > 1) {
        return;
      }
      const offset = sourceCode.getIndexFromLoc(lineEnd.end);
      context.report({
        fix: fixer =>
          fixer.insertTextAfterRange(
            [offset, offset],
            following.start.line === lineEnd.end.line ? '\n\n' : '\n',
          ),
        messageId: 'missingBlankLine',
        node: next,
      });
    };

    /**
     * @param {readonly BodyStatement[]} statements The body's statements, in source order.
     */
    const checkBody = statements => {
      statements.slice(1).forEach((next, index) => checkPair(statements[index], next));
    };
    return {
      'BlockStatement, Program, StaticBlock, TSModuleBlock': node => checkBody(node.body),
      SwitchCase: node => checkBody(node.consequent),
    };
  },
  meta: {
    docs: {
      description:
        'Require one blank line on both sides of a multi-line function, class or interface, and ' +
        'of a multi-line const or let bound to a function.',
    },
    fixable: 'whitespace',
    messages: {
      missingBlankLine:
        'A function, a class or an interface spanning more than one line is set off from the ' +
        'statement beside it by one blank line — see ' +
        'docs/wiki/practices/code-quality/style/source-text.md.',
    },
    schema: [],
    type: 'layout',
  },
};
