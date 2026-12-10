/* The write gate and the check runner's jsdoc adapter both read these blocks and neither needs
   types, so the source is read line by line rather than parsed: a program is the cost the check
   schedule refuses at every trigger. */

import { DeclarationKind } from '../../config/jsdoc.mts';

/**
 * Defines one JSDoc block and the declaration it documents.
 */
export interface JsdocBlock {
  /**
   * The declaration's first line, trimmed, or the empty string where none follows the block.
   */
  readonly declaration: string;
  /**
   * The 1-based line the block closes on.
   */
  readonly endLine: number;
  readonly isSingleLine: boolean;
  readonly kind: DeclarationKind;
  /**
   * The 1-based line the block opens on.
   */
  readonly line: number;
  /**
   * The name of the interface, type, class or enum a member sits in, or null at module scope and
   * wherever the owner could not be read.
   */
  readonly owner: null | string;
  /**
   * The tag names the block carries, without the `@`, in order.
   */
  readonly tags: readonly string[];
  /**
   * The block's prose with the delimiters and the leading asterisks removed, one entry per line.
   */
  readonly text: readonly string[];
}

/**
 * Defines what the classification needs to know about the file the source came from.
 */
export interface ParseJsdocOptions {
  /**
   * Whether the file is `.tsx`, where a capitalized function is a component.
   */
  readonly isTsx: boolean;
}

/**
 * Defines the enclosing declaration a line is classified within.
 */
export interface DeclarationContext {
  /**
   * Whether a decorator naming a data shape (a GraphQL object, input or args type, or an entity)
   * stands between the block and the declaration, which makes a class a record type. An injectable
   * service is decorated too and stays a class.
   */
  readonly isDecorated: boolean;
  readonly isTsx: boolean;
  /**
   * The name of the enclosing class, interface, type or enum, or null at module scope.
   */
  readonly owner: null | string;
  /**
   * The kind of the enclosing declaration, an enum or a record type, or null at module scope.
   */
  readonly ownerKind: 'enum' | 'record-type' | null;
}

const PascalCase = /^[A-Z][A-Za-z0-9]*$/;

const Modifiers =
  /^(?:(?:export|default|declare|public|private|protected|static|readonly|override|abstract|accessor|async)\s+)+/;

