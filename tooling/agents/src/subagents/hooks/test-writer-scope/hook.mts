import { basename, isAbsolute, relative, resolve, sep } from 'node:path';

import type { Hook } from '@tooling/lib/claude-hooks';
import { denial, field, stringField } from '@tooling/lib/claude-hooks';

const TestDirectories: ReadonlySet<string> = new Set([
  '__fixtures__',
  '__mocks__',
  '__tests__',
  'fixtures',
  'test',
  'tests',
]);

const SpecName = /\.(?:spec|test)\.[cm]?[jt]sx?$/;

const WriteTools: ReadonlySet<string> = new Set(['Edit', 'MultiEdit', 'NotebookEdit', 'Write']);

const Route =
  'The test writer writes specs, fixtures and mocks and never a source file: a test under a ' +
  "workspace's `tests/` directory, a `*.test.*` or `*.spec.*` file, or a file under `__mocks__/` " +
  'or `fixtures/`. A change the source needs is returned in the report for the session that ' +
  'launched the agent to make. The agent file is .claude/agents/test-writer.md.';

/**
 * Checks whether a path names a test file: a spec by its name, or any file under a directory only
 * tests read.
 *
 * @param {string} path The path, relative to the checkout or absolute inside it.
 *
 * @returns {boolean} Whether the path is a test file.
 */
export const isTestFile = (path: string): boolean =>
  SpecName.test(basename(path)) ||
  path
    .split(/[/\\]/)
    .slice(0, -1)
    .some(segment => TestDirectories.has(segment));

/**
 * Denies an edit to a file that is not a test, or one outside the checkout, and answers nothing
 * otherwise.
 *
 * A payload the runner could not parse arrives as null and is denied, because the harness lets a
 * call through when its hook gives no answer, so a guard that answered nothing here would open on
 * exactly the input it could not read.
 */
export const hook: Hook = (payload, context) => {
  if (payload === null) {
    return denial('test-writer-scope: refused a call whose payload could not be read.');
  }
  const toolName = stringField(payload, 'tool_name');
  if (toolName === undefined || !WriteTools.has(toolName)) {
    return null;
  }
  const input = field(payload, 'tool_input');
  const target = stringField(input, 'file_path') ?? stringField(input, 'notebook_path');
  if (target === undefined) {
    return denial('test-writer-scope: refused a write that names no file.');
  }
  const absolute = isAbsolute(target) ? target : resolve(context.cwd, target);
  const path = relative(context.checkoutRoot, absolute);
  if (path.startsWith(`..${sep}`) || path === '..' || isAbsolute(path)) {
    return denial(
      `test-writer-scope: refused a write to ${target}, outside the checkout. ${Route}`,
    );
  }
  return isTestFile(path)
    ? null
    : denial(`test-writer-scope: refused a write to ${path}, which is not a test file. ${Route}`);
};
