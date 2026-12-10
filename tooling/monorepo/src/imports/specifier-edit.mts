import { field, stringField } from '@tooling/lib/claude-hooks';

const ModuleSpecifier = /(\bfrom\s+|\bimport\s+|\bimport\(\s*)(['"])([^'"\n]*)\2/g;

const RelativeSpecifier = /^\.{1,2}(?:\/|$)/;

const withoutSpecifiers = (text: string): string => text.replaceAll(ModuleSpecifier, '$1$2$2');

const specifiersOf = (text: string): string[] =>
  [...text.matchAll(ModuleSpecifier)].flatMap(match => match.slice(3, 4));

const packageOf = (specifier: string): string =>
  specifier
    .split('/')
    .slice(0, specifier.startsWith('@') ? 2 : 1)
    .join('/');

const staysWithin = (before: string, after: string): boolean =>
  RelativeSpecifier.test(before)
    ? RelativeSpecifier.test(after)
    : !RelativeSpecifier.test(after) && packageOf(before) === packageOf(after);

const isSpecifierEdit = (edit: unknown): boolean => {
  const before = stringField(edit, 'old_string');
  const after = stringField(edit, 'new_string');
  if (before === undefined || after === undefined || before === after) {
    return false;
  }
  const rewritten = specifiersOf(after);
  return (
    withoutSpecifiers(before) === withoutSpecifiers(after) &&
    specifiersOf(before).every((specifier, index) =>
      rewritten.slice(index, index + 1).every(other => staysWithin(specifier, other)),
    )
  );
};

/**
 * Reports whether an `Edit` or a `MultiEdit` changes the module specifiers of imports and
 * re-exports and nothing else, each one to another path of the same kind: a relative specifier to a
 * relative one, and a package specifier to a path inside the same package.
 *
 * A specifier that moves to another package is a dependency decision, which the rules about adding
 * and importing a package govern, so it is not exempt.
 */
export const isSpecifierOnlyEdit = (input: unknown): boolean => {
  const edits = field(input, 'edits');
  return Array.isArray(edits)
    ? edits.length > 0 && edits.every(isSpecifierEdit)
    : isSpecifierEdit(input);
};
