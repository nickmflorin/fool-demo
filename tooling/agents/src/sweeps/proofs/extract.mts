import ts from 'typescript';
import { isJsxPath, isTypeScriptPath } from '@tooling/monorepo/config/extensions';

import type { ProofInput } from './types.mts';

import { isScriptPath, stringsProof, syntaxProof } from './script.mts';

const MaxInlineDepth = 50;

class InlineFailure extends Error {}

interface LiteralDeclaration {
  readonly kind: 'literal';
  readonly name: string;
  readonly statement: ts.Statement;
  readonly value: ts.Expression;
}

interface ExpressionHelper {
  readonly body: ts.Expression;
  readonly kind: 'expression';
  readonly name: string;
  readonly params: readonly string[];
  readonly statement: ts.Statement;
}

interface BlockHelper {
  readonly kind: 'block';
  readonly leading: readonly ts.Statement[];
  readonly name: string;
  readonly params: readonly string[];
  readonly returned: ts.Expression;
  readonly statement: ts.Statement;
}

type Inlinable = BlockHelper | ExpressionHelper | LiteralDeclaration;

interface BlockCall {
  readonly call: ts.CallExpression;
  readonly flags: ts.NodeFlags;
  readonly item: BlockHelper;
  readonly modifiers: ts.NodeArray<ts.ModifierLike> | undefined;
  readonly name: ts.Identifier;
}

const fail = (message: string): never => {
  throw new InlineFailure(message);
};

const scriptKindOf = (path: string): ts.ScriptKind => {
  if (isJsxPath(path)) {
    return ts.ScriptKind.TSX;
  }
  return isTypeScriptPath(path) ? ts.ScriptKind.TS : ts.ScriptKind.JS;
};

const sourceFileOf = (text: string, path: string): ts.SourceFile =>
  ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, scriptKindOf(path));

const declaredNamesOf = (name: ts.BindingName): string[] => {
  if (ts.isIdentifier(name)) {
    return [name.text];
  }
  return name.elements.flatMap(element =>
    ts.isOmittedExpression(element) ? [] : declaredNamesOf(element.name),
  );
};

const listNamesOf = (list: ts.VariableDeclarationList): string[] =>
  list.declarations.flatMap(declaration => declaredNamesOf(declaration.name));

const isBlockScoped = (list: ts.VariableDeclarationList): boolean =>
  (list.flags & ts.NodeFlags.BlockScoped) !== 0;

const statementNamesOf = (statement: ts.Statement): string[] => {
  if (ts.isVariableStatement(statement)) {
    return listNamesOf(statement.declarationList);
  }
  if (
    (ts.isFunctionDeclaration(statement) ||
      ts.isClassDeclaration(statement) ||
      ts.isEnumDeclaration(statement) ||
      ts.isInterfaceDeclaration(statement) ||
      ts.isTypeAliasDeclaration(statement)) &&
    statement.name
  ) {
    return [statement.name.text];
  }
  return [];
};

const moduleNamesOf = (file: ts.SourceFile): Set<string> =>
  new Set(file.statements.flatMap(statement => statementNamesOf(statement)));

const hasModifier = (node: ts.Node, kinds: readonly ts.SyntaxKind[]): boolean =>
  ts.canHaveModifiers(node) && (ts.getModifiers(node) ?? []).some(m => kinds.includes(m.kind));

const isLiteralNode = (node: ts.Node): node is ts.Expression =>
  ts.isStringLiteral(node) ||
  ts.isNumericLiteral(node) ||
  ts.isNoSubstitutionTemplateLiteral(node) ||
  node.kind === ts.SyntaxKind.TrueKeyword ||
  node.kind === ts.SyntaxKind.FalseKeyword;

const cloneLiteral = (node: ts.Expression): ts.Expression => {
  if (ts.isStringLiteral(node)) {
    return ts.factory.createStringLiteral(node.text);
  }
  if (ts.isNumericLiteral(node)) {
    return ts.factory.createNumericLiteral(node.text);
  }
  if (ts.isNoSubstitutionTemplateLiteral(node)) {
    return ts.factory.createNoSubstitutionTemplateLiteral(node.text, node.rawText);
  }
  return node.kind === ts.SyntaxKind.TrueKeyword
    ? ts.factory.createTrue()
    : ts.factory.createFalse();
};

