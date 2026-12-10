const ServerModuleSuffix = '.server';

const RuntimeBoundModuleSuffixes = [ServerModuleSuffix, '.client'];

const ScriptExtensionPattern = /\.(?:[cm]?[jt]s|[jt]sx)$/u;

/**
 * Defines the `no-restricted-imports` pattern group that matches every `.server` module.
 */
export const ServerModules = [`**/*${ServerModuleSuffix}`];

/**
 * Answers whether an import specifier names a `.server` or `.client` module, one React Router keeps
 * to one runtime.
 */
export const isRuntimeBoundModule = specifier =>
  specifier
    .trim()
    .toLowerCase()
    .replace(ScriptExtensionPattern, '')
    .split('/')
    .some(segment => RuntimeBoundModuleSuffixes.some(suffix => segment.endsWith(suffix)));
