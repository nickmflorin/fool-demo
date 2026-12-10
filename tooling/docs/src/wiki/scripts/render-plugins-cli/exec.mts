/**
 * Generates the `improve` plugin's command reference page,
 * `docs/wiki/reference/ai/plugins/improve/cli.md`, from the plugin's own help output, and formats
 * the page.
 *
 * Arguments:
 * - `--check`: writes nothing, and fails when the committed page differs from the help output.
 *
 * @example
 * yarn docs:plugins-cli
 *
 * @example
 * yarn docs:plugins-cli:check
 */
import { main } from './main.mts';

process.exitCode = await main(process.argv.slice(2));
