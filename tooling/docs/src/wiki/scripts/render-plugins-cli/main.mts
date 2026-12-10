import { stdout } from '@larder/node-lib/output/stdout';
import type { RunCommand } from '@tooling/lib/processes';
import { spawnCommandWith } from '@tooling/lib/processes';
import { GeneratedPageId } from '@tooling/monorepo/config/pages';
import type { IRepository } from '@tooling/monorepo/model';
import { Repository } from '@tooling/monorepo/model';

import { syncGeneratedPage } from '../../../regions/index.mts';

const ImproveCommand = [
  'yarn',
  'workspace',
  '@tooling/agents',
  'improve',
  'help',
  '--markdown',
] as const;

/**
 * Defines the declaration that marks the focus-area path the generated page cites as illustrative.
 *
 * The page cites `.claude/improve/focus-areas`, which exists only once a team commits a focus-area
 * file, and the docs paths check fails on a cited path that is missing.
 */
const IllustrativePathsDeclaration = '<!-- illustrative-paths: .claude/improve/focus-areas -->';

/**
 * Renders the markdown of the `improve` command reference from the plugin's own help output, with
 * the illustrative-paths declaration inserted after the title.
 *
 * The help comes from the `improve` script of `@tooling/agents` rather than the plugin's binary
 * path, because no script outside a workspace may name that workspace's `src/`. A non-zero exit
 * throws, because the page would otherwise be written from an error message.
 *
 * @throws {Error} If the `improve` workspace script exits with a non-zero status.
 */
export const renderImproveCli = ({
  repository,
  run,
}: {
  readonly repository: IRepository;
  readonly run: RunCommand;
}): string => {
  const result = run([...ImproveCommand], { cwd: repository.root });
  if (result.status !== 0) {
    throw new Error(
      `\`${ImproveCommand.join(' ')}\` exited with ${result.status}: ${result.stderr}`,
    );
  }
  const [title, ...body] = result.stdout.split('\n\n');
  return [title, IllustrativePathsDeclaration, ...body].join('\n\n');
};

/* istanbul ignore next -- the process shell, which reads the real repository, runs the plugin's
   binary and takes the process's arguments; the rendering is covered directly with a stub runner,
   and syncGeneratedPage's own suite covers the write and the check. */
/**
 * Runs the generator of the plugins CLI page, in write mode or, with `--check`, in check mode.
 *
 * The page names `yarn workspace @tooling/agents improve help --markdown` as its source, because no
 * script outside a workspace may name that workspace's `src/`, where the plugin's binary sits.
 */
export const main = async (args: readonly string[]): Promise<number> => {
  const repository = Repository.current();
  const outcome = await syncGeneratedPage({
    check: args.includes('--check'),
    page: GeneratedPageId.PluginsCli,
    rendered: renderImproveCli({ repository, run: spawnCommandWith(process.env) }),
    repository,
    source: ImproveCommand.join(' '),
  });
  stdout.log(outcome.message);
  return outcome.code;
};
