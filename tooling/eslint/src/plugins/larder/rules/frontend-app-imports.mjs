import { basename, dirname, join, relative, resolve, sep } from 'node:path';

import { importerOf } from './import-boundaries/workspaces.mjs';

export const FrontendLayoutPage = 'docs/wiki/practices/monorepo/structure/apps/frontend/layout.md';

const FrontendSubtype = 'frontend';

const AppFolder = 'app';

const TestsFolder = 'tests';

const AppAliasPrefix = '~/';

const TestFilePattern = /\.test\./u;

const RequireCallSelector =
  "CallExpression[callee.type='Identifier'][callee.name='require'][arguments.length=1]";

const SpecifierSelector = [
  ':matches(ImportDeclaration, ExportNamedDeclaration, ExportAllDeclaration, ImportExpression) > ' +
    'Literal.source[value=/./]',
  'TSImportType > Literal.source',
  'TSExternalModuleReference > Literal.expression',
  `${RequireCallSelector} > Literal.arguments[value=/./]`,
  'ImportExpression > TemplateLiteral.source[expressions.length=0]',
  `${RequireCallSelector} > TemplateLiteral.arguments[expressions.length=0]`,
].join(', ');

const SpecifierTexts = {
  Literal: node => node.value,
  TemplateLiteral: node => node.quasis[0].value.cooked,
};

const everySpecifierIsType = (specifiers, kind) =>
  specifiers.length > 0 && specifiers.every(specifier => specifier[kind] === 'type');

const TypeOnlyTests = {
  CallExpression: () => false,
  ExportAllDeclaration: node => node.exportKind === 'type',
  ExportNamedDeclaration: node =>
    node.exportKind === 'type' || everySpecifierIsType(node.specifiers, 'exportKind'),
  ImportDeclaration: node =>
    node.importKind === 'type' || everySpecifierIsType(node.specifiers, 'importKind'),
  ImportExpression: () => false,
  TSExternalModuleReference: node => node.parent.importKind === 'type',
  TSImportType: () => true,
};

const appSegmentsOf = (appDirectory, path) => {
  const segments = relative(appDirectory, path).split(sep);
  return segments[0] === '..' ? null : segments;
};

const targetSegmentsOf = (appDirectory, filename, specifier) => {
  if (specifier.startsWith(AppAliasPrefix)) {
    return appSegmentsOf(appDirectory, join(appDirectory, specifier.slice(AppAliasPrefix.length)));
  }
  return specifier.startsWith('.')
    ? appSegmentsOf(appDirectory, resolve(dirname(filename), specifier))
    : null;
};

const productionSegmentsOf = (appDirectory, filename) => {
  const segments = appSegmentsOf(appDirectory, filename);
  return segments === null ||
    segments.includes(TestsFolder) ||
    TestFilePattern.test(basename(filename))
    ? null
    : segments;
};

/**
 * Builds the listeners that pass each import specifier in a frontend workspace's `app` module to
 * the judge `judgeOf` picks from that module's path segments, and report what the judge returns.
 * A specifier is judged where it is a string or a template literal with no substitution, so a
 * specifier built with a substitution, or a dynamic import of any other expression, is not judged.
 *
 * The judge receives the specifier, the segments under `app` it resolves to through a relative path
 * or the `~/` alias (`null` for any other specifier), and whether the import is type-only. It
 * returns a report's message id and data, or `null` to let the import stand.
 *
 * No listener is built where `judgeOf` returns `null`, nor for a spec, a file under a `tests`
 * folder, or any file outside a frontend workspace's `app`.
 */
export const frontendAppImportListeners = (context, judgeOf) => {
  const importer = importerOf(dirname(context.physicalFilename));
  if (importer?.workspace.subtype !== FrontendSubtype) {
    return {};
  }
  const appDirectory = join(importer.workspace.directory, AppFolder);
  const segments = productionSegmentsOf(appDirectory, context.physicalFilename);
  const judge = segments === null ? null : judgeOf(segments);
  return judge === null
    ? {}
    : {
        [SpecifierSelector]: node => {
          const specifier = SpecifierTexts[node.type](node);
          const report = judge({
            specifier,
            target: targetSegmentsOf(appDirectory, context.physicalFilename, specifier),
            typeOnly: TypeOnlyTests[node.parent.type](node.parent),
          });
          if (report !== null) {
            context.report({ ...report, node });
          }
        },
      };
};