const paramsOf = (fn: ts.ArrowFunction | ts.FunctionDeclaration): null | string[] => {
  const names: string[] = [];
  for (const parameter of fn.parameters) {
    if (
      !ts.isIdentifier(parameter.name) ||
      parameter.initializer ||
      parameter.dotDotDotToken ||
      parameter.questionToken
    ) {
      return null;
    }
    names.push(parameter.name.text);
  }
  return names;
};

const classifyFunction = (
  name: string,
  statement: ts.Statement,
  fn: ts.ArrowFunction | ts.FunctionDeclaration,
): Inlinable | null => {
  const params = paramsOf(fn);
  const body = fn.body;
  if (
    !params ||
    !body ||
    hasModifier(fn, [ts.SyntaxKind.AsyncKeyword]) ||
    (ts.isFunctionDeclaration(fn) && fn.asteriskToken)
  ) {
    return null;
  }
  if (!ts.isBlock(body)) {
    return { body, kind: 'expression', name, params, statement };
  }
  const last = body.statements.at(-1);
  if (!last || !ts.isReturnStatement(last) || !last.expression) {
    return null;
  }
  const leading = body.statements.slice(0, -1);
  if (!leading.every(s => ts.isVariableStatement(s) || ts.isExpressionStatement(s))) {
    return null;
  }
  return { kind: 'block', leading, name, params, returned: last.expression, statement };
};

const NonExportable = [ts.SyntaxKind.ExportKeyword, ts.SyntaxKind.DeclareKeyword];

const inlinablesOf = (file: ts.SourceFile, beforeNames: ReadonlySet<string>): Inlinable[] => {
  const items: Inlinable[] = [];
  for (const statement of file.statements) {
    if (hasModifier(statement, NonExportable)) {
      continue;
    }
    if (ts.isFunctionDeclaration(statement)) {
      if (statement.name && !beforeNames.has(statement.name.text)) {
        const item = classifyFunction(statement.name.text, statement, statement);
        if (item) {
          items.push(item);
        }
      }
    } else if (ts.isVariableStatement(statement)) {
      if (statement.declarationList.declarations.length !== 1) {
        continue;
      }
      const declaration = statement.declarationList.declarations[0];
      if (
        !(statement.declarationList.flags & ts.NodeFlags.Const) ||
        !ts.isIdentifier(declaration.name) ||
        beforeNames.has(declaration.name.text) ||
        !declaration.initializer
      ) {
        continue;
      }
      const name = declaration.name.text;
      const init = declaration.initializer;
      if (isLiteralNode(init)) {
        items.push({ kind: 'literal', name, statement, value: init });
      } else if (ts.isArrowFunction(init)) {
        const item = classifyFunction(name, statement, init);
        if (item) {
          items.push(item);
        }
      }
    }
  }
  return items;
};

const declarationsOf = ({
  afterText,
  beforeText,
  path,
}: ProofInput): { file: ts.SourceFile; items: Inlinable[] } => {
  const file = sourceFileOf(afterText, path);
  return { file, items: inlinablesOf(file, moduleNamesOf(sourceFileOf(beforeText, path))) };
};

const isReferencePosition = (node: ts.Identifier, parent: ts.Node): boolean => {
  if (
    ('name' in parent && parent.name === node) ||
    ('propertyName' in parent && parent.propertyName === node) ||
    ('typeName' in parent && parent.typeName === node) ||
    ('exprName' in parent && parent.exprName === node)
  ) {
    return false;
  }
  return !(ts.isQualifiedName(parent) && parent.right === node);
};

/**
 * Tests whether a call's argument may be substituted for its parameter at every use in the helper.
 *
 * A getter or a `Proxy` behind a property access runs once each time the access is evaluated, so
 * substituting the access back at each use changes how often, and in what order, it runs.
 */
