/**
 * Generates the plugins table of `docs/wiki/reference/ai/plugins/index.md` from the plugins the
 * marketplace lists and each plugin's manifest, and formats the page.
 *
 * Arguments:
 * - `--check`: writes nothing, and fails when the committed table lacks a listed plugin, lists one
 *   that is not there, or differs from the manifests in any other way.
 *
 * @example
 * yarn docs:plugins-index
 *
 * @example
 * yarn docs:plugins-index:check
 */
import { main } from './main.mts';

process.exitCode = await main(process.argv.slice(2));
