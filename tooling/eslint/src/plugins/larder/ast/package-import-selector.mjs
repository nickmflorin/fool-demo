const ModuleSourceNodes =
  ':matches(ImportDeclaration, ExportNamedDeclaration, ExportAllDeclaration, ImportExpression)';

const RequireCall = "CallExpression[callee.type='Identifier'][callee.name='require']";

/**
 * Builds the esquery selector matching every form in which a module names a package, type-only
 * forms included.
 *
 * Type-only forms are matched deliberately: a workspace that cannot depend on the package has no
 * declaration for a type to resolve against either.
 *
 * @param {string} specifier The esquery regular expression, slashes included, a module name must
 *   match.
 */
export const packageImportSelectorOf = specifier =>
  [
    `${ModuleSourceNodes}[source.value=${specifier}]`,
    `TSImportType[argument.literal.value=${specifier}]`,
    `TSImportType[source.literal.value=${specifier}]`,
    `TSExternalModuleReference > Literal[value=${specifier}]`,
    `${RequireCall} > Literal.arguments[value=${specifier}]`,
  ].join(', ');