const isSafeArgument = (node: ts.Node): boolean =>
  isLiteralNode(node) ||
  ts.isIdentifier(node) ||
  node.kind === ts.SyntaxKind.NullKeyword ||
  node.kind === ts.SyntaxKind.ThisKeyword;

interface NameUses {
  readonly called: Set<string>;
  readonly deferred: Set<string>;
  readonly read: Set<string>;
}

interface NameScan {
  readonly bound: ReadonlySet<string>;
  readonly invoked: boolean;
  readonly uses: NameUses;
}

interface Substitution {
  readonly bound: ReadonlySet<string>;
  readonly helper: string;
  readonly map: ReadonlyMap<string, ts.Expression>;
}

const childrenOf = (node: ts.Node): ts.Node[] => {
  const children: ts.Node[] = [];
  ts.forEachChild(node, child => {
    children.push(child);
  });
  return children;
};

const hoistedNamesOf = (node: ts.Node): string[] => {
  if (ts.isFunctionLike(node)) {
    return [];
  }
  return [
    ...(ts.isVariableDeclarationList(node) && !isBlockScoped(node) ? listNamesOf(node) : []),
    ...childrenOf(node).flatMap(child => hoistedNamesOf(child)),
  ];
};

const lexicalNamesOf = (statements: readonly ts.Statement[]): string[] =>
  statements.flatMap(statement => {
    if (ts.isInterfaceDeclaration(statement) || ts.isTypeAliasDeclaration(statement)) {
      return [];
    }
    if (ts.isVariableStatement(statement) && !isBlockScoped(statement.declarationList)) {
      return [];
    }
    return statementNamesOf(statement);
  });

const functionScopeNamesOf = (fn: ts.SignatureDeclaration): string[] => [
  ...(ts.isArrowFunction(fn) ? [] : ['arguments']),
  ...(ts.isFunctionExpression(fn) && fn.name ? [fn.name.text] : []),
  ...fn.parameters.flatMap(parameter => declaredNamesOf(parameter.name)),
  ...('body' in fn && fn.body ? hoistedNamesOf(fn.body) : []),
];

const scopeNamesOf = (node: ts.Node): string[] => {
  if (ts.isFunctionLike(node)) {
    return functionScopeNamesOf(node);
  }
  if (ts.isBlock(node) || ts.isModuleBlock(node)) {
    return lexicalNamesOf(node.statements);
  }
  if (ts.isCaseBlock(node)) {
    return lexicalNamesOf(node.clauses.flatMap(clause => [...clause.statements]));
  }
  if (ts.isForStatement(node) || ts.isForInStatement(node) || ts.isForOfStatement(node)) {
    return node.initializer &&
      ts.isVariableDeclarationList(node.initializer) &&
      isBlockScoped(node.initializer)
      ? listNamesOf(node.initializer)
      : [];
  }
  if (ts.isCatchClause(node)) {
    return node.variableDeclaration ? declaredNamesOf(node.variableDeclaration.name) : [];
  }
  if (ts.isClassExpression(node)) {
    return node.name ? [node.name.text] : [];
  }
  if (ts.isEnumDeclaration(node)) {
    return node.members.flatMap(member => (ts.isIdentifier(member.name) ? [member.name.text] : []));
  }
  return [];
};

const IntrinsicJsxTag = /^[a-z]|-/;

const isIntrinsicJsxTag = (node: ts.Identifier): boolean =>
  (ts.isJsxOpeningLikeElement(node.parent) || ts.isJsxClosingElement(node.parent)) &&
  node.parent.tagName === node &&
  IntrinsicJsxTag.test(node.text);

const isLabel = (node: ts.Identifier): boolean =>
  (ts.isLabeledStatement(node.parent) ||
    ts.isBreakStatement(node.parent) ||
    ts.isContinueStatement(node.parent)) &&
  node.parent.label === node;

const referencedNameOf = (node: ts.Node): null | string => {
  if (ts.isShorthandPropertyAssignment(node)) {
    return node.name.text;
  }
  return ts.isIdentifier(node) &&
    isReferencePosition(node, node.parent) &&
    !isIntrinsicJsxTag(node) &&
    !isLabel(node)
    ? node.text
    : null;
};

