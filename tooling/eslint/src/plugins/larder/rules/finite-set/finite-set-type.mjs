import ts from 'typescript';

const isNullishType = type => (type.flags & (ts.TypeFlags.Null | ts.TypeFlags.Undefined)) !== 0;

const isUnitMemberType = type => type.isLiteral() || isNullishType(type);

const isObjectLikeType = type =>
  (type.flags & (ts.TypeFlags.Object | ts.TypeFlags.Intersection)) !== 0;

const CollectionSymbolNames = new Set([
  'Array',
  'Map',
  'ReadonlyArray',
  'ReadonlyMap',
  'ReadonlySet',
  'Set',
  'WeakMap',
  'WeakSet',
]);

const isTupleType = type =>
  (type.flags & ts.TypeFlags.Object) !== 0 &&
  (type.objectFlags & ts.ObjectFlags.Reference) !== 0 &&
  (type.target.objectFlags & ts.ObjectFlags.Tuple) !== 0;

/**
 * Reports whether a type is a tuple of fixed length, with no optional, rest or variadic element.
 *
 * A schema library infers a non-empty array as a tuple with a rest element, whose members arrive at
 * runtime rather than being written in the source.
 */
const isFixedLengthTupleType = type =>
  isTupleType(type) && (type.target.combinedFlags & ts.ElementFlags.NonRequired) === 0;

const isCollectionType = type =>
  isTupleType(type) ||
  ((type.flags & ts.TypeFlags.Object) !== 0 &&
    CollectionSymbolNames.has(type.getSymbol()?.getName() ?? ''));

const unwrapChain = node => (node.type === 'ChainExpression' ? node.expression : node);

const namingNodeOf = node => {
  if (node.type === 'Identifier') {
    return node;
  }
  if (node.type === 'MemberExpression' && !node.computed) {
    return node.property;
  }
  return undefined;
};

/**
 * Classifies ESLint nodes by their TypeScript types, as finite sets, single members, nullish
 * references, discriminant properties or collections, and a type annotation as a set of single
 * members.
 */
export class FiniteSetTypes {
  #checker;
  #nodeMap;

  constructor(checker, nodeMap) {
    this.#checker = checker;
    this.#nodeMap = nodeMap;
  }

  static of(context) {
    const services = context.sourceCode.parserServices;
    if (!services?.program || !services.esTreeNodeToTSNodeMap) {
      return undefined;
    }
    return new FiniteSetTypes(services.program.getTypeChecker(), services.esTreeNodeToTSNodeMap);
  }

  /**
   * Resolves the type a node's symbol was declared with.
   *
   * The symbol's type is read rather than the type at the location, because TypeScript's flow
   * narrowing inside an else-if chain reduces the last operand to a single literal.
   */
  declaredTypeOf(node) {
    const target = unwrapChain(node);
    const named = namingNodeOf(target);
    const symbol = named && this.#checker.getSymbolAtLocation(this.#nodeMap.get(named));
    return symbol ? this.#checker.getTypeOfSymbol(symbol) : this.typeAt(target);
  }

  /**
   * Reports whether a node's declared type, rather than the type narrowed at its location, is a
   * union holding exactly one literal member.
   */
  hasSoleLiteralMember(node) {
    const type = this.declaredTypeOf(node);
    return type.isUnion() && type.types.filter(member => member.isLiteral()).length === 1;
  }

  isCollectionAt(node) {
    const type = this.#checker.getNonNullableType(this.declaredTypeOf(node));
    return type.isUnion() ? type.types.every(isCollectionType) : isCollectionType(type);
  }

  isDiscriminantProperty(node) {
    const target = unwrapChain(node);
    if (target.type !== 'MemberExpression') {
      return false;
    }
    const owner = this.#checker.getNonNullableType(this.declaredTypeOf(target.object));
    return owner.isUnion() && owner.types.every(isObjectLikeType);
  }

  isFiniteSet(node) {
    const type = this.declaredTypeOf(node);
    return (
      type.isUnion() &&
      type.types.length >= 2 &&
      type.types.every(isUnitMemberType) &&
      type.types.some(member => member.isLiteral())
    );
  }

  isNeverAt(node) {
    return (this.typeAt(node).flags & ts.TypeFlags.Never) !== 0;
  }

  /**
   * Reports whether a node's type at its location is `null` or `undefined` alone.
   */
  isNullishReference(node) {
    const type = this.typeAt(node);
    return !type.isUnion() && isNullishType(type);
  }

  isTupleAt(node) {
    const type = this.#checker.getNonNullableType(this.declaredTypeOf(node));
    return type.isUnion() ? type.types.every(isFixedLengthTupleType) : isFixedLengthTupleType(type);
  }

  /**
   * Reports whether the type a type annotation resolves to is a union.
   */
  isUnionAt(typeNode) {
    return this.typeAt(typeNode).isUnion();
  }

  isUnitMemberReference(node) {
    const type = this.declaredTypeOf(node);
    return !type.isUnion() && type.isLiteral();
  }

  /**
   * Reports whether the type a type annotation resolves to holds only single members (literal
   * types, `null` and `undefined`), or is `never`.
   */
  isUnitSetAt(typeNode) {
    const type = this.typeAt(typeNode);
    return type.isUnion()
      ? type.types.every(isUnitMemberType)
      : isUnitMemberType(type) || (type.flags & ts.TypeFlags.Never) !== 0;
  }

  typeAt(node) {
    return this.#checker.getTypeAtLocation(this.#nodeMap.get(node));
  }
}
