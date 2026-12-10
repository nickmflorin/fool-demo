import { ReservedWords } from './reserved-words.mjs';
import { someScopeAbove } from './scopes.mjs';

const LeadingSigilsPattern = /^[_$]*/;

const UpperSnakePattern = /^[A-Z0-9_]+$/;

const UnderscoreJointPattern = /_+([A-Za-z0-9]?)/g;

const LeadingCapitalsPattern = /^(?:[A-Z]+(?=[A-Z][a-z])|[A-Z]+)/;

const usesNameWithin = (scope, name) =>
  scope.set.has(name) ||
  scope.references.some(reference => reference.identifier.name === name) ||
  scope.childScopes.some(child => usesNameWithin(child, name));

/**
 * Converts a binding's name to camelCase, keeping any leading `_` or `$`.
 */
export const camelCaseOf = name => {
  const [sigils] = name.match(LeadingSigilsPattern);
  const body = name.slice(sigils.length);
  return (
    sigils +
    (UpperSnakePattern.test(body) ? body.toLowerCase() : body)
      .replace(UnderscoreJointPattern, (joint, next) => next.toUpperCase())
      .replace(LeadingCapitalsPattern, capitals => capitals.toLowerCase())
  );
};

/**
 * Checks whether a variable can take a name that is no reserved word, that no enclosing scope
 * declares, and that its own scope and every scope inside it neither declare nor reference.
 */
export const isNameFreeFor = (variable, name) =>
  !ReservedWords.has(name) &&
  !someScopeAbove(variable.scope.upper, scope => scope.set.has(name)) &&
  !usesNameWithin(variable.scope, name);

/**
 * Checks whether an identifier is the value of a shorthand property, defaulted or not, where one
 * name serves as both the property's key and the binding.
 */
export const isShorthandValue = identifier => {
  const value =
    identifier.parent.type === 'AssignmentPattern' && identifier.parent.left === identifier
      ? identifier.parent
      : identifier;
  return value.parent.type === 'Property' && value.parent.shorthand;
};

/**
 * Builds the fixes that rename a variable at its definitions and at every reference, writing a
 * shorthand property out as `key: name` so the key keeps the property's own name.
 *
 * The range typescript-eslint gives an Identifier takes in its type annotation and its optional
 * `?`, so each fix replaces the name's own characters alone. An initializing write reference is the
 * same node as the definition's name, and ESLint rejects fixes whose ranges overlap, so each
 * identifier is fixed once.
 */
export const renameFixesOf = ({ fixer, name, variable }) => {
  const identifiersByStart = new Map(
    [
      ...variable.defs.map(definition => definition.name),
      ...variable.references.map(reference => reference.identifier),
    ].map(identifier => [identifier.range[0], identifier]),
  );
  return Array.from(identifiersByStart.values(), identifier =>
    fixer.replaceTextRange(
      [identifier.range[0], identifier.range[0] + identifier.name.length],
      isShorthandValue(identifier) ? `${identifier.name}: ${name}` : name,
    ),
  );
};