const isInvocation = (node: ts.Node): boolean =>
  ts.isCallExpression(node) ||
  ts.isNewExpression(node) ||
  ts.isTaggedTemplateExpression(node) ||
  ts.isDecorator(node);

const isDeferredBody = (node: ts.Node): boolean =>
  ts.isFunctionLike(node) ||
  (ts.isPropertyDeclaration(node) && !hasModifier(node, [ts.SyntaxKind.StaticKeyword]));

const usesIn = (node: ts.Node, scan: NameScan): void => {
  if (ts.isTypeNode(node) && !ts.isExpressionWithTypeArguments(node)) {
    return;
  }
  const name = referencedNameOf(node);
  if (name !== null && !scan.bound.has(name)) {
    (scan.invoked ? scan.uses.called : scan.uses.read).add(name);
  }
  const declared = scopeNamesOf(node);
  const bound = declared.length === 0 ? scan.bound : new Set([...scan.bound, ...declared]);
  if (scan.invoked || !isDeferredBody(node)) {
    const invoked = scan.invoked || isInvocation(node);
    childrenOf(node).forEach(child => usesIn(child, { ...scan, bound, invoked }));
    return;
  }
  const later: NameScan = {
    bound,
    invoked: true,
    uses: { called: scan.uses.deferred, deferred: scan.uses.deferred, read: scan.uses.deferred },
  };
  childrenOf(node).forEach(child =>
    usesIn(
      child,
      ts.isDecorator(child) || ts.isComputedPropertyName(child) ? { ...scan, bound } : later,
    ),
  );
};

const freeNamesIn = (roots: readonly ts.Node[], bound: ReadonlySet<string>): Set<string> => {
  const names = new Set<string>();
  const uses = { called: names, deferred: names, read: names };
  roots.forEach(root => usesIn(root, { bound, invoked: true, uses }));
  return names;
};

const isBindingStatement = (statement: ts.Statement): boolean =>
  ts.isVariableStatement(statement) ||
  ts.isFunctionDeclaration(statement) ||
  ts.isClassDeclaration(statement) ||
  ts.isExportAssignment(statement);

const loadUsersOf = (
  uses: NameUses,
  deferredOf: ReadonlyMap<string, readonly string[]>,
): Map<string, null | string> => {
  const users = new Map<string, null | string>(
    [...uses.read, ...uses.called].map(name => [name, null]),
  );
  const chased = new Set(uses.called);
  const pending = [...uses.called];
  for (let user = pending.pop(); user !== undefined; user = pending.pop()) {
    for (const name of deferredOf.get(user) ?? []) {
      if (!users.has(name)) {
        users.set(name, user);
      }
      if (!chased.has(name)) {
        chased.add(name);
        pending.push(name);
      }
    }
  }
  return users;
};

const blockLocalsOf = (item: BlockHelper): string[] =>
  item.leading.flatMap(statement =>
    ts.isVariableStatement(statement) ? listNamesOf(statement.declarationList) : [],
  );

const argumentFor = (
  param: string,
  { bound, helper, map }: Substitution,
): ts.Expression | undefined => {
  const argument = map.get(param);
  if (argument && ts.isIdentifier(argument) && bound.has(argument.text)) {
    fail(`${helper} would capture its argument '${argument.text}' in a declaration of its own`);
  }
  return argument;
};

const substituteIn = (node: ts.Node, substitution: Substitution): ts.Node => {
  if (substitution.map.size === 0) {
    return node;
  }
  if (ts.isIdentifier(node) && isReferencePosition(node, node.parent)) {
    return argumentFor(node.text, substitution) ?? node;
  }
  if (ts.isShorthandPropertyAssignment(node)) {
    const replacement = argumentFor(node.name.text, substitution);
    if (replacement) {
      return ts.factory.createPropertyAssignment(node.name, replacement);
    }
  }
  const declared = scopeNamesOf(node);
  const inner =
    declared.length === 0
      ? substitution
      : {
          ...substitution,
          bound: new Set([...substitution.bound, ...declared]),
          map: new Map([...substitution.map].filter(([param]) => !declared.includes(param))),
        };
  return ts.visitEachChild(node, child => substituteIn(child, inner), undefined);
};

