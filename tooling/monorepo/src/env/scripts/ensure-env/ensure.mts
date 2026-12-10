import { join } from 'node:path';

/**
 * Defines a value copied from a line of another environment file into the scaffolded one.
 */
export interface EnvironmentMapping {
  /**
   * The path of the file the value is read from, relative to the repository root.
   */
  readonly file: string;
  /**
   * The key of the line read from the file.
   */
  readonly from: string;
  /**
   * The key the value is written under in the scaffolded file.
   */
  readonly to: string;
}

/**
 * Defines the file system operations the command performs, so a spec can pass fakes.
 */
export interface EnvironmentFileSystem {
  readonly exists: (path: string) => boolean;
  readonly read: (path: string) => string;
  readonly write: (path: string, content: string) => void;
}

/**
 * Defines the streams the command reports to, so a spec can pass fakes.
 */
export interface EnvironmentOutput {
  readonly error: (text: string) => void;
  readonly info: (text: string) => void;
}

/**
 * Defines what {@link ensureEnvironmentFile} needs to check one workspace's environment file.
 */
export interface EnsureEnvironmentOptions {
  readonly fileSystem: EnvironmentFileSystem;
  readonly mappings: readonly EnvironmentMapping[];
  readonly output: EnvironmentOutput;
  readonly repositoryRoot: string;
  readonly scaffold: boolean;
  readonly workspaceDirectory: string;
  readonly workspaceName: string;
}

/**
 * Defines the line {@link setEnvironmentLine} sets.
 */
export interface SetEnvironmentLineOptions {
  readonly key: string;
  readonly value: string;
}

/**
 * Sets a key in the content of an environment file, replacing its first `KEY=` line or appending
 * one where there is none.
 */
export const setEnvironmentLine = (
  content: string,
  { key, value }: SetEnvironmentLineOptions,
): string => {
  const lines = content.split('\n');
  const index = lines.findIndex(line => line.startsWith(`${key}=`));
  if (index === -1) {
    const separator = content === '' || content.endsWith('\n') ? '' : '\n';
    return `${content}${separator}${key}=${value}\n`;
  }
  return lines.with(index, `${key}=${value}`).join('\n');
};

const mappedValueOf = (
  mapping: EnvironmentMapping,
  { fileSystem, repositoryRoot }: Pick<EnsureEnvironmentOptions, 'fileSystem' | 'repositoryRoot'>,
): null | string => {
  const path = join(repositoryRoot, mapping.file);
  if (!fileSystem.exists(path)) {
    return null;
  }
  const prefix = `${mapping.from}=`;
  const line = fileSystem
    .read(path)
    .split('\n')
    .map(candidate => candidate.replace(/\r$/, ''))
    .find(candidate => candidate.startsWith(prefix));
  return line === undefined ? null : line.slice(prefix.length);
};

const renderedMappingOf = (mapping: EnvironmentMapping): string =>
  `--map ${mapping.file}:${mapping.from}=${mapping.to}`;

/**
 * Reports a workspace's missing `.env` file and the command that creates it, or with `scaffold`
 * writes the file from the workspace's `.env.example`.
 *
 * An existing `.env` is never overwritten.
 *
 * @returns {number}
 *   The exit code: 0 when the file exists or was written, and 1 when it is missing and was not
 *   created.
 */
export const ensureEnvironmentFile = (options: EnsureEnvironmentOptions): number => {
  const environmentPath = join(options.workspaceDirectory, '.env');
  if (options.fileSystem.exists(environmentPath)) {
    return 0;
  }
  if (!options.scaffold) {
    const command = [
      'yarn workspace @tooling/monorepo env:ensure',
      options.workspaceName,
      '--scaffold',
      ...options.mappings.map(renderedMappingOf),
    ].join(' ');
    options.output.error(`${environmentPath} does not exist. Create it with:\n\n  ${command}\n`);
    return 1;
  }
  const examplePath = join(options.workspaceDirectory, '.env.example');
  if (!options.fileSystem.exists(examplePath)) {
    options.output.error(
      `${environmentPath} does not exist and there is no ${examplePath} to create it from.\n`,
    );
    return 1;
  }
  const scaffolded = options.mappings.reduce((content, mapping) => {
    const value = mappedValueOf(mapping, options);
    return value === null ? content : setEnvironmentLine(content, { key: mapping.to, value });
  }, options.fileSystem.read(examplePath));
  options.fileSystem.write(environmentPath, scaffolded);
  options.output.info(`Wrote ${environmentPath} from ${examplePath}.\n`);
  return 0;
};