const Accessor = /^(?:(?:public|private|protected|static|override)\s+)*(?:get|set)\s+[\w$]+\s*\(/;

const StaticField =
  /^(?:(?:public|private|protected|override)\s+)*static\s+(?:readonly\s+)?[\w$]+\s*[:=]/;

/**
 * Defines the initializers that make a `const` a function: an arrow, a generic arrow, an `async`
 * arrow, a `function` expression, or a component wrapped in `memo` or `forwardRef`, judged on the
 * first line alone since that is where the shape shows.
 */
const FunctionInitializer =
  /^(?:async\s+)?(?:\(|<|function\b|[\w$]+\s*=>|(?:React\.)?(?:memo|forwardRef)\s*(?:<(?:[^<>]|<[^<>]*>)*>)?\s*\()/;

const ComponentAnnotation = /\b(?:FC|FunctionComponent|ComponentType)\b/;

const ConstructorPrefix = /^new\s+/;

const ArrowAhead = /^\s*=>/;

const BracketToken = /=>|[<>()]/g;

const closingBracketAfter = (text: string, open: number): number => {
  const opener = text.charAt(open);
  const closer = opener === '<' ? '>' : ')';
  let depth = 0;
  for (const { 0: token, index } of text.slice(open).matchAll(BracketToken)) {
    if (token === opener) {
      depth += 1;
    } else if (token === closer) {
      depth -= 1;
      if (depth === 0) {
        return open + index;
      }
    }
  }
  return -1;
};

const isFunctionTypeAnnotation = (annotation: string): boolean => {
  const signature = annotation.replace(ConstructorPrefix, '');
  const parameters = signature.startsWith('<') ? closingBracketAfter(signature, 0) + 1 : 0;
  if (signature.charAt(parameters) !== '(') {
    return false;
  }
  const close = closingBracketAfter(signature, parameters);
  return close !== -1 && ArrowAhead.test(signature.slice(close + 1));
};

const FunctionTypeCast = /\)\s*(?:as|satisfies)\s+(?:new\s+)?[(<].*=>/;

const Binding = /^(?:const|let|var)\s+([\w$]+)\s*(?::\s*((?:[^=]|=>)*?))?\s*(?:=(?!>)\s*(.*))?$/;

interface BindingParts {
  readonly annotation: string;
  readonly indented: boolean;
  readonly initializer: string;
  readonly isTsx: boolean;
  readonly name: string;
}

const classifyBinding = ({
  annotation,
  indented,
  initializer,
  isTsx,
  name,
}: BindingParts): DeclarationKind => {
  const isFunction =
    FunctionInitializer.test(initializer) ||
    FunctionTypeCast.test(initializer) ||
    ComponentAnnotation.test(annotation) ||
    isFunctionTypeAnnotation(annotation);
  if (!isFunction) {
    return indented ? DeclarationKind.Local : DeclarationKind.Constant;
  }
  if (isTsx && PascalCase.test(name)) {
    return DeclarationKind.Component;
  }
  return /^use[A-Z]/.test(name) ? DeclarationKind.Hook : DeclarationKind.Function;
};

const mandatoryGroupOf = (match: RegExpExecArray, index: number): string => {
  const group = match.at(index);
  /* istanbul ignore next -- the pattern makes this group mandatory */
  if (group === undefined) {
    return '';
  }
  return group;
};

/**
 * Classifies one declaration line by the JSDoc leaf that governs it.
 *
 * @param {string} raw The declaration's first line, untrimmed.
 * @param {DeclarationContext} context The file kind and the enclosing declaration.
 *
 * @returns {DeclarationKind} The kind, or `unknown` for a line no leaf recognizes.
 */
export const classifyDeclaration = (raw: string, context: DeclarationContext): DeclarationKind => {
  const indented = /^\s/.test(raw);
  const trimmed = raw.trim();
  if (indented && Accessor.test(trimmed)) {
    return DeclarationKind.Accessor;
  }
  if (indented && StaticField.test(trimmed)) {
    return DeclarationKind.Constant;
  }
  const line = trimmed.replace(Modifiers, '');
  if (/^class\b/.test(line)) {
    return context.isDecorated ? DeclarationKind.RecordType : DeclarationKind.Class;
  }
  if (/^(?:const\s+)?enum\b/.test(line)) {
    return DeclarationKind.Enum;
  }
  if (/^interface\b/.test(line)) {
    return DeclarationKind.RecordType;
  }
  const typeAlias = /^type\s+[\w$]+\s*(<[^=]*>)?\s*=\s*(.*)$/.exec(line);
  if (typeAlias !== null) {
    const expression = mandatoryGroupOf(typeAlias, 2);
    if (
      expression.startsWith('{') &&
      !/^\{\s*(?:readonly\s+)?\[\s*[\w$]+\s+in\b/.test(expression)
    ) {
      return DeclarationKind.RecordType;
    }
    return typeAlias.at(1) === undefined ? DeclarationKind.Type : DeclarationKind.UtilityType;
  }
  const fn = /^function\s*\*?\s*([\w$]+)/.exec(line);
  if (fn !== null) {
    const name = mandatoryGroupOf(fn, 1);
    if (context.isTsx && PascalCase.test(name)) {
      return DeclarationKind.Component;
    }
    return /^use[A-Z]/.test(name) ? DeclarationKind.Hook : DeclarationKind.Function;
  }
  const binding = Binding.exec(line);
  if (binding !== null) {
    return classifyBinding({
      annotation: binding.at(2) ?? '',
      indented,
      initializer: binding.at(3) ?? '',
      isTsx: context.isTsx,
      name: mandatoryGroupOf(binding, 1),
    });
  }
  if (!indented) {
    return DeclarationKind.Unknown;
  }
  if (/^[\w$]+[?!]?\s*:/.test(line)) {
    /* An enum member never carries a type annotation, so a colon here always opens a field. */
    return DeclarationKind.Member;
  }
  if (/^(?:constructor|[\w$]+)\s*[<(]/.test(line)) {
    return DeclarationKind.Method;
  }
  if (/^[\w$]+\s*(?:=[^>]|,?\s*$)/.test(line)) {
    return context.ownerKind === 'enum' ? DeclarationKind.EnumMember : DeclarationKind.Member;
  }
  return DeclarationKind.Unknown;
};

const OwnerOpening =
  /^(?:export\s+)?(?:default\s+)?(?:declare\s+)?(?:abstract\s+)?(?:(class|interface|enum)\s+([\w$]+)|type\s+([\w$]+)\s*(?:<[^=]*>)?\s*=\s*\{)/;

const ownerNameOf = (opening: RegExpExecArray): null | string => {
  const name = opening.at(2) ?? opening.at(3);
  /* istanbul ignore next -- one of the two name groups always matches */
  if (name === undefined) {
    return null;
  }
  return name;
};

const parenDepthChange = (line: string): number =>
  (line.match(/\(/g) ?? []).length - (line.match(/\)/g) ?? []).length;

const DecoratorName = /^@[\w$.]+/;

const decoratorNameOf = (line: string): string => {
  const name = DecoratorName.exec(line)?.at(0);
  /* istanbul ignore next -- the loop runs only on a line opening on @ */
  if (name === undefined) {
    return '@';
  }
  return name;
};

const lineAt = (lines: readonly string[], index: number): string => {
  const line = lines.at(index);
  /* istanbul ignore next -- the loop condition keeps the index in bounds */
  if (line === undefined) {
    return '';
  }
  return line;
};

/**
 * Strips the decorators that open a line and returns what follows them, which is the declaration
 * when a decorator shares its line with the field it decorates.
 *
 * @param {string} line The trimmed line, opening on `@`.
 *
 * @returns {string}
 *   The rest of the line after the last decorator that closes on it, or the empty string where a
 *   decorator's arguments run past the line.
 */
const afterDecorators = (line: string): string => {
  let rest = line;
  while (rest.startsWith('@')) {
    let cursor = decoratorNameOf(rest).length;
    if (rest.at(cursor) === '(') {
      let depth = 0;
      do {
        depth += rest.at(cursor) === '(' ? 1 : rest.at(cursor) === ')' ? -1 : 0;
        cursor += 1;
      } while (cursor < rest.length && depth > 0);
      if (depth > 0) {
        return '';
      }
    }
    rest = rest.slice(cursor).trim();
  }
  return rest;
};

interface FoundDeclaration {
  /**
   * The declaration's line, decorators stripped, with its original indentation kept ahead of it;
   * the empty string where nothing follows the block.
   */
  readonly declaration: string;
  /**
   * Whether a decorator naming a data shape preceded the declaration.
   */
  readonly isDecorated: boolean;
}

const ShapeDecorator = /^@(?:ObjectType|InputType|ArgsType|InterfaceType|Entity|ViewEntity)\b/;

/**
 * Defines a binding or a type alias whose value wraps to the next line, which is where the shape
 * that tells a function from a constant, or a mapped type from a record, then shows.
 */
const WrappedBinding =
  /^\s*(?:export\s+)?(?:(?:const|let|var)\s+[\w$]+\s*(?::(?:[^=]|=>)*)?=(?!>)|type\s+[\w$]+\s*(?:<[^=]*>)?\s*=\s*\{)\s*$/;

/**
 * Finds the declaration a block documents, past the lines between them that carry none of their
 * own: blank lines, decorators with their arguments, and line comments.
 *
 * @param {readonly string[]} lines The source's lines.
 * @param {number} index The 0-based index of the line after the block.
 *
 * @returns {FoundDeclaration} The declaration, and whether a decorator preceded it.
 */
const findDeclaration = (lines: readonly string[], index: number): FoundDeclaration => {
  let cursor = index;
  let depth = 0;
  let isDecorated = false;
  while (cursor < lines.length) {
    const raw = lineAt(lines, cursor);
    const line = raw.trim();
    if (depth > 0) {
      depth += parenDepthChange(line);
    } else if (line.startsWith('@')) {
      isDecorated = isDecorated || ShapeDecorator.test(line);
      const rest = afterDecorators(line);
      if (rest !== '') {
        const indent = raw.slice(0, raw.length - raw.trimStart().length);
        return { declaration: `${indent}${rest}`, isDecorated };
      }
      depth = parenDepthChange(line);
    } else if (line !== '' && !line.startsWith('//')) {
      const next = lines.at(cursor + 1)?.trim() ?? '';
      return {
        declaration: WrappedBinding.test(raw) && next !== '' ? `${raw} ${next}` : raw,
        isDecorated,
      };
    }
    cursor += 1;
  }
  return { declaration: '', isDecorated };
};

const stripDelimiters = (line: string): string =>
  line
    .trim()
    .replace(/^\/\*\*\s?/, '')
    .replace(/\s*\*\/$/, '')
    .replace(/^\*\s?/, '');

const tagsOf = (text: readonly string[]): string[] =>
  text.flatMap(line => {
    const tag = /^@([a-z]+)\b/i.exec(line);
    return tag === null ? [] : [mandatoryGroupOf(tag, 1)];
  });

const HasOwner = new Set<DeclarationKind>([
  DeclarationKind.Accessor,
  DeclarationKind.EnumMember,
  DeclarationKind.Member,
  DeclarationKind.Method,
]);

/**
 * Lists every JSDoc block in a source with the declaration beneath it, in file order.
 *
 * A block followed by nothing a leaf recognizes is the file's own where it opens the file and an
 * import, an export list or another block follows it, and `unknown` elsewhere, the end of the file
 * included; neither is held to an opening, since the file leaf is why-bound and an unknown
 * declaration has no vantage to check.
 */
export const parseJsdocBlocks = (source: string, { isTsx }: ParseJsdocOptions): JsdocBlock[] => {
  const lines = source.split('\n');
  const blocks: JsdocBlock[] = [];
  let owner: null | string = null;
  let ownerKind: 'enum' | 'record-type' | null = null;
  let seenCode = false;
  let index = 0;
  while (index < lines.length) {
    const raw = lineAt(lines, index);
    const trimmed = raw.trim();
    if (!trimmed.startsWith('/**') || trimmed.startsWith('/***')) {
      if (!/^\s/.test(raw)) {
        const opening = OwnerOpening.exec(trimmed);
        if (opening !== null) {
          owner = ownerNameOf(opening);
          ownerKind = opening.at(1) === 'enum' ? 'enum' : 'record-type';
        } else if (trimmed.startsWith('}')) {
          owner = null;
          ownerKind = null;
        }
      }
      if (trimmed !== '' && !trimmed.startsWith('//') && !trimmed.startsWith('/*')) {
        seenCode = true;
      }
      index += 1;
      continue;
    }
    const start = index;
    while (index < lines.length && !lineAt(lines, index).includes('*/')) {
      index += 1;
    }
    const end = Math.min(index, lines.length - 1);
    const text = lines.slice(start, end + 1).map(stripDelimiters);
    const found = findDeclaration(lines, end + 1);
    const declaration = found.declaration.trim();
    const isDeclaration =
      declaration !== '' && !/^(?:import\b|export\s*\{|\/\*\*)/.test(declaration);
    const context: DeclarationContext = {
      isDecorated: found.isDecorated,
      isTsx,
      owner,
      ownerKind,
    };
    const kind = isDeclaration
      ? classifyDeclaration(found.declaration, context)
      : declaration !== '' && !seenCode
        ? DeclarationKind.File
        : DeclarationKind.Unknown;
    blocks.push({
      declaration: isDeclaration ? declaration : '',
      endLine: end + 1,
      isSingleLine: start === end,
      kind,
      line: start + 1,
      owner: HasOwner.has(kind) ? owner : null,
      tags: tagsOf(text),
      text,
    });
    index = end + 1;
  }
  return blocks;
};

/**
 * Reads the first sentence of a block: the prose up to the first full stop that ends a sentence,
 * with tag lines left out.
 *
 * @returns {string} The sentence, trimmed, or the empty string for a block with no prose.
 */
export const firstSentenceOf = (block: JsdocBlock): string => {
  const prose = block.text
    .filter(line => !line.startsWith('@'))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
  const end = /[.!?](?:\s|$)/.exec(prose);
  return end === null ? prose : prose.slice(0, end.index + 1);
};