const printed = (
  file: ts.SourceFile,
  transformer: (context: ts.TransformationContext, root: ts.SourceFile) => ts.Node,
): string => {
  const result = ts.transform(file, [
    context => root => transformer(context, root) as ts.SourceFile,
  ]);
  try {
    const printer = ts.createPrinter();
    return result.transformed.map(transformed => printer.printFile(transformed)).join('');
  } finally {
    result.dispose();
  }
};

class ExtractionInliner {
  private readonly byName: ReadonlyMap<string, Inlinable>;
  private depth = 0;
  private readonly dropped: ReadonlySet<ts.Node>;
  private readonly file: ts.SourceFile;
  private readonly items: readonly Inlinable[];
  private readonly scopes: Set<string>[] = [];

  public constructor(file: ts.SourceFile, items: readonly Inlinable[]) {
    this.file = file;
    this.items = items;
    this.byName = new Map(items.map(item => [item.name, item]));
    this.dropped = new Set(items.map(item => item.statement));
  }

  public print(): string {
    this.assertDeclaredBeforeLoad();
    return printed(this.file, (_context, root) => this.visit(root, root));
  }

  private argumentMapOf(
    item: BlockHelper | ExpressionHelper,
    call: ts.CallExpression,
  ): Map<string, ts.Expression> {
    if (call.arguments.length !== item.params.length) {
      fail(`${item.name} is called with a different number of arguments than it declares`);
    }
    return new Map(
      item.params.map((param, index): [string, ts.Expression] => {
        const argument = call.arguments[index];
        if (!isSafeArgument(argument)) {
          fail(
            `${item.name} is called with an argument that is not an identifier, a literal, null ` +
              `or this`,
          );
        }
        return [param, this.visit(argument, call) as ts.Expression];
      }),
    );
  }

  private assertDeclaredBeforeLoad(): void {
    const declaredAt = new Map(
      this.items.flatMap(item =>
        ts.isVariableStatement(item.statement)
          ? [[item.name, this.file.statements.indexOf(item.statement)] as const]
          : [],
      ),
    );
    const steps = this.file.statements.map(statement => {
      const uses: NameUses = { called: new Set(), deferred: new Set(), read: new Set() };
      usesIn(statement, { bound: new Set(), invoked: !isBindingStatement(statement), uses });
      return { names: statementNamesOf(statement), uses };
    });
    const deferredOf = new Map(
      steps.flatMap(({ names, uses }) =>
        names.map(name => [name, [...uses.called, ...uses.deferred, ...uses.read]] as const),
      ),
    );
    steps.forEach(({ uses }, index) => {
      for (const [name, user] of loadUsersOf(uses, deferredOf)) {
        const at = declaredAt.get(name);
        if (at !== undefined && at > index) {
          fail(
            user === null
              ? `${name} is used at load, before it is declared`
              : `${user} uses ${name} at load, before ${name} is declared`,
          );
        }
      }
    });
  }

  private assertFreeNamesResolve(helper: string, names: ReadonlySet<string>): void {
    const shadowed = [...names].find(name => this.isShadowed(name));
    if (shadowed !== undefined) {
      fail(
        `${helper} reads '${shadowed}', which is declared again between the module and its ` +
          `call site`,
      );
    }
  }

  private assertUnshadowed(item: Inlinable): void {
    if (this.isShadowed(item.name)) {
      fail(`${item.name} is declared again between the module and a use of it`);
    }
  }

  private collectNames(node: ts.Node, names: Set<string>): void {
    if (this.dropped.has(node)) {
      return;
    }
    if (ts.isIdentifier(node)) {
      names.add(node.text);
    }
    ts.forEachChild(node, child => {
      this.collectNames(child, names);
    });
  }

  private enter(name: string): void {
    this.depth += 1;
    if (this.depth > MaxInlineDepth) {
      fail(`${name} inlines without end`);
    }
  }

