import core from './core.mjs';
import ignores from './ignores.mjs';
import importConfig from './import.mjs';
import jsdoc from './jsdoc.mjs';
import json from './json.mjs';
import localFiles from './local-files.mjs';
import perfectionist from './perfectionist.mjs';
import prettier from './prettier.mjs';
import stylistic from './stylistic.mjs';
import typescript from './typescript.mjs';
import unicorn from './unicorn.mjs';
import vitest from './vitest.mjs';
import yml from './yml.mjs';

/**
 * Defines the shared configuration every workspace extends, directly or indirectly.
 *
 * The order of this array is a design decision rather than a filing convention: a later entry
 * overrides an earlier one, so position encodes precedence. Five positions are load-bearing.
 *
 * 1. 'core' precedes every plugin module, so a plugin rule can supersede its core equivalent. The
 *    TypeScript module switches off 'no-shadow', 'no-unused-vars' and 'dot-notation' in favor of
 *    type-aware versions that do not false-positive.
 * 2. 'prettier' follows the modules whose layout rules it conflicts with, because the compatibility
 *    preset has to see, and switch off, whatever conflicting stylistic rules they enabled.
 * 3. 'stylistic' follows it, carrying the layout rules that must survive that preset.
 * 4. 'vitest' follows them, because its test-file overrides relax rules every earlier module sets.
 * 5. 'localFiles' comes last, because a file takes the last processor that matches it, and the
 *    local files' processor has to win over the one the JSON module sets.
 *
 * Vitest is every workspace's unit-test runner, so its rules are part of the composition; a
 * harness, whose specs run under Playwright, switches them off through 'configs/harness'. The React
 * major is not: a workspace that ships React names 'configs/react-18' or 'configs/react-19', and
 * naming it is required rather than defaulted, because the React 19 migration rules are actively
 * wrong on 18, where '<Context.Provider>', 'forwardRef' and 'useContext' are the correct forms.
 * Five workspaces ship no React at all, and loading four React plugins, one of them type-aware, to
 * evaluate rules that can never fire is pure cost.
 *
 * @type {import('eslint').Linter.Config[]}
 */
export default [
  { ignores },
  ...core,
  ...unicorn,
  ...typescript,
  ...importConfig,
  ...jsdoc,
  ...perfectionist,
  ...json,
  ...yml,
  ...prettier,
  ...stylistic,
  ...vitest,
  ...localFiles,
];