  private expandBlockCall(
    { call, flags, item, modifiers, name }: BlockCall,
    taken: Set<string>,
  ): ts.Statement[] {
    this.assertUnshadowed(item);
    const map = this.argumentMapOf(item, call);
    const locals = blockLocalsOf(item);
    const params = new Set(item.params);
    this.assertFreeNamesResolve(
      item.name,
      freeNamesIn([...item.leading, item.returned], new Set([...params, ...locals])),
    );
    for (const local of locals) {
      if (params.has(local)) {
        fail(`a local '${local}' of ${item.name} redeclares its parameter`);
      }
      if (taken.has(local)) {
        fail(`a local '${local}' of ${item.name} collides with a name in the calling scope`);
      }
    }
    locals.forEach(local => {
      taken.add(local);
      this.scopes.at(-1)?.add(local);
    });
    const substitution: Substitution = { bound: new Set(), helper: item.name, map };
    return [
      ...item.leading.map(statement => substituteIn(statement, substitution) as ts.Statement),
      ts.factory.createVariableStatement(
        modifiers,
        ts.factory.createVariableDeclarationList(
          [
            ts.factory.createVariableDeclaration(
              name,
              undefined,
              undefined,
              substituteIn(item.returned, substitution) as ts.Expression,
            ),
          ],
          flags,
        ),
      ),
    ];
  }

  private inlineCall(item: Inlinable, call: ts.CallExpression, parent: ts.Node): ts.Node {
    this.assertUnshadowed(item);
    switch (item.kind) {
      case 'block':
        return fail(`${item.name} is called outside a const declaration statement`);
      case 'expression':
        return this.inlineExpression(item, call, parent);
      case 'literal':
        return fail(`${item.name} is called but is not a function`);
    }
  }

  private inlineExpression(
    item: ExpressionHelper,
    call: ts.CallExpression,
    parent: ts.Node,
  ): ts.Node {
    this.enter(item.name);
    try {
      const map = this.argumentMapOf(item, call);
      this.assertFreeNamesResolve(item.name, freeNamesIn([item.body], new Set(item.params)));
      return this.visit(
        substituteIn(item.body, { bound: new Set(), helper: item.name, map }),
        parent,
      );
    } finally {
      this.depth -= 1;
    }
  }

  private isShadowed(name: string): boolean {
    return this.scopes.some(scope => scope.has(name));
  }

  private matchBlockCall(statement: ts.Statement): BlockCall | null {
    if (!ts.isVariableStatement(statement)) {
      return null;
    }
    if (statement.declarationList.declarations.length !== 1) {
      return null;
    }
    const declaration = statement.declarationList.declarations[0];
    const init = declaration.initializer;
    if (
      !ts.isIdentifier(declaration.name) ||
      !init ||
      !ts.isCallExpression(init) ||
      !ts.isIdentifier(init.expression)
    ) {
      return null;
    }
    const item = this.byName.get(init.expression.text);
    if (item?.kind !== 'block') {
      return null;
    }
    return {
      call: init,
      flags: statement.declarationList.flags & ts.NodeFlags.BlockScoped,
      item,
      modifiers: statement.modifiers,
      name: declaration.name,
    };
  }

  private namesIn(container: ts.Node): Set<string> {
    const names = new Set<string>();
    this.collectNames(container, names);
    return names;
  }

  private processStatements(
    statements: readonly ts.Statement[],
    taken: Set<string>,
    parent: ts.Node,
  ): ts.Statement[] {
    return statements.flatMap(statement => {
      if (this.dropped.has(statement)) {
        return [];
      }
      const match = this.matchBlockCall(statement);
      if (!match) {
        return [this.visit(statement, parent) as ts.Statement];
      }
      this.enter(match.item.name);
      try {
        return this.processStatements(this.expandBlockCall(match, taken), taken, parent);
      } finally {
        this.depth -= 1;
      }
    });
  }

  private visit(node: ts.Node, parent: ts.Node): ts.Node {
    if (ts.isShorthandPropertyAssignment(node) && this.byName.has(node.name.text)) {
      fail(`${node.name.text} is referenced as a shorthand property`);
    }
    if (ts.isIdentifier(node) && isReferencePosition(node, parent)) {
      return this.visitReference(node);
    }
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
      const item = this.byName.get(node.expression.text);
      if (item) {
        return this.inlineCall(item, node, parent);
      }
    }
    return this.withScope(scopeNamesOf(node), () => this.visitScoped(node));
  }

  private visitReference(node: ts.Identifier): ts.Node {
    const item = this.byName.get(node.text);
    if (item === undefined) {
      return node;
    }
    this.assertUnshadowed(item);
    return item.kind === 'literal'
      ? cloneLiteral(item.value)
      : fail(`${item.name} is referenced other than as the callee of a call`);
  }

  private visitScoped(node: ts.Node): ts.Node {
    if (ts.isSourceFile(node)) {
      return ts.factory.updateSourceFile(
        node,
        this.processStatements(node.statements, this.namesIn(node), node),
      );
    }
    if (ts.isBlock(node)) {
      return ts.factory.updateBlock(
        node,
        this.processStatements(node.statements, this.namesIn(node), node),
      );
    }
    return ts.visitEachChild(node, child => this.visit(child, node), undefined);
  }

  private withScope(names: readonly string[], run: () => ts.Node): ts.Node {
    this.scopes.push(new Set(names));
    try {
      return run();
    } finally {
      this.scopes.pop();
    }
  }
}

const normalizedTextOf = (text: string, path: string): string =>
  printed(sourceFileOf(text, path), (context, root) => {
    const unwrap = (node: ts.Node): ts.Node =>
      ts.isParenthesizedExpression(node)
        ? unwrap(node.expression)
        : ts.visitEachChild(node, unwrap, context);
    return unwrap(root);
  });

/**
 * Lists the names of the module-local literals and helpers the change added, which
 * {@link extractProof} inlines.
 *
 * The proof returns only a message or null, so a caller reporting what an extraction added reads
 * the names here.
 */
export const extractedNamesOf = (input: ProofInput): string[] =>
  declarationsOf(input).items.map(item => item.name);

/**
 * Proves that a change to a script file only extracted values and expressions into new module-local
 * declarations, by inlining each back at its uses and comparing the result with the original.
 *
 * Parentheses are ignored in the comparison, because the printer the inlining uses may add or drop
 * grouping without changing how the expression evaluates. An argument to an inlined helper must be
 * a literal, an identifier, `null` or `this`, so a substitution can never duplicate a side effect.
 *
 * Inlining back is not the whole proof, because a helper's free names resolve at the module scope
 * where it is declared and would resolve at the call site once pasted there, so the proof fails
 * where a scope between the module and a use declares one of them again. It also fails where an
 * extracted `const` is reached at load before it is declared, since reading a `const` before its
 * declaration runs throws.
 *
 * The strings proof runs last because the syntax comparison ignores string text by design, and a
 * changed literal would otherwise pass.
 *
 * @returns {string | null}
 *   Null where the extraction is proved or the path is not a script, and otherwise what failed.
 */
export const extractProof = (input: ProofInput): null | string => {
  const { beforeText, path } = input;
  if (!isScriptPath(path)) {
    return null;
  }
  const { file, items } = declarationsOf(input);
  if (items.length === 0) {
    return 'no literal or helper declaration was added to extract';
  }
  try {
    const inlined = new ExtractionInliner(file, items).print();
    const names = items.map(item => item.name).join(', ');
    const mismatch = syntaxProof({
      afterText: normalizedTextOf(inlined, path),
      beforeText: normalizedTextOf(beforeText, path),
      path,
    });
    if (mismatch !== null) {
      return `after inlining ${names}: ${mismatch}`;
    }
    const strings = stringsProof({ afterText: inlined, beforeText, path });
    if (strings.verdict === 'REORDERED') {
      return `after inlining ${names}: string text is reordered`;
    }
    if (strings.verdict === 'DIFF') {
      return (
        `after inlining ${names}: string text differs at ${strings.at}: ` +
        `before=${JSON.stringify(strings.before)} after=${JSON.stringify(strings.after)}`
      );
    }
    return null;
  } catch (error) {
    if (error instanceof InlineFailure) {
      return error.message;
    }
    throw error;
  }
};
